// routes/bitacora.js - consultar la bitacora (quien hizo que). Solo lectura.
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requierePermiso } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();
router.use(requiereLogin);

// GET /api/bitacora?limite=100 -> los ultimos movimientos, del mas reciente al mas antiguo.
// requierePermiso('ver_bitacora'): hoy solo lo tiene el administrador (tabla rol_permiso).
router.get('/', requierePermiso('ver_bitacora'), async (req, res) => {
  // El limite viene de la direccion; se convierte a numero y se acota entre 1 y 500.
  const limite = Math.min(Math.max(Number(req.query.limite) || 100, 1), 500);
  try {
    const { rows } = await query(
      `SELECT b.id,
              to_char(b.fecha AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI') AS fecha,
              u.nombre || ' ' || u.apellido AS usuario,
              b.rol_usuario AS rol, b.accion, b.entidad, b.entidad_id, b.detalle
         FROM bitacora b JOIN usuario u ON u.id = b.usuario_id
        ORDER BY b.id DESC
        LIMIT $1`,
      [limite]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;