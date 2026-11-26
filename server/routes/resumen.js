// routes/resumen.js - los datos del tablero de Inicio: cifras, productos por tipo y mis pendientes de CvLAC.
// Router crea el grupo de rutas; query habla con la base; los demas son control de sesion, de espacio y de errores
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';

const router = Router();
router.use(requiereLogin, requiereEspacio); // las cifras son SOLO del espacio donde estoy

// GET /api/resumen -> (del espacio activo) { semilleros, proyectos, productos, alertas, tipos: [...], pendientes: [...] }
router.get('/', async (req, res) => {
  try {
    // Las tres consultas no dependen una de otra, asi que se piden al mismo tiempo.
    // Promise.all lanza las tres consultas juntas y espera a que terminen todas
    const [cifras, tipos, pendientes] = await Promise.all([
      // ::int convierte el conteo a numero normal (si no, PostgreSQL lo devuelve como texto).
      // La alerta usa la misma regla de la pantalla Productos: algun autor sin marcar el CvLAC
      // y mas de 15 dias desde la fecha del producto.
      // Consulta 1: las cuatro cifras del tablero (semilleros, proyectos, productos y alertas de CvLAC)
      query(
        `SELECT
           (SELECT count(*) FROM semillero WHERE activo AND id = ANY($2::int[]))::int AS semilleros,
           (SELECT count(*) FROM proyecto_investigacion p WHERE p.activo
               AND (p.grupo_id = $1 OR EXISTS (SELECT 1 FROM proyecto_semillero ps
                     WHERE ps.proyecto_id = p.id AND ps.activo AND ps.semillero_id = ANY($2::int[]))))::int AS proyectos,
           (SELECT count(*) FROM producto_investigacion WHERE activo AND semillero_id = ANY($2::int[]))::int AS productos,
           (SELECT count(*) FROM producto_investigacion p
             WHERE p.activo AND p.semillero_id = ANY($2::int[])
               AND EXISTS (SELECT 1 FROM producto_autor pa
                            WHERE pa.producto_id = p.id AND pa.activo AND NOT pa.registrado_cvlac)
               AND (CURRENT_DATE - p.fecha_producto) > 15)::int AS alertas`,
        // $1 es el grupo del espacio y $2 la lista de semilleros que abarca
        [req.espacio.grupo_id, req.espacio.semilleros]
      ),
      // Los 6 tipos de producto con mas productos de este espacio, para la grafica.
      query(
        `SELECT t.nombre, count(*)::int AS total
           FROM producto_investigacion p JOIN tipologia_producto t ON t.id = p.tipologia_id
          WHERE p.activo AND p.semillero_id = ANY($1::int[])
          GROUP BY t.nombre ORDER BY total DESC, t.nombre LIMIT 6`,
        [req.espacio.semilleros]
      ),
      // Mis productos de este espacio que aun no he marcado como cargados en mi CvLAC (el id sale del token).
      query(
        `SELECT p.id, p.titulo, (CURRENT_DATE - p.fecha_producto)::int AS dias
           FROM producto_autor pa JOIN producto_investigacion p ON p.id = pa.producto_id
          WHERE pa.usuario_id = $1 AND pa.activo AND NOT pa.registrado_cvlac AND p.activo
            AND p.semillero_id = ANY($2::int[])
          ORDER BY p.fecha_producto LIMIT 5`,
        [req.usuario.id, req.espacio.semilleros]
      ),
    ]);
    // Une las cifras, los tipos y los pendientes en una sola respuesta para la pagina
    res.json({ ...cifras.rows[0], tipos: tipos.rows, pendientes: pendientes.rows });
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;