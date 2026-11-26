// routes/proyectos.js - proyectos de investigacion DEL ESPACIO donde estoy trabajando.
// Un proyecto se ve en un espacio si es del grupo de ese espacio, o esta asignado a alguno de sus semilleros.
import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio, requiereRolEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin, requiereEspacio);

// Condicion SQL "este proyecto pertenece a mi espacio". $1 = id del grupo (o null), $2 = ids de semilleros.
const ENESPACIO = `(p.grupo_id = $1 OR EXISTS (
    SELECT 1 FROM proyecto_semillero ps
     WHERE ps.proyecto_id = p.id AND ps.activo AND ps.semillero_id = ANY($2::int[])))`;

// ¿El proyecto es de mi espacio? Si no, para la persona es como si no existiera (404).
async function proyectoEnEspacio(espacio, proyectoId) {
  const { rows } = await query(
    `SELECT 1 FROM proyecto_investigacion p WHERE p.id = $3 AND p.activo AND ${ENESPACIO}`,
    [espacio.grupo_id, espacio.semilleros, proyectoId]
  );
  return rows.length > 0;
}

// El administrador o el responsable del proyecto pueden cambiarlo.
async function puedeGestionar(usuario, proyectoId) {
  if (usuario.rol === 'administrador') return true;
  const { rows } = await query(
    `SELECT 1 FROM proyecto_integrante
      WHERE proyecto_id = $1 AND usuario_id = $2 AND rol = 'responsable' AND activo`,
    [proyectoId, usuario.id]
  );
  return rows.length > 0;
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
    const { rows } = await query(
      `SELECT p.id, p.nombre, p.fase, to_char(p.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
              g.nombre AS grupo, u.nombre || ' ' || u.apellido AS responsable,
              (SELECT string_agg(s.nombre, ', ' ORDER BY s.nombre)
                 FROM proyecto_semillero ps JOIN semillero s ON s.id = ps.semillero_id
                WHERE ps.proyecto_id = p.id AND ps.activo) AS semilleros,
              (SELECT string_agg(c.nombre || ' ' || c.apellido, ', ' ORDER BY c.apellido)
                 FROM proyecto_integrante pi JOIN usuario c ON c.id = pi.usuario_id
                WHERE pi.proyecto_id = p.id AND pi.rol = 'coinvestigador' AND pi.activo) AS coinvestigadores
         FROM proyecto_investigacion p
         JOIN grupo_investigacion g ON g.id = p.grupo_id
         JOIN usuario u ON u.id = p.usuario_id
        WHERE p.activo AND ${ENESPACIO} ORDER BY p.nombre`,
      [req.espacio.grupo_id, req.espacio.semilleros]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/proyectos  { nombre, descripcion, fecha_inicio, responsable_id, semillero_id (opcional) }
// Lo crean la lider o la dinamizadora del espacio. El grupo y el semillero salen del ESPACIO, no del formulario:
//   - en un grupo: el proyecto es del grupo (y puede asignarse a uno de sus semilleros)
//   - en un semillero: el proyecto es del grupo del semillero y queda asignado a este semillero
router.post('/', requiereRolEspacio('lider', 'dinamizador'), async (req, res) => {
  const { nombre, descripcion, fecha_inicio } = req.body ?? {};
  let responsableId = req.body?.responsable_id ? Number(req.body.responsable_id) : null;
  if (responsableId === null && req.usuario.rol === 'docente') responsableId = req.usuario.id;
  if (!nombre || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_inicio ?? '') || !Number.isInteger(responsableId)) {
    return res.status(400).json({ error: 'Faltan datos: nombre, fecha_inicio (AAAA-MM-DD) y responsable.' });
  }
  const e = req.espacio;
  let grupoId = e.grupo_id; // 1. ¿A que grupo pertenece el proyecto?
  let semilleroId = null; //    ¿A que semillero se asigna (si a alguno)?
  try {
    if (e.tipo === 'semillero') {
      semilleroId = e.semillero_id;
      const { rows } = await query('SELECT grupo_id FROM semillero WHERE id = $1', [e.semillero_id]);
      grupoId = rows[0]?.grupo_id ?? null;
      if (!grupoId) {
        return res.status(400).json({ error: 'Este semillero aun no pertenece a un grupo. Los proyectos se crean en un grupo.' });
      }
    } else if (req.body?.semillero_id) {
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

  const cliente = await pool.connect();
  try {
    // Todo va junto: el proyecto, su responsable y (si aplica) su semillero.
    await cliente.query('BEGIN');
    const { rows } = await cliente.query(
      `INSERT INTO proyecto_investigacion (nombre, descripcion, grupo_id, usuario_id, fecha_inicio)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, nombre`,
      [String(nombre).trim(), descripcion ? String(descripcion).trim() : null, grupoId, responsableId, fecha_inicio]
    );
    const proyecto = rows[0];
    await cliente.query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por) VALUES ($1, $2, 'responsable', $3)`,
      [proyecto.id, responsableId, req.usuario.id]
    );
    if (semilleroId) {
      await cliente.query(
        `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por) VALUES ($1, $2, $3)`,
        [proyecto.id, semilleroId, req.usuario.id]
      );
    }
    await registrar(cliente, req.usuario, 'crear', 'proyecto_investigacion', proyecto.id, proyecto.nombre);
    await cliente.query('COMMIT');
    res.status(201).json(proyecto);
  } catch (err) {
    await cliente.query('ROLLBACK');
    responderError(err, res);
  } finally {
    cliente.release();
  }
});

// POST /api/proyectos/:id/semilleros  { semillero_id }  -> asigna el proyecto a un semillero de mi espacio
router.post('/:id/semilleros', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const semilleroId = Number(req.body?.semillero_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(semilleroId)) {
    return res.status(400).json({ error: 'Falta el semillero_id.' });
  }
  try {
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(400).json({ error: 'Ese semillero no es de este espacio.' });
    }
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden asignarlo.' });
    }
    const { rows } = await query(
      `INSERT INTO proyecto_semillero (proyecto_id, semillero_id, asignado_por)
       VALUES ($1, $2, $3) RETURNING id, proyecto_id, semillero_id`,
      [proyectoId, semilleroId, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'asignar', 'proyecto_semillero', rows[0].id, `proyecto ${proyectoId} a semillero ${semilleroId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/proyectos/:id/integrantes  { usuario_id }  -> agrega un coinvestigador (debe ser miembro del espacio)
router.post('/:id/integrantes', async (req, res) => {
  const proyectoId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(proyectoId) || !Number.isInteger(usuarioId)) {
    return res.status(400).json({ error: 'Falta el usuario_id.' });
  }
  try {
    if (!(await proyectoEnEspacio(req.espacio, proyectoId))) {
      return res.status(404).json({ error: 'Ese proyecto no existe en este espacio.' });
    }
    if (!(await puedeGestionar(req.usuario, proyectoId))) {
      return res.status(403).json({ error: 'Solo el administrador o el responsable del proyecto pueden agregar coinvestigadores.' });
    }
    if (!(await esMiembro(req.espacio.id, usuarioId))) {
      return res.status(400).json({ error: 'Esa persona no es miembro de este espacio.' });
    }
    const { rows } = await query(
      `INSERT INTO proyecto_integrante (proyecto_id, usuario_id, rol, agregado_por)
       VALUES ($1, $2, 'coinvestigador', $3) RETURNING id, proyecto_id, usuario_id, rol`,
      [proyectoId, usuarioId, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'agregar', 'proyecto_integrante', rows[0].id, `proyecto ${proyectoId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

export default router;