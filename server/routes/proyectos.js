import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin, requiereRol } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin);

// El administrador o el responsable del proyecto pueden cambiarlo.
async function puedeGestionar(usuario, proyectoId) {
  if (usuario.rol === 'administrador') return true;
  const { rows } = await query(
    `SELECT 1 FROM proyecto_integrante
      WHERE proyecto_id = $1 AND usuario_id = $2 AND rol = 'responsable' AND activo`,
    [proyectoId, usuario.id]
  );
  return rows.length > 0;
}

// GET /api/proyectos -> proyectos activos con responsable, semilleros y coinvestigadores
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT p.id, p.nombre, p.fase, to_char(p.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
              g.nombre AS grupo, u.nombre || ' ' || u.apellido AS responsable,
              (SELECT string_agg(s.nombre, ', ' ORDER BY s.nombre)
                 FROM proyecto_semillero ps JOIN semillero s ON s.id = ps.semillero_id
                WHERE ps.proyecto_id = p.id AND ps.activo) AS semilleros,
              (SELECT string_agg(c.nombre || ' ' || c.apellido, ', ' ORDER BY c.apellido)
                 FROM proyecto_integrante pi JOIN usuario c ON c.id = pi.usuario_id
                WHERE pi.proyecto_id = p.id AND pi.rol = 'coinvestigador' AND pi.activo) AS coinvestigadores
         FROM proyecto_investigacion p
         JOIN grupo_investigacion g ON g.id = p.grupo_id
         JOIN usuario u ON u.id = p.usuario_id
        WHERE p.activo ORDER BY p.nombre`
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/proyectos  { nombre, descripcion, grupo_id, fecha_inicio, responsable_id, semillero_id (opcional) }
// Si quien crea es docente y no manda responsable_id, el responsable es el mismo docente.
router.post('/', requiereRol('administrador', 'docente'), async (req, res) => {
  const { nombre, descripcion, fecha_inicio } = req.body ?? {};
  const grupoId = Number(req.body?.grupo_id);
  const semilleroId = req.body?.semillero_id ? Number(req.body.semillero_id) : null;
  let responsableId = req.body?.responsable_id ? Number(req.body.responsable_id) : null;
  if (responsableId === null && req.usuario.rol === 'docente') responsableId = req.usuario.id;
  if (!nombre || !Number.isInteger(grupoId) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_inicio ?? '') || !Number.isInteger(responsableId)) {
    return res.status(400).json({ error: 'Faltan datos: nombre, grupo_id, fecha_inicio (AAAA-MM-DD) y responsable_id.' });
  }
  try {
    const { rows: resp } = await query(
      `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.id = $1 AND u.activo AND r.nombre = 'docente'`,
      [responsableId]
    );
    if (resp.length === 0) return res.status(400).json({ error: 'El responsable debe ser un docente activo.' });
  } catch (e) {
    return responderError(e, res);
  }

  const cliente = await pool.connect();
  try {
    // Todo va junto: el proyecto, su responsable y (si se pidio) su semillero.
    await cliente.query('BEGIN');
    const { rows } = await cliente.query(
      `INSERT INTO proyecto_investigacion (nombre, descripcion, grupo_id, usuario_id, fecha_inicio)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, nombre`,
      [String(nombre).trim(), descripcion ? String(descripcion).trim() : null, grupoId, responsableId, fecha_inicio]
    );
    const proyecto = rows[0];
    await cliente.query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por)
       VALUES ($1, $2, 'responsable', $3)`,
      [proyecto.id, responsableId, req.usuario.id]
    );
    if (semilleroId) {
      await cliente.query(
        `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por) VALUES ($1, $2, $3)`,
        [proyecto.id, semilleroId, req.usuario.id]
      );
    }
    await registrar(cliente, req.usuario, 'crear', 'proyecto_investigacion', proyecto.id, proyecto.nombre);
    await cliente.query('COMMIT');
    res.status(201).json(proyecto);
  } catch (e) {
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    cliente.release();
  }
});

// POST /api/proyectos/:id/semilleros  { semillero_id }  -> asigna el proyecto a un semillero
router.post('/:id/semilleros', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const semilleroId = Number(req.body?.semillero_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(semilleroId)) {
    return res.status(400).json({ error: 'Falta el semillero_id.' });
  }
  try {
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden asignarlo.' });
    }
    const { rows } = await query(
      `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por)
       VALUES ($1, $2, $3) RETURNING id, proyecto_id, semillero_id`,
      [proyectoId, semilleroId, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'asignar', 'proyecto_semillero', rows[0].id, `proyecto ${proyectoId} a semillero ${semilleroId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/proyectos/:id/integrantes  { usuario_id }  -> agrega un coinvestigador
router.post('/:id/integrantes', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(usuarioId)) {
    return res.status(400).json({ error: 'Falta el usuario_id.' });
  }
  try {
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden agregar coinvestigadores.' });
    }
    const { rows: activo } = await query('SELECT 1 FROM usuario WHERE id = $1 AND activo', [usuarioId]);
    if (activo.length === 0) return res.status(400).json({ error: 'Ese usuario no existe o esta inactivo.' });
    const { rows } = await query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por)
       VALUES ($1, $2, 'coinvestigador', $3) RETURNING id, proyecto_id, usuario_id, rol`,
      [proyectoId, usuarioId, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'agregar', 'proyecto_integrante', rows[0].id, `proyecto ${proyectoId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;