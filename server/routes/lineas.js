import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requiereRol } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin);

// GET /api/lineas
router.get('/', async (req, res) => {
  try {
    const { rows } = await query('SELECT id, nombre FROM linea_investigacion ORDER BY nombre');
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/lineas  { nombre }   (solo administrador)
router.post('/', requiereRol('administrador'), async (req, res) => {
  const nombre = String(req.body?.nombre ?? '').trim();
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre.' });
  try {
    const { rows } = await query(
      'INSERT INTO linea_investigacion (nombre, creado_por) VALUES ($1, $2) RETURNING id, nombre',
      [nombre, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'crear', 'linea_investigacion', rows[0].id, nombre);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;