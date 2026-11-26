// routes/roles.js - primera ruta real: lista los roles que estan en la base
// Express es la libreria que recibe las peticiones de la pagina y las contesta
import express from 'express';
import { query } from '../db.js';

// El router agrupa las rutas de este archivo; server.js lo conecta bajo /api/roles
const router = express.Router();

// GET /api/roles
router.get('/', async (req, res) => {
  try {
    // Pide a la base de datos todos los roles, del de menor nivel al de mayor
    const result = await query('SELECT id, nombre, descripcion, nivel FROM rol ORDER BY nivel');
    // Devuelve la lista de roles a la pagina en formato JSON
    res.json(result.rows);
  } catch (err) {
    // Si algo falla, se anota el error en la consola del servidor y se avisa con un 500
    console.error(err);
    res.status(500).json({ error: 'No se pudieron leer los roles' });
  }
});

// Exporta el router para que server.js lo use
export default router;