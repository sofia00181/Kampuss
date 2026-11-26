// routes/grupos.js - los grupos donde estoy (la administradora ve todos).
// Crear un grupo ya no se hace aqui: se hace en /api/espacios (crear espacio de tipo grupo).
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();
router.use(requiereLogin);

// GET /api/grupos
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT g.id, g.nombre, l.nombre AS linea
         FROM grupo_investigacion g
         JOIN linea_investigacion l ON l.id = g.linea_id
        WHERE $2::boolean OR EXISTS (
                SELECT 1 FROM espacio e JOIN membresia m ON m.espacio_id = e.id
                 WHERE e.grupo_id = g.id AND e.activo AND m.usuario_id = $1 AND m.activo)
        ORDER BY g.nombre`,
      [req.usuario.id, req.usuario.rol === 'administrador']
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;