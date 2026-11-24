// routes/evidencias.js - documentos de soporte: la carta de aprobacion de un semillero
// y la certificacion de un grupo de investigacion (nota 7 del profe).
// Por ahora se guardan como ENLACE (por ejemplo a Google Drive): la tabla evidencia
// tambien tiene una columna "archivo" para cuando se decida donde guardar los archivos.
import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin, requiereRol } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin); // todo lo de este archivo exige sesion

// Lee y valida el nombre y el enlace que llegan del formulario. Devuelve un texto de error o null.
function validar(nombre, enlace) {
  if (nombre.length < 3) return 'El nombre del documento debe tener al menos 3 letras.';
  if (!/^https?:\/\//.test(enlace)) return 'El enlace debe empezar por http:// o https://';
  return null;
}

// GET /api/evidencias -> cartas de semilleros y certificaciones de grupos (las de productos no se mezclan aqui)
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT e.id, e.nombre, e.enlace_externo AS enlace,
              CASE WHEN e.semillero_id IS NOT NULL THEN 'Carta del semillero' ELSE 'Certificacion del grupo' END AS tipo,
              COALESCE(s.nombre, g.nombre) AS de,
              u.nombre || ' ' || u.apellido AS subido_por,
              to_char(e.fecha_subida, 'YYYY-MM-DD') AS fecha
         FROM evidencia e
         LEFT JOIN semillero s ON s.id = e.semillero_id
         LEFT JOIN grupo_investigacion g ON g.id = e.grupo_id
         JOIN usuario u ON u.id = e.usuario_id
        WHERE e.activo AND e.producto_id IS NULL
        ORDER BY e.fecha_subida DESC, e.id DESC`
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/evidencias/semillero  { semillero_id, nombre, enlace }  -> carta de aprobacion
// La sube el administrador o el LIDER de ese semillero.
router.post('/semillero', async (req, res) => {
  const semilleroId = Number(req.body?.semillero_id);
  const nombre = String(req.body?.nombre ?? '').trim();
  const enlace = String(req.body?.enlace ?? '').trim();
  if (!Number.isInteger(semilleroId)) return res.status(400).json({ error: 'Falta elegir el semillero.' });
  const problema = validar(nombre, enlace);
  if (problema) return res.status(400).json({ error: problema });

  try {
    if (req.usuario.rol !== 'administrador') {
      const { rows } = await query(
        `SELECT 1 FROM semillero_integrante
          WHERE semillero_id = $1 AND usuario_id = $2 AND rol_semillero = 'lider' AND activo`,
        [semilleroId, req.usuario.id]
      );
      if (rows.length === 0) return res.status(403).json({ error: 'Solo el lider del semillero puede subir su carta.' });
    }
  } catch (e) {
    return responderError(e, res);
  }

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const { rows } = await cliente.query(
      `INSERT INTO evidencia (semillero_id, nombre, enlace_externo, usuario_id)
       VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
      [semilleroId, nombre, enlace, req.usuario.id]
    );
    await registrar(cliente, req.usuario, 'subir_carta', 'evidencia', rows[0].id, `semillero ${semilleroId}`);
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    cliente.release();
  }
});

// POST /api/evidencias/grupo  { grupo_id, nombre, enlace }  -> certificacion del grupo
// Solo el administrador (quien valida estos documentos esta por confirmar con el profe).
router.post('/grupo', requiereRol('administrador'), async (req, res) => {
  const grupoId = Number(req.body?.grupo_id);
  const nombre = String(req.body?.nombre ?? '').trim();
  const enlace = String(req.body?.enlace ?? '').trim();
  if (!Number.isInteger(grupoId)) return res.status(400).json({ error: 'Falta elegir el grupo.' });
  const problema = validar(nombre, enlace);
  if (problema) return res.status(400).json({ error: problema });

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const { rows } = await cliente.query(
      `INSERT INTO evidencia (grupo_id, nombre, enlace_externo, usuario_id)
       VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
      [grupoId, nombre, enlace, req.usuario.id]
    );
    await registrar(cliente, req.usuario, 'subir_certificacion', 'evidencia', rows[0].id, `grupo ${grupoId}`);
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    cliente.release();
  }
});

export default router;