// routes/proyectos.js - proyectos de investigacion DEL ESPACIO donde estoy trabajando.
// Un proyecto se ve en un espacio si es del grupo de ese espacio, o esta asignado a alguno de sus semilleros.
// pool permite abrir una conexion propia (para las transacciones); query hace consultas sencillas
import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio, requiereRolEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin, requiereEspacio); // sesion iniciada Y dentro de un espacio

// Condicion SQL "este proyecto pertenece a mi espacio". $1 = id del grupo (o null), $2 = ids de semilleros.
// Se guarda en una constante para reusarla en varias consultas sin copiarla
const ENESPACIO = `(p.grupo_id = $1 OR EXISTS (
    SELECT 1 FROM proyecto_semillero ps
     WHERE ps.proyecto_id = p.id AND ps.activo AND ps.semillero_id = ANY($2::int[])))`;

// ¿El proyecto es de mi espacio? Si no, para la persona es como si no existiera (404).
async function proyectoEnEspacio(espacio, proyectoId) {
  // $3 es el proyecto buscado; la condicion ENESPACIO usa $1 y $2
  const { rows } = await query(
    `SELECT 1 FROM proyecto_investigacion p WHERE p.id = $3 AND p.activo AND ${ENESPACIO}`,
    [espacio.grupo_id, espacio.semilleros, proyectoId]
  );
  // true si se encontro al menos una fila
  return rows.length > 0;
}

// El administrador o el responsable del proyecto pueden cambiarlo.
async function puedeGestionar(usuario, proyectoId) {
  // El administrador siempre puede
  if (usuario.rol === 'administrador') return true;
  // Si no, debe ser el responsable activo de ese proyecto
  const { rows } = await query(
    `SELECT 1 FROM proyecto_integrante
      WHERE proyecto_id = $1 AND usuario_id = $2 AND rol = 'responsable' AND activo`,
    [proyectoId, usuario.id]
  );
  return rows.length > 0;
}

// ¿El texto es un enlace valido? Debe empezar por http:// o https:// y no pasar de 500 caracteres
function esEnlace(texto) {
  return /^https?:\/\/\S+$/.test(texto) && texto.length <= 500;
}

// ¿Esta persona es miembro activo de mi espacio?
async function esMiembro(espacioId, usuarioId) {
  const { rows } = await query(
    'SELECT 1 FROM membresia WHERE espacio_id = $1 AND usuario_id = $2 AND activo',
    [espacioId, usuarioId]
  );
  return rows.length > 0;
}

// GET /api/proyectos -> proyectos del espacio, con responsable, semilleros y coinvestigadores
router.get('/', async (req, res) => {
  try {
    // string_agg junta varios nombres en un solo texto separado por comas
    // (los semilleros del proyecto y sus coinvestigadores)
    const { rows } = await query(
      `SELECT p.id, p.nombre, p.fase, p.enlace_proyecto, to_char(p.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
              g.nombre AS grupo, u.nombre || ' ' || u.apellido AS responsable,
              (SELECT string_agg(s.nombre, ', ' ORDER BY s.nombre)
                 FROM proyecto_semillero ps JOIN semillero s ON s.id = ps.semillero_id
                WHERE ps.proyecto_id = p.id AND ps.activo) AS semilleros,
              (SELECT string_agg(c.nombre || ' ' || c.apellido, ', ' ORDER BY c.apellido)
                 FROM proyecto_integrante pi JOIN usuario c ON c.id = pi.usuario_id
                WHERE pi.proyecto_id = p.id AND pi.rol = 'coinvestigador' AND pi.activo) AS coinvestigadores,
              -- Ids de los semilleros del proyecto (la pantalla de productos los usa para filtrar) y productos amarrados
              (SELECT array_agg(ps.semillero_id) FROM proyecto_semillero ps
                WHERE ps.proyecto_id = p.id AND ps.activo) AS semillero_ids,
              (SELECT string_agg(pi2.titulo, ', ' ORDER BY pi2.titulo) FROM producto_investigacion pi2
                WHERE pi2.proyecto_id = p.id AND pi2.activo) AS productos
         FROM proyecto_investigacion p
         JOIN grupo_investigacion g ON g.id = p.grupo_id
         JOIN usuario u ON u.id = p.usuario_id
        WHERE p.activo AND ${ENESPACIO} ORDER BY p.nombre`,
      // $1 es el grupo del espacio y $2 la lista de semilleros que abarca
      [req.espacio.grupo_id, req.espacio.semilleros]
    );
    res.json(rows);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// POST /api/proyectos  { nombre, descripcion, fecha_inicio, responsable_id, semillero_id (opcional) }
// Lo crean la lider o la dinamizadora del espacio. El grupo y el semillero salen del ESPACIO, no del formulario:
//   - en un grupo: el proyecto es del grupo (y puede asignarse a uno de sus semilleros)
//   - en un semillero: el proyecto es del grupo del semillero y queda asignado a este semillero
// requiereRolEspacio revisa ANTES que mi papel en el espacio sea lider o dinamizador
router.post('/', requiereRolEspacio('lider', 'dinamizador'), async (req, res) => {
  // Saca los datos del formulario
  const { nombre, descripcion, fecha_inicio } = req.body ?? {};
  // El enlace del proyecto es opcional; si viene, debe empezar por http:// o https://
  const enlace = req.body?.enlace_proyecto ? String(req.body.enlace_proyecto).trim() : null;
  if (enlace !== null && !esEnlace(enlace)) {
    return res.status(400).json({ error: 'El enlace debe empezar por http:// o https:// y tener maximo 500 caracteres.' });
  }
  // Si no eligio responsable y quien crea es docente, el responsable es el mismo docente
  let responsableId = req.body?.responsable_id ? Number(req.body.responsable_id) : null;
  if (responsableId === null && req.usuario.rol === 'docente') responsableId = req.usuario.id;
  // Exige nombre, fecha con forma AAAA-MM-DD y un responsable (400 = datos incompletos)
  if (!nombre || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_inicio ?? '') || !Number.isInteger(responsableId)) {
    return res.status(400).json({ error: 'Faltan datos: nombre, fecha_inicio (AAAA-MM-DD) y responsable.' });
  }
  // e es el espacio donde estoy trabajando
  const e = req.espacio;
  let grupoId = e.grupo_id; // 1. ¿A que grupo pertenece el proyecto?
  let semilleroId = null; //    ¿A que semillero se asigna (si a alguno)?
  try {
    if (e.tipo === 'semillero') {
      // Estoy en un semillero: el proyecto queda asignado a este semillero
      semilleroId = e.semillero_id;
      // y pertenece al grupo de ese semillero (se busca en la base)
      const { rows } = await query('SELECT grupo_id FROM semillero WHERE id = $1', [e.semillero_id]);
      grupoId = rows[0]?.grupo_id ?? null;
      // Si el semillero no tiene grupo, no se puede crear el proyecto
      if (!grupoId) {
        return res.status(400).json({ error: 'Este semillero aun no pertenece a un grupo. Los proyectos se crean en un grupo.' });
      }
    } else if (req.body?.semillero_id) {
      // Estoy en un grupo y eligio un semillero: debe ser uno de los semilleros del grupo
      semilleroId = Number(req.body.semillero_id);
      if (!e.semilleros.includes(semilleroId)) {
        return res.status(400).json({ error: 'Ese semillero no es de este grupo.' });
      }
    }
    // 2. El responsable: docente activo y miembro de este espacio.
    const { rows: resp } = await query(
      `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo AND r.nombre = 'docente'`,
      [responsableId]
    );
    if (resp.length === 0) return res.status(400).json({ error: 'El responsable debe ser un docente activo.' });
    if (!(await esMiembro(e.id, responsableId))) {
      return res.status(400).json({ error: 'El responsable debe ser miembro de este espacio.' });
    }
  } catch (err) {
    return responderError(err, res);
  }

  // Se pide una conexion propia para que BEGIN, COMMIT y ROLLBACK ocurran en la misma conexion
  const cliente = await pool.connect();
  try {
    // Todo va junto: el proyecto, su responsable y (si aplica) su semillero.
    // BEGIN abre la transaccion: o se guarda todo o no se guarda nada
    await cliente.query('BEGIN');
    // Guarda el proyecto y devuelve su id y su nombre
    const { rows } = await cliente.query(
      `INSERT INTO proyecto_investigacion (nombre, descripcion, grupo_id, usuario_id, fecha_inicio, enlace_proyecto)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, nombre`,
      [String(nombre).trim(), descripcion ? String(descripcion).trim() : null, grupoId, responsableId, fecha_inicio, enlace]
    );
    const proyecto = rows[0];
    // Anota al responsable como integrante del proyecto
    await cliente.query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por) VALUES ($1, $2, 'responsable', $3)`,
      [proyecto.id, responsableId, req.usuario.id]
    );
    // Si hay semillero, asigna el proyecto a ese semillero
    if (semilleroId) {
      await cliente.query(
        `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por) VALUES ($1, $2, $3)`,
        [proyecto.id, semilleroId, req.usuario.id]
      );
    }
    // Deja constancia en la bitacora dentro de la misma transaccion
    await registrar(cliente, req.usuario, 'crear', 'proyecto_investigacion', proyecto.id, proyecto.nombre);
    // COMMIT confirma todo; 201 significa "creado"
    await cliente.query('COMMIT');
    res.status(201).json(proyecto);
  } catch (err) {
    // Si algo fallo, ROLLBACK deshace todo lo que se alcanzo a guardar
    await cliente.query('ROLLBACK');
    responderError(err, res);
  } finally {
    // Pase lo que pase, la conexion se devuelve al grupo de conexiones
    cliente.release();
  }
});

// POST /api/proyectos/:id/semilleros  { semillero_id }  -> asigna el proyecto a un semillero de mi espacio
router.post('/:id/semilleros', async (req, res) => {
  // Toma el proyecto de la direccion (/:id) y el semillero del formulario, los dos como numeros
  const proyectoId = Number(req.params.id);
  const semilleroId = Number(req.body?.semillero_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(semilleroId)) {
    return res.status(400).json({ error: 'Falta el semillero_id.' });
  }
  try {
    // 404 significa "no existe": el proyecto debe ser de mi espacio
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // El semillero tambien debe ser de mi espacio
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(400).json({ error: 'Ese semillero no es de este espacio.' });
    }
    // 403 significa "no tienes permiso": solo el administrador o el responsable
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden asignarlo.' });
    }
    // Guarda la asignacion proyecto-semillero
    const { rows } = await query(
      `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por)
       VALUES ($1, $2, $3) RETURNING id, proyecto_id, semillero_id`,
      [proyectoId, semilleroId, req.usuario.id]
    );
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'asignar', 'proyecto_semillero', rows[0].id, `proyecto ${proyectoId} a semillero ${semilleroId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/proyectos/:id/integrantes  { usuario_id }  -> agrega un coinvestigador (debe ser miembro del espacio)
router.post('/:id/integrantes', async (req, res) => {
  // Toma el proyecto de la direccion y la persona del formulario, las dos como numeros
  const proyectoId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(usuarioId)) {
    return res.status(400).json({ error: 'Falta el usuario_id.' });
  }
  try {
    // El proyecto debe ser de mi espacio
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Solo el administrador o el responsable pueden agregar coinvestigadores
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden agregar coinvestigadores.' });
    }
    // La persona agregada debe ser miembro de este espacio
    if (!(await esMiembro(req.espacio.id, usuarioId))) {
      return res.status(400).json({ error: 'Esa persona no es miembro de este espacio.' });
    }
    // Guarda al coinvestigador
    const { rows } = await query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por)
       VALUES ($1, $2, 'coinvestigador', $3) RETURNING id, proyecto_id, usuario_id, rol`,
      [proyectoId, usuarioId, req.usuario.id]
    );
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'agregar', 'proyecto_integrante', rows[0].id, `proyecto ${proyectoId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Las cuatro fases que acepta la base de datos y como se muestran
const FASES = ['formulacion', 'en_ejecucion', 'resultados', 'cerrado'];

// PUT /api/proyectos/:id/fase  { fase }  -> cambia la fase del proyecto (solo administrador o responsable)
router.put('/:id/fase', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const fase = req.body?.fase;
  if (!Number.isInteger(proyectoId) || !FASES.includes(fase)) {
    return res.status(400).json({ error: 'Elige una fase valida: formulacion, en_ejecucion, resultados o cerrado.' });
  }
  try {
    // El proyecto debe ser de mi espacio
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Solo el administrador o el responsable pueden cambiar la fase
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden cambiar la fase.' });
    }
    // Se lee la fase actual para dejarla anotada en la bitacora
    const { rows: antes } = await query('SELECT fase FROM proyecto_investigacion WHERE id = $1', [proyectoId]);
    if (antes[0].fase === fase) {
      return res.status(400).json({ error: 'El proyecto ya esta en esa fase.' });
    }
    const { rows } = await query(
      'UPDATE proyecto_investigacion SET fase = $1 WHERE id = $2 RETURNING id, nombre, fase',
      [fase, proyectoId]
    );
    await registrar({ query }, req.usuario, 'cambiar_fase', 'proyecto_investigacion', proyectoId, `${antes[0].fase} a ${fase}`);
    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/proyectos/:id/enlace  { enlace_proyecto }  -> cambia el enlace del proyecto (solo administrador o responsable)
// Si llega vacio, se borra el enlace.
router.put('/:id/enlace', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const enlace = req.body?.enlace_proyecto ? String(req.body.enlace_proyecto).trim() : null;
  if (!Number.isInteger(proyectoId) || (enlace !== null && !esEnlace(enlace))) {
    return res.status(400).json({ error: 'El enlace debe empezar por http:// o https:// y tener maximo 500 caracteres.' });
  }
  try {
    // El proyecto debe ser de mi espacio
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    // Solo el administrador o el responsable pueden cambiar el enlace
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden cambiar el enlace.' });
    }
    const { rows } = await query(
      'UPDATE proyecto_investigacion SET enlace_proyecto = $1 WHERE id = $2 RETURNING id, nombre, enlace_proyecto',
      [enlace, proyectoId]
    );
    await registrar({ query }, req.usuario, 'cambiar_enlace', 'proyecto_investigacion', proyectoId, enlace ?? 'enlace borrado');
    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;