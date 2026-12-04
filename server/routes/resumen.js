
// resumen.js - obtiene los datos que se muestran en el Inicio de Kampuss:
// las cifras del espacio, los productos por tipo y los pendientes de CvLAC.

// Router organiza las rutas y query permite hacer consultas a la base de datos.
// Los demas elementos ayudan a controlar el acceso y los errores.
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';

const router = Router();

// Para consultar el resumen, primero hay que iniciar sesion y estar en un espacio.
// Asi cada persona ve solamente la informacion del espacio donde esta trabajando.
router.use(requiereLogin, requiereEspacio);

// GET /api/resumen - obtiene los datos que necesita el tablero de Inicio.
router.get('/', async (req, res) => {
  try {
    // Estas tres consultas son independientes, por eso se pueden ejecutar al mismo tiempo.
    // Promise.all espera a que todas terminen para continuar.
    const [cifras, tipos, pendientes] = await Promise.all([
      // Consulta 1: obtiene las cifras generales que aparecen en el tablero.
      // ::int convierte los conteos de PostgreSQL en numeros enteros.
      // Las alertas cuentan los productos que tienen algun autor pendiente de CvLAC
      // y que fueron registrados hace mas de 15 dias.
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
        // $1 corresponde al grupo y $2 a los semilleros del espacio actual.
        [req.espacio.grupo_id, req.espacio.semilleros]
      ),
      // Consulta 2: obtiene los seis tipos de productos con mayor cantidad de registros.
      // Esta informacion se utiliza para mostrar la grafica del tablero.
      query(
        `SELECT t.nombre, count(*)::int AS total
           FROM producto_investigacion p JOIN tipologia_producto t ON t.id = p.tipologia_id
          WHERE p.activo AND p.semillero_id = ANY($1::int[])
          GROUP BY t.nombre ORDER BY total DESC, t.nombre LIMIT 6`,
        [req.espacio.semilleros]
      ),
      // Consulta 3: busca los productos de este espacio que el usuario
      // todavia no ha marcado como registrados en su CvLAC.
      // El id del usuario se obtiene de su sesion.
      query(
        `SELECT p.id, p.titulo, (CURRENT_DATE - p.fecha_producto)::int AS dias
           FROM producto_autor pa JOIN producto_investigacion p ON p.id = pa.producto_id
          WHERE pa.usuario_id = $1 AND pa.activo AND NOT pa.registrado_cvlac AND p.activo
            AND p.semillero_id = ANY($2::int[])
          ORDER BY p.fecha_producto LIMIT 5`,
        [req.usuario.id, req.espacio.semilleros]
      ),
    ]);
    // Junta los resultados de las tres consultas en una sola respuesta
    // para que la pagina de Inicio pueda mostrarlos.
    res.json({ ...cifras.rows[0], tipos: tipos.rows, pendientes: pendientes.rows });
  } catch (e) {
    // Si ocurre un error en la consulta, se envia una respuesta controlada.
    responderError(e, res);
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
