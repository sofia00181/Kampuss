// routes/semilleros.js - los semilleros del espacio donde estoy trabajando.
// Crear un semillero ya no se hace aqui: se hace en /api/espacios (crear espacio de tipo semillero).
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';

const router = Router();
router.use(requiereLogin, requiereEspacio); // hay que haber iniciado sesion Y estar dentro de un espacio

// GET /api/semilleros -> los semilleros que abarca el espacio activo:
//   si estoy en un semillero, solo ese; si estoy en un grupo, los semilleros del grupo.
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT s.id, s.nombre, s.tipo, s.objetivo, g.nombre AS grupo,
              u.nombre || ' ' || u.apellido AS lider
         FROM semillero s
         LEFT JOIN grupo_investigacion g ON g.id = s.grupo_id
         LEFT JOIN espacio e ON e.semillero_id = s.id
         LEFT JOIN membresia m ON m.espacio_id = e.id AND m.rol_espacio = 'lider' AND m.activo
         LEFT JOIN usuario u ON u.id = m.usuario_id
        WHERE s.activo AND s.id = ANY($1::int[]) ORDER BY s.nombre`,
      [req.espacio.semilleros]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// GET /api/semilleros/:id/integrantes -> las personas de un semillero del espacio activo
router.get('/:id/integrantes', async (req, res) => {
  const semilleroId = Number(req.params.id);
  // Si ese semillero no es parte de mi espacio, responde 404 (no se revela que existe).
  if (!req.espacio.semilleros.includes(semilleroId)) {
    return res.status(404).json({ error: 'Ese semillero no existe en este espacio.' });
  }
  try {
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, m.rol_espacio AS rol_semillero
         FROM membresia m
         JOIN espacio e ON e.id = m.espacio_id AND e.semillero_id = $1
         JOIN usuario u ON u.id = m.usuario_id
        WHERE m.activo AND u.activo
        ORDER BY m.rol_espacio, u.apellido`,
      [semilleroId]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;