
// semilleros.js - permite consultar los semilleros del espacio en el que estoy trabajando.
// La creacion de semilleros se realiza desde las rutas de espacios.

import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';

const router = Router();

// Para utilizar estas rutas, el usuario debe haber iniciado sesion
// y tener un espacio seleccionado.
router.use(requiereLogin, requiereEspacio);

// GET /api/semilleros -> consulta los semilleros relacionados con el espacio activo.
router.get('/', async (req, res) => {
  try {
    // Busca los semilleros y trae tambien el nombre de su grupo y de su lider.
    // Los LEFT JOIN permiten mostrar el semillero aunque no tenga alguno de esos datos.
    const { rows } = await query(
      `SELECT s.id, s.nombre, s.tipo, s.objetivo, g.nombre AS grupo,
              u.nombre || ' ' || u.apellido AS lider
         FROM semillero s
         LEFT JOIN grupo_investigacion g ON g.id = s.grupo_id
         LEFT JOIN espacio e ON e.semillero_id = s.id
         LEFT JOIN membresia m ON m.espacio_id = e.id AND m.rol_espacio = 'lider' AND m.activo
         LEFT JOIN usuario u ON u.id = m.usuario_id
        WHERE s.activo AND s.id = ANY($1::int[]) ORDER BY s.nombre`,
      // Utiliza la lista de semilleros que corresponde al espacio activo.
      [req.espacio.semilleros]
    );

    // Devuelve los semilleros encontrados en formato JSON.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error durante la consulta, lo maneja esta funcion.
    responderError(e, res);
  }
});

// GET /api/semilleros/:id/integrantes -> consulta las personas de un semillero.
router.get('/:id/integrantes', async (req, res) => {
  // Obtiene el id del semillero que viene en la direccion.
  const semilleroId = Number(req.params.id);

  // Comprueba que el semillero pertenezca al espacio activo.
  // Si no pertenece, responde 404 para no mostrar informacion de otros espacios.
  if (!req.espacio.semilleros.includes(semilleroId)) {
    return res.status(404).json({ error: 'Ese semillero no existe en este espacio.' });
  }

  try {
    // Busca las personas que pertenecen al semillero y tienen su membresia activa.
    // Tambien consulta su papel dentro del semillero.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, m.rol_espacio AS rol_semillero
         FROM membresia m
         JOIN espacio e ON e.id = m.espacio_id AND e.semillero_id = $1
         JOIN usuario u ON u.id = m.usuario_id
        WHERE m.activo AND u.activo
        ORDER BY m.rol_espacio, u.apellido`,
      // Utiliza el id del semillero seleccionado.
      [semilleroId]
    );

    // Devuelve la lista de integrantes.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error durante la consulta, lo maneja esta funcion.
    responderError(e, res);
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
