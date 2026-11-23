import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin, requierePermiso } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin);

// GET /api/semilleros -> semilleros activos con su grupo y su lider
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT s.id, s.nombre, s.tipo, s.objetivo, g.nombre AS grupo,
              u.nombre || ' ' || u.apellido AS lider
         FROM semillero s
         LEFT JOIN grupo_investigacion g ON g.id = s.grupo_id
         LEFT JOIN semillero_integrante si
                ON si.semillero_id = s.id AND si.rol_semillero = 'lider' AND si.activo
         LEFT JOIN usuario u ON u.id = si.usuario_id
        WHERE s.activo ORDER BY s.nombre`
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/semilleros  { nombre, tipo, objetivo, grupo_id (opcional), lider_id (opcional) }
// Si quien crea es docente y no manda lider_id, el lider es el mismo docente.
router.post('/', requierePermiso('crear_semilleros'), async (req, res) => {
  const { nombre, tipo, objetivo } = req.body ?? {};
  const grupoId = req.body?.grupo_id == null ? null : Number(req.body.grupo_id);
  let liderId = req.body?.lider_id == null ? null : Number(req.body.lider_id);
  if (liderId === null && req.usuario.rol === 'docente') liderId = req.usuario.id;
  if (!nombre || !tipo || !objetivo || liderId === null || !Number.isInteger(liderId)) {
    return res.status(400).json({ error: 'Faltan datos: nombre, tipo, objetivo y lider_id.' });
  }
  const cliente = await pool.connect();
  try {
    const { rows: lider } = await cliente.query(
      `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.id = $1 AND u.activo AND r.nombre = 'docente'`,
      [liderId]
    );
    if (lider.length === 0) return res.status(400).json({ error: 'El lider debe ser un docente activo.' });

    // Las dos inserciones van juntas: o se hacen las dos o no se hace ninguna.
    await cliente.query('BEGIN');
    const { rows } = await cliente.query(
      `INSERT INTO semillero (nombre, tipo, grupo_id, objetivo, creado_por)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, nombre, tipo, grupo_id`,
      [String(nombre).trim(), tipo, grupoId, String(objetivo).trim(), req.usuario.id]
    );
    await cliente.query(
      `INSERT INTO semillero_integrante (semillero_id, usuario_id, rol_semillero, agregado_por)
       VALUES ($1, $2, 'lider', $3)`,
      [rows[0].id, liderId, req.usuario.id]
    );
    await registrar(cliente, req.usuario, 'crear', 'semillero', rows[0].id, rows[0].nombre);
    await cliente.query('COMMIT');
    res.status(201).json({ ...rows[0], lider_id: liderId });
  } catch (e) {
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    cliente.release();
  }
});

// GET /api/semilleros/:id/integrantes
router.get('/:id/integrantes', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, si.rol_semillero
         FROM semillero_integrante si JOIN usuario u ON u.id = si.usuario_id
        WHERE si.semillero_id = $1 AND si.activo
        ORDER BY si.rol_semillero, u.apellido`,
      [Number(req.params.id)]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/semilleros/:id/integrantes  { usuario_id, rol_semillero }
// Lo puede hacer el administrador o el lider de ese semillero.
router.post('/:id/integrantes', async (req, res) => {
  const semilleroId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  const rolSem = req.body?.rol_semillero;
  if (!Number.isInteger(semilleroId) || !Number.isInteger(usuarioId) || !['dinamizador', 'integrante', 'apoyo'].includes(rolSem)) {
    return res.status(400).json({ error: 'Faltan datos: usuario_id y rol_semillero (dinamizador, integrante o apoyo).' });
  }
  try {
    if (req.usuario.rol !== 'administrador') {
      const { rows } = await query(
        `SELECT 1 FROM semillero_integrante
          WHERE semillero_id = $1 AND usuario_id = $2 AND rol_semillero = 'lider' AND activo`,
        [semilleroId, req.usuario.id]
      );
      if (rows.length === 0) return res.status(403).json({ error: 'Solo el lider del semillero puede agregar integrantes.' });
    }
    const { rows } = await query(
      `INSERT INTO semillero_integrante (semillero_id, usuario_id, rol_semillero, agregado_por)
       VALUES ($1, $2, $3, $4) RETURNING id, semillero_id, usuario_id, rol_semillero`,
      [semilleroId, usuarioId, rolSem, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'agregar', 'semillero_integrante', rows[0].id, `semillero ${semilleroId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;