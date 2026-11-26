// routes/bitacora.js - consultar la bitacora (quien hizo que). Solo lectura.
// Router crea el grupo de rutas; requierePermiso revisa que mi rol pueda ver la bitacora
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requierePermiso } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();
// Todas las rutas de este archivo exigen haber iniciado sesion
router.use(requiereLogin);

// GET /api/bitacora?limite=100 -> los ultimos movimientos, del mas reciente al mas antiguo.
// requierePermiso('ver_bitacora'): hoy solo lo tiene el administrador (tabla rol_permiso).
router.get('/', requierePermiso('ver_bitacora'), async (req, res) => {
  // El limite viene de la direccion; se convierte a numero y se acota entre 1 y 500.
  const limite = Math.min(Math.max(Number(req.query.limite) || 100, 1), 500);
  try {
    // Une la bitacora con la tabla de usuarios para mostrar el nombre de quien hizo cada accion; la fecha sale en hora de Bogota
    const { rows } = await query(
      `SELECT b.id,
              to_char(b.fecha AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI') AS fecha,
              u.nombre || ' ' || u.apellido AS usuario,
              b.rol_usuario AS rol, b.accion, b.entidad, b.entidad_id, b.detalle
         FROM bitacora b JOIN usuario u ON u.id = b.usuario_id
        ORDER BY b.id DESC
        LIMIT $1`,
      // $1 es el limite de filas que se piden
      [limite]
    );
    // Devuelve los movimientos a la pagina
    res.json(rows);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;