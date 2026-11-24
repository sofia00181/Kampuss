// routes/resumen.js - los datos del tablero de Inicio: cifras, productos por tipo y mis pendientes de CvLAC.
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();
router.use(requiereLogin);

// GET /api/resumen -> { semilleros, proyectos, productos, alertas, tipos: [...], pendientes: [...] }
router.get('/', async (req, res) => {
  try {
    // Las tres consultas no dependen una de otra, asi que se piden al mismo tiempo.
    const [cifras, tipos, pendientes] = await Promise.all([
      // ::int convierte el conteo a numero normal (si no, PostgreSQL lo devuelve como texto).
      // La alerta usa la misma regla de la pantalla Productos: algun autor sin marcar el CvLAC
      // y mas de 15 dias desde la fecha del producto.
      query(
        `SELECT
           (SELECT count(*) FROM semillero WHERE activo)::int AS semilleros,
           (SELECT count(*) FROM proyecto_investigacion WHERE activo)::int AS proyectos,
           (SELECT count(*) FROM producto_investigacion WHERE activo)::int AS productos,
           (SELECT count(*) FROM producto_investigacion p
             WHERE p.activo
               AND EXISTS (SELECT 1 FROM producto_autor pa
                            WHERE pa.producto_id = p.id AND pa.activo AND NOT pa.registrado_cvlac)
               AND (CURRENT_DATE - p.fecha_producto) > 15)::int AS alertas`
      ),
      // Los 6 tipos de producto con mas productos, para la grafica.
      query(
        `SELECT t.nombre, count(*)::int AS total
           FROM producto_investigacion p JOIN tipologia_producto t ON t.id = p.tipologia_id
          WHERE p.activo
          GROUP BY t.nombre ORDER BY total DESC, t.nombre LIMIT 6`
      ),
      // Mis productos que aun no he marcado como cargados en mi CvLAC (el id sale del token).
      query(
        `SELECT p.id, p.titulo, (CURRENT_DATE - p.fecha_producto)::int AS dias
           FROM producto_autor pa JOIN producto_investigacion p ON p.id = pa.producto_id
          WHERE pa.usuario_id = $1 AND pa.activo AND NOT pa.registrado_cvlac AND p.activo
          ORDER BY p.fecha_producto LIMIT 5`,
        [req.usuario.id]
      ),
    ]);
    res.json({ ...cifras.rows[0], tipos: tipos.rows, pendientes: pendientes.rows });
  } catch (e) {
    responderError(e, res);
  }
});

export default router;