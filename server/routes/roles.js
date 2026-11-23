// routes/roles.js - primera ruta real: lista los roles que estan en la base
import express from 'express';
import { query } from '../db.js';

const router = express.Router();

// GET /api/roles
router.get('/', async (req, res) => {
  try {
    const result = await query('SELECT id, nombre, descripcion, nivel FROM rol ORDER BY nivel');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudieron leer los roles' });
  }
});

export default router;