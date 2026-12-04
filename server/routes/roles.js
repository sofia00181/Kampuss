
 // roles.js - permite consultar los diferentes roles registrados en Kampuss.

import express from 'express';
import { query } from '../db.js';

// Crea el grupo de rutas que se utilizaran para consultar los roles.
const router = express.Router();

// GET /api/roles -> muestra todos los roles registrados.
router.get('/', async (req, res) => {
  try {
    // Consulta los roles en la base de datos y los organiza según su nivel.
    const result = await query(
      'SELECT id, nombre, descripcion, nivel FROM rol ORDER BY nivel'
    );

    // Envia la lista de roles a la pagina en formato JSON.
    res.json(result.rows);
  } catch (err) {
    // Si ocurre un error, lo muestra en la consola del servidor.
    console.error(err);

    // Informa que no fue posible consultar los roles.
    res.status(500).json({ error: 'No se pudieron leer los roles' });
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
