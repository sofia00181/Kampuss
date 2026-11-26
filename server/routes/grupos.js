// routes/grupos.js - los grupos donde estoy (la administradora ve todos).
// Crear un grupo ya no se hace aqui: se hace en /api/espacios (crear espacio de tipo grupo).
// Router crea el grupo de rutas; query habla con la base; las otras dos son el control de sesion y de errores
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();
// Todas las rutas de este archivo exigen haber iniciado sesion
router.use(requiereLogin);

// GET /api/grupos
router.get('/', async (req, res) => {
  try {
    // Une cada grupo con su linea y deja solo los grupos donde soy miembro activo (la administradora ve todos)
    const { rows } = await query(
      `SELECT g.id, g.nombre, l.nombre AS linea
         FROM grupo_investigacion g
         JOIN linea_investigacion l ON l.id = g.linea_id
        WHERE $2::boolean OR EXISTS (
                SELECT 1 FROM espacio e JOIN membresia m ON m.espacio_id = e.id
                 WHERE e.grupo_id = g.id AND e.activo AND m.usuario_id = $1 AND m.activo)
        ORDER BY g.nombre`,
      // $1 es mi id y $2 dice si soy administradora (true o false)
      [req.usuario.id, req.usuario.rol === 'administrador']
    );
    // Devuelve la lista de grupos a la pagina
    res.json(rows);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;