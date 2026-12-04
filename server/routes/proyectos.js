
// proyectos.js - gestiona los proyectos de investigacion del espacio donde estoy trabajando.
// Un proyecto puede pertenecer al grupo del espacio o estar asignado a uno de sus semilleros.

// pool permite abrir una conexion propia para las transacciones y query sirve para consultas normales.
import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio, requiereRolEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Para usar estas rutas, primero hay que iniciar sesion y estar dentro de un espacio.
router.use(requiereLogin, requiereEspacio);

// Esta condicion comprueba si un proyecto pertenece al espacio:
// puede ser del grupo o estar asignado a uno de los semilleros del espacio.
// Se guarda para utilizarla en varias consultas sin tener que repetirla.
const ENESPACIO = `(p.grupo_id = $1 OR EXISTS (
    SELECT 1 FROM proyecto_semillero ps
     WHERE ps.proyecto_id = p.id AND ps.activo AND ps.semillero_id = ANY($2::int[])))`;

// Comprueba si el proyecto pertenece al espacio actual.
// Si no pertenece, se responde como si no existiera.
async function proyectoEnEspacio(espacio, proyectoId) {
  // $3 es el id del proyecto que se quiere buscar.
  const { rows } = await query(
    `SELECT 1 FROM proyecto_investigacion p WHERE p.id = $3 AND p.activo AND ${ENESPACIO}`,
    [espacio.grupo_id, espacio.semilleros, proyectoId]
  );
  // Si la consulta encontro una fila, significa que el proyecto si pertenece al espacio.
  return rows.length > 0;
}

// Comprueba quien tiene permiso para gestionar un proyecto.
// El administrador o el responsable pueden hacerlo.
async function puedeGestionar(usuario, proyectoId) {
  // El administrador tiene permiso para gestionar cualquier proyecto.
  if (usuario.rol === 'administrador') return true;
  // Si no es administrador, revisa que sea el responsable activo del proyecto.
  const { rows } = await query(
    `SELECT 1 FROM proyecto_integrante
      WHERE proyecto_id = $1 AND usuario_id = $2 AND rol = 'responsable' AND activo`,
    [proyectoId, usuario.id]
  );
  return rows.length > 0;
}

// Revisa que el enlace tenga http:// o https:// y que no supere los 500 caracteres.
function esEnlace(texto) {
  return /^https?:\/\/\S+$/.test(texto) && texto.length <= 500;
}

// Comprueba si una persona pertenece actualmente al espacio.
async function esMiembro(espacioId, usuarioId) {
  const { rows } = await query(
    'SELECT 1 FROM membresia WHERE espacio_id = $1 AND usuario_id = $2 AND activo',
    [espacioId, usuarioId]
  );
  return rows.length > 0;
}

// GET /api/proyectos - muestra los proyectos del espacio con sus responsables,
// los semilleros a los que pertenecen y sus coinvestigadores.
router.get('/', async (req, res) => {
  try {
    // string_agg permite reunir varios nombres en un solo texto separados por comas.
    const { rows } = await query(
      `SELECT p.id, p.nombre, p.fase, p.enlace_proyecto, to_char(p.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
              g.nombre AS grupo, u.nombre || ' ' || u.apellido AS responsable,
              (SELECT string_agg(s.nombre, ', ' ORDER BY s.nombre)
                 FROM proyecto_semillero ps JOIN semillero s ON s.id = ps.semillero_id
                WHERE ps.proyecto_id = p.id AND ps.activo) AS semilleros,
              (SELECT string_agg(c.nombre || ' ' || c.apellido, ', ' ORDER BY c.apellido)
                 FROM proyecto_integrante pi JOIN usuario c ON c.id = pi.usuario_id
                WHERE pi.proyecto_id = p.id AND pi.rol = 'coinvestigador' AND pi.activo) AS coinvestigadores,
              -- Tambien trae los ids de los semilleros y los productos relacionados con cada proyecto.
              (SELECT array_agg(ps.semillero_id) FROM proyecto_semillero ps
                WHERE ps.proyecto_id = p.id AND ps.activo) AS semillero_ids,
              (SELECT string_agg(pi2.titulo, ', ' ORDER BY pi2.titulo) FROM producto_investigacion pi2
                WHERE pi2.proyecto_id = p.id AND pi2.activo) AS productos
         FROM proyecto_investigacion p
         JOIN grupo_investigacion g ON g.id = p.grupo_id
         JOIN usuario u ON u.id = p.usuario_id
        WHERE p.activo AND ${ENESPACIO} ORDER BY p.nombre`,
      // Se envia el grupo y la lista de semilleros que hacen parte del espacio.
      [req.espacio.grupo_id, req.espacio.semilleros]
    );
    res.json(rows);
  } catch (e) {
    // Si ocurre un error al consultar la base de datos, se envia una respuesta controlada.
    responderError(e, res);
  }
});

// POST /api/proyectos - crea un proyecto de investigacion.
// Lo puede crear la persona con papel de lider o dinamizador en el espacio.
// El grupo y el semillero se toman del espacio donde se esta trabajando.
router.post('/', requiereRolEspacio('lider', 'dinamizador'), async (req, res) => {
  // Recibe los datos principales del formulario.
  const { nombre, descripcion, fecha_inicio } = req.body ?? {};
  // El enlace es opcional, pero si se envia debe tener un formato valido.
  const enlace = req.body?.enlace_proyecto ? String(req.body.enlace_proyecto).trim() : null;
  if (enlace !== null && !esEnlace(enlace)) {
    return res.status(400).json({ error: 'El enlace debe empezar por http:// o https:// y tener maximo 500 caracteres.' });
  }
  // Si no se selecciona un responsable y quien crea el proyecto es docente,
  // se asigna automaticamente como responsable.
  let responsableId = req.body?.responsable_id ? Number(req.body.responsable_id) : null;
  if (responsableId === null && req.usuario.rol === 'docente') responsableId = req.usuario.id;
  // Revisa que se hayan enviado el nombre, la fecha y el responsable.
  // La fecha debe tener el formato AAAA-MM-DD.
  if (!nombre || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_inicio ?? '') || !Number.isInteger(responsableId)) {
    return res.status(400).json({ error: 'Faltan datos: nombre, fecha_inicio (AAAA-MM-DD) y responsable.' });
  }
  // Guarda la informacion del espacio actual.
  const e = req.espacio;
  let grupoId = e.grupo_id; // Grupo al que pertenece el proyecto.
  let semilleroId = null; // Semillero al que se puede asignar el proyecto.
  try {
    if (e.tipo === 'semillero') {
      // Si estoy trabajando desde un semillero, el proyecto queda asignado a ese semillero.
      semilleroId = e.semillero_id;
      // Busca a que grupo pertenece ese semillero.
      const { rows } = await query('SELECT grupo_id FROM semillero WHERE id = $1', [e.semillero_id]);
      grupoId = rows[0]?.grupo_id ?? null;
      // Si el semillero todavia no pertenece a un grupo, no se puede crear el proyecto.
      if (!grupoId) {
        return res.status(400).json({ error: 'Este semillero aun no pertenece a un grupo. Los proyectos se crean en un grupo.' });
      }
    } else if (req.body?.semillero_id) {
      // Si estoy en un grupo y selecciono un semillero, comprueba que pertenezca a ese grupo.
      semilleroId = Number(req.body.semillero_id);
      if (!e.semilleros.includes(semilleroId)) {
        return res.status(400).json({ error: 'Ese semillero no es de este grupo.' });
      }
    }
    // Comprueba que el responsable exista, este activo y tenga el rol de docente.
    const { rows: resp } = await query(
      `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo AND r.nombre = 'docente'`,
      [responsableId]
    );
    if (resp.length === 0) return res.status(400).json({ error: 'El responsable debe ser un docente activo.' });
    // Ademas, el responsable debe pertenecer al espacio donde se crea el proyecto.
    if (!(await esMiembro(e.id, responsableId))) {
      return res.status(400).json({ error: 'El responsable debe ser miembro de este espacio.' });
    }
  } catch (err) {
    return responderError(err, res);
  }

  // Se abre una conexion propia para que todas las consultas de la transaccion
  // se ejecuten en la misma conexion.
  const cliente = await pool.connect();
  try {
    // BEGIN inicia la transaccion: las operaciones se manejan como un solo proceso.
    await cliente.query('BEGIN');
    // Guarda el proyecto y devuelve su id y su nombre.
    const { rows } = await cliente.query(
      `INSERT INTO proyecto_investigacion (nombre, descripcion, grupo_id, usuario_id, fecha_inicio, enlace_proyecto)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, nombre`,
      [String(nombre).trim(), descripcion ? String(descripcion).trim() : null, grupoId, responsableId, fecha_inicio, enlace]
    );
    const proyecto = rows[0];
    // Registra al docente como responsable dentro del proyecto.
    await cliente.query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por) VALUES ($1, $2, 'responsable', $3)`,
      [proyecto.id, responsableId, req.usuario.id]
    );
    // Si se selecciono un semillero, guarda tambien esa relacion.
    if (semilleroId) {
      await cliente.query(
        `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por) VALUES ($1, $2, $3)`,
        [proyecto.id, semilleroId, req.usuario.id]
      );
    }
    // Guarda en la bitacora quien creo el proyecto.
    await registrar(cliente, req.usuario, 'crear', 'proyecto_investigacion', proyecto.id, proyecto.nombre);
    // COMMIT confirma la transaccion y guarda todos los cambios.
    await cliente.query('COMMIT');
    res.status(201).json(proyecto);
  } catch (err) {
    // Si algo falla, ROLLBACK deshace los cambios de esta transaccion.
    await cliente.query('ROLLBACK');
    responderError(err, res);
  } finally {
    // Al terminar, devuelve la conexion para que pueda utilizarse nuevamente.
    cliente.release();
  }
});

// POST /api/proyectos/:id/semilleros - asigna un proyecto a un semillero del espacio.
router.post('/:id/semilleros', async (req, res) => {
  // Obtiene el id del proyecto desde la direccion y el del semillero desde el formulario.
  const proyectoId = Number(req.params.id);
  const semilleroId = Number(req.body?.semillero_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(semilleroId)) {
    return res.status(400).json({ error: 'Falta el semillero_id.' });
  }
  try {
    // Primero comprueba que el proyecto pertenezca al espacio actual.
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Comprueba que el semillero tambien pertenezca al espacio.
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(400).json({ error: 'Ese semillero no es de este espacio.' });
    }
    // Solo el administrador o el responsable del proyecto pueden hacer esta asignacion.
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden asignarlo.' });
    }
    // Guarda la relacion entre el proyecto y el semillero.
    const { rows } = await query(
      `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por)
       VALUES ($1, $2, $3) RETURNING id, proyecto_id, semillero_id`,
      [proyectoId, semilleroId, req.usuario.id]
    );
    // Registra la asignacion en la bitacora.
    await registrar({ query }, req.usuario, 'asignar', 'proyecto_semillero', rows[0].id, `proyecto ${proyectoId} a semillero ${semilleroId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/proyectos/:id/integrantes - agrega una persona como coinvestigadora del proyecto.
router.post('/:id/integrantes', async (req, res) => {
  // Obtiene el id del proyecto y el id de la persona que se quiere agregar.
  const proyectoId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(usuarioId)) {
    return res.status(400).json({ error: 'Falta el usuario_id.' });
  }
  try {
    // Comprueba que el proyecto pertenezca al espacio actual.
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Solo el administrador o el responsable pueden agregar coinvestigadores.
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden agregar coinvestigadores.' });
    }
    // La persona que se va a agregar debe ser miembro activo del espacio.
    if (!(await esMiembro(req.espacio.id, usuarioId))) {
      return res.status(400).json({ error: 'Esa persona no es miembro de este espacio.' });
    }
    // Guarda a la persona como coinvestigadora del proyecto.
    const { rows } = await query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por)
       VALUES ($1, $2, 'coinvestigador', $3) RETURNING id, proyecto_id, usuario_id, rol`,
      [proyectoId, usuarioId, req.usuario.id]
    );
    // Deja registro de esta accion en la bitacora.
    await registrar({ query }, req.usuario, 'agregar', 'proyecto_integrante', rows[0].id, `proyecto ${proyectoId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Estas son las fases que puede tener un proyecto.
const FASES = ['formulacion', 'en_ejecucion', 'resultados', 'cerrado'];

// PUT /api/proyectos/:id/fase - cambia la fase de un proyecto.
// Solo puede hacerlo el administrador o el responsable.
router.put('/:id/fase', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const fase = req.body?.fase;
  if (!Number.isInteger(proyectoId) || !FASES.includes(fase)) {
    return res.status(400).json({ error: 'Elige una fase valida: formulacion, en_ejecucion, resultados o cerrado.' });
  }
  try {
    // Verifica que el proyecto pertenezca al espacio.
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Revisa que la persona tenga permiso para cambiar la fase.
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden cambiar la fase.' });
    }
    // Consulta la fase anterior para dejar constancia del cambio.
    const { rows: antes } = await query('SELECT fase FROM proyecto_investigacion WHERE id = $1', [proyectoId]);
    if (antes[0].fase === fase) {
      return res.status(400).json({ error: 'El proyecto ya esta en esa fase.' });
    }
    // Actualiza la fase del proyecto.
    const { rows } = await query(
      'UPDATE proyecto_investigacion SET fase = $1 WHERE id = $2 RETURNING id, nombre, fase',
      [fase, proyectoId]
    );
    // Registra en la bitacora cual era la fase anterior y cual es la nueva.
    await registrar({ query }, req.usuario, 'cambiar_fase', 'proyecto_investigacion', proyectoId, `${antes[0].fase} a ${fase}`);
    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/proyectos/:id/enlace - actualiza el enlace del proyecto.
// Si se envia vacio, se elimina el enlace que estaba guardado.
router.put('/:id/enlace', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const enlace = req.body?.enlace_proyecto ? String(req.body.enlace_proyecto).trim() : null;
  if (!Number.isInteger(proyectoId) || (enlace !== null && !esEnlace(enlace))) {
    return res.status(400).json({ error: 'El enlace debe empezar por http:// o https:// y tener maximo 500 caracteres.' });
  }
  try {
    // Verifica que el proyecto pertenezca al espacio.
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Solo el administrador o el responsable pueden modificar el enlace.
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden cambiar el enlace.' });
    }
    // Guarda el nuevo enlace. Si llega null, queda eliminado.
    const { rows } = await query(
      'UPDATE proyecto_investigacion SET enlace_proyecto = $1 WHERE id = $2 RETURNING id, nombre, enlace_proyecto',
      [enlace, proyectoId]
    );
    // Registra el cambio en la bitacora.
    await registrar({ query }, req.usuario, 'cambiar_enlace', 'proyecto_investigacion', proyectoId, enlace ?? 'enlace borrado');
    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta las rutas para que puedan utilizarse desde server.js.
export default router;
