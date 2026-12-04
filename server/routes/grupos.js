
// grupos.js - muestra los grupos de investigacion a los que pertenezco.
// La administradora puede ver todos los grupos.
// La creacion de grupos se realiza desde /api/espacios.
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();

// Para consultar los grupos, primero debo haber iniciado sesion.
router.use(requiereLogin);

// GET /api/grupos -> muestra los grupos disponibles para el usuario.
router.get('/', async (req, res) => {
  try {
    // Busca los grupos y el nombre de la linea de investigacion a la que pertenecen.
    // Solo muestra los grupos donde tengo una membresia activa,
    // excepto si soy administradora, porque puedo verlos todos.
    const { rows } = await query(
      `SELECT g.id, g.nombre, l.nombre AS linea
         FROM grupo_investigacion g
         JOIN linea_investigacion l ON l.id = g.linea_id
        WHERE $2::boolean OR EXISTS (
                SELECT 1 FROM espacio e JOIN membresia m ON m.espacio_id = e.id
                 WHERE e.grupo_id = g.id AND e.activo AND m.usuario_id = $1 AND m.activo)
        ORDER BY g.nombre`,
      // $1 es el id del usuario y $2 indica si tiene el rol de administradora.
      [req.usuario.id, req.usuario.rol === 'administrador']
    );

    // Devuelve los grupos encontrados para mostrarlos en la pagina.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error al consultar la base de datos, lo maneja esta funcion.
    responderError(e, res);
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
