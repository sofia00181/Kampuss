
// bitacora.js - permite consultar el historial de acciones realizadas en Kampuss.
// Router organiza las rutas y requierePermiso comprueba quien puede consultar la bitacora.

import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requierePermiso } from '../middleware/auth.js';
import { responderError } from '../errores.js';

const router = Router();

// Todas las rutas de este archivo requieren haber iniciado sesion.
router.use(requiereLogin);

// GET /api/bitacora?limite=100 -> muestra los movimientos mas recientes.
// Solo pueden entrar las personas que tengan el permiso de consultar la bitacora.
router.get('/', requierePermiso('ver_bitacora'), async (req, res) => {
  // Obtiene la cantidad de movimientos que se quieren consultar.
  // Si no se indica un limite, muestra 100. El maximo permitido es 500.
  const limite = Math.min(Math.max(Number(req.query.limite) || 100, 1), 500);

  try {
    // Consulta los movimientos y los relaciona con los usuarios que realizaron cada accion.
    // Tambien organiza la fecha para mostrarla en la hora de Bogota.
    const { rows } = await query(
      `SELECT b.id,
              to_char(b.fecha AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD HH24:MI') AS fecha,
              u.nombre || ' ' || u.apellido AS usuario,
              b.rol_usuario AS rol, b.accion, b.entidad, b.entidad_id, b.detalle
         FROM bitacora b JOIN usuario u ON u.id = b.usuario_id
        ORDER BY b.id DESC
        LIMIT $1`,
      // Envia el limite para indicar cuantos movimientos debe devolver la consulta.
      [limite]
    );

    // Envia a la pagina la lista de movimientos encontrados.
    res.json(rows);
  } catch (e) {
    // Si ocurre un problema con la consulta, envia el error correspondiente.
    responderError(e, res);
  }
});

// Exporta las rutas para que puedan utilizarse desde server.js.
export default router;
