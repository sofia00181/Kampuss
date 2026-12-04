
// lineas.js - permite consultar las lineas de investigacion y registrar nuevas.
// Cualquier usuario con sesion iniciada puede consultarlas, pero solo la administradora puede crearlas.

import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requiereRol } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Para utilizar estas rutas, primero hay que iniciar sesion.
router.use(requiereLogin);

// GET /api/lineas -> muestra todas las lineas de investigacion.
router.get('/', async (req, res) => {
  try {
    // Consulta las lineas guardadas en la base de datos y las organiza por nombre.
    const { rows } = await query('SELECT id, nombre FROM linea_investigacion ORDER BY nombre');

    // Devuelve la lista de lineas.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error en la consulta, lo maneja esta funcion.
    responderError(e, res);
  }
});

// POST /api/lineas -> permite registrar una nueva linea de investigacion.
// Esta accion solamente la puede realizar la administradora.
router.post('/', requiereRol('administrador'), async (req, res) => {
  // Recibe el nombre del formulario y quita los espacios sobrantes.
  const nombre = String(req.body?.nombre ?? '').trim();

  // Si el nombre esta vacio, devuelve un mensaje indicando que falta ese dato.
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre.' });

  try {
    // Guarda la nueva linea y devuelve su id y su nombre.
    const { rows } = await query(
      'INSERT INTO linea_investigacion (nombre, creado_por) VALUES ($1, $2) RETURNING id, nombre',
      [nombre, req.usuario.id]
    );

    // Registra en la bitacora quien creo la linea de investigacion.
    await registrar({ query }, req.usuario, 'crear', 'linea_investigacion', rows[0].id, nombre);

    // Devuelve el registro creado. El codigo 201 indica que se creo correctamente.
    res.status(201).json(rows[0]);
  } catch (e) {
    // Si ocurre algun error, lo convierte en una respuesta para el usuario.
    responderError(e, res);
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
