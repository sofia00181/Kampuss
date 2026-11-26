// routes/lineas.js - las lineas de investigacion: listarlas (todos) y crearlas (solo la administradora).

// Router crea el grupo de rutas; query habla con la base; los demas son control de sesion, de errores y bitacora
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin, requiereRol } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
// Todas las rutas de este archivo exigen haber iniciado sesion
router.use(requiereLogin);

// GET /api/lineas
router.get('/', async (req, res) => {
  try {
    // Lee todas las lineas de investigacion, ordenadas por nombre
    const { rows } = await query('SELECT id, nombre FROM linea_investigacion ORDER BY nombre');
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/lineas  { nombre }   (solo administrador)
router.post('/', requiereRol('administrador'), async (req, res) => {
  // Toma el nombre que mando la pagina y le quita los espacios de los lados
  const nombre = String(req.body?.nombre ?? '').trim();
  // Si el nombre llego vacio, 400 significa "datos incompletos"
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre.' });
  try {
    // Guarda la linea nueva y devuelve su id y nombre
    const { rows } = await query(
      'INSERT INTO linea_investigacion (nombre, creado_por) VALUES ($1, $2) RETURNING id, nombre',
      [nombre, req.usuario.id]
    );
    // Deja constancia en la bitacora de quien creo la linea
    await registrar({ query }, req.usuario, 'crear', 'linea_investigacion', rows[0].id, nombre);
    // 201 significa "creado"
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;