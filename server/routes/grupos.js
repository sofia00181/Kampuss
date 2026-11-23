import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requiereRol } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin);

// GET /api/grupos
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT g.id, g.nombre, l.nombre AS linea
         FROM grupo_investigacion g JOIN linea_investigacion l ON l.id = g.linea_id
        ORDER BY g.nombre`
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/grupos  { nombre, linea_id }   (solo administrador)
router.post('/', requiereRol('administrador'), async (req, res) => {
  const nombre = String(req.body?.nombre ?? '').trim();
  const lineaId = Number(req.body?.linea_id);
  if (!nombre || !Number.isInteger(lineaId)) {
    return res.status(400).json({ error: 'Faltan datos: nombre y linea_id.' });
  }
  try {
    const { rows } = await query(
      `INSERT INTO grupo_investigacion (nombre, linea_id, creado_por)
       VALUES ($1, $2, $3) RETURNING id, nombre, linea_id`,
      [nombre, lineaId, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'crear', 'grupo_investigacion', rows[0].id, nombre);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;