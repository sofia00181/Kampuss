// routes/espacios.js - los espacios de trabajo (grupos y semilleros) y quien esta en cada uno.
// Un "espacio" es un grupo o un semillero visto como un lugar de trabajo separado.
// Una persona puede estar en varios espacios, con un papel distinto en cada uno (tabla membresia).
//
// Rutas SIN espacio elegido (sirven para entrar):
//   GET  /api/espacios/mis          -> mis espacios
//   POST /api/espacios              -> crear un grupo o semillero (y quedar como su lider)
//   POST /api/espacios/unirse       -> unirme con un codigo
// Rutas DEL espacio activo (llevan la cabecera X-Espacio-Id):
//   GET  /api/espacios/activo ...   -> datos, miembros, candidatos, codigo
// crypto es una herramienta que ya trae Node: aqui sirve para generar el codigo al azar
import crypto from 'node:crypto';
import { Router } from 'express';
// pool permite abrir una conexion propia (para las transacciones); query hace consultas sencillas
import pool, { query } from '../db.js';
// tienePermiso revisa si un rol puede hacer algo (tabla rol_permiso)
import { requiereLogin, tienePermiso } from '../middleware/auth.js';
// requiereEspacio revisa que estoy dentro de un espacio; requiereRolEspacio revisa mi papel en el
import { requiereEspacio, requiereRolEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin); // todo lo de este archivo exige sesion iniciada

// Codigo para unirse: 8 letras y numeros al azar (ejemplo: 3F9A12CD).
// 4 bytes al azar escritos en hexadecimal dan 8 caracteres; toUpperCase los pasa a mayusculas
const nuevoCodigo = () => crypto.randomBytes(4).toString('hex').toUpperCase();

// ---------- Entrar: mis espacios, crear, unirme ----------

// GET /api/espacios/mis -> los espacios donde estoy (la administradora ve todos)
router.get('/mis', async (req, res) => {
  try {
    // La administradora ve todos los espacios; los demas, solo donde tienen membresia activa
    const esAdmin = req.usuario.rol === 'administrador';
    // vista_espacio es una vista de la base que junta el grupo o el semillero con su espacio.
    // COALESCE: si no tengo membresia (caso de la administradora), mi papel se muestra como 'administrador'.
    // Las dos subconsultas cuentan los miembros activos y los semilleros activos del grupo
    const { rows } = await query(
      `SELECT v.id, v.tipo, v.nombre, v.grupo_id, v.semillero_id,
              pv.nombre AS grupo_padre,
              COALESCE(m.rol_espacio, 'administrador') AS mi_rol,
              (SELECT count(*) FROM membresia x WHERE x.espacio_id = v.id AND x.activo)::int AS miembros,
              (SELECT count(*) FROM semillero s WHERE s.grupo_id = v.grupo_id AND s.activo)::int AS semilleros
         FROM vista_espacio v
         LEFT JOIN vista_espacio pv ON pv.id = v.espacio_padre_id
         LEFT JOIN membresia m ON m.espacio_id = v.id AND m.usuario_id = $1 AND m.activo
        WHERE v.activo AND (m.id IS NOT NULL OR $2::boolean)
        ORDER BY v.tipo, v.nombre`,
      // $1 es mi id (del token) y $2 dice si soy administradora
      [req.usuario.id, esAdmin]
    );
    res.json(rows);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// POST /api/espacios
//   grupo:     { tipo: 'grupo', nombre, linea_id }
//   semillero: { tipo: 'semillero', nombre, tipo_semillero, objetivo, grupo_espacio_id (opcional) }
// Quien lo crea queda como LIDER. La administradora puede mandar lider_id (un docente) para dejarlo a el.
router.post('/', async (req, res) => {
  // b son los datos del formulario; el nombre se limpia de espacios sobrantes
  const b = req.body ?? {};
  const tipo = b.tipo;
  const nombre = String(b.nombre ?? '').trim();
  // Primero solo se revisa el tipo (400 = datos incompletos)
  if (!['grupo', 'semillero'].includes(tipo)) {
    return res.status(400).json({ error: 'Falta el tipo: grupo o semillero.' });
  }
  try {
    // Primero el permiso: si el rol no puede crear, no importa que falten datos (crear_grupos o crear_semilleros)
    const permiso = tipo === 'grupo' ? 'crear_grupos' : 'crear_semilleros';
    // 403 significa "no tienes permiso"
    if (!(await tienePermiso(req.usuario.rol, permiso))) {
      return res.status(403).json({ error: `Tu rol no puede crear ${tipo === 'grupo' ? 'grupos' : 'semilleros'}.` });
    }
    // Despues los datos
    if (nombre.length < 3) {
      return res.status(400).json({ error: 'El nombre debe tener al menos 3 letras.' });
    }

    // Quien sera el lider
    // Por defecto, quien crea el espacio
    let liderId = req.usuario.id;
    if (b.lider_id != null) {
      // Solo la administradora puede dejar a otra persona como lider
      if (req.usuario.rol !== 'administrador') {
        return res.status(403).json({ error: 'Solo la administradora puede elegir a otra persona como lider.' });
      }
      liderId = Number(b.lider_id);
      // El lider elegido debe ser un docente con cuenta activa
      const { rows } = await query(
        `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo AND r.nombre = 'docente'`,
        [liderId]
      );
      if (rows.length === 0) return res.status(400).json({ error: 'El lider debe ser un docente activo.' });
    }

    let grupoId = null; // grupo al que pertenece el semillero (opcional)
    if (tipo === 'semillero' && b.grupo_espacio_id != null) {
      // Revisa que ese grupo exista y que yo pertenezca a el (o sea administradora)
      const { rows } = await query(
        `SELECT e.grupo_id FROM espacio e
           LEFT JOIN membresia m ON m.espacio_id = e.id AND m.usuario_id = $2 AND m.activo
          WHERE e.id = $1 AND e.tipo = 'grupo' AND e.activo AND (m.id IS NOT NULL OR $3::boolean)`,
        [Number(b.grupo_espacio_id), req.usuario.id, req.usuario.rol === 'administrador']
      );
      if (rows.length === 0) return res.status(403).json({ error: 'Solo puedes crear semilleros en un grupo al que perteneces.' });
      grupoId = rows[0].grupo_id;
    }

    // Un grupo necesita su linea de investigacion
    if (tipo === 'grupo' && !Number.isInteger(Number(b.linea_id))) {
      return res.status(400).json({ error: 'Falta elegir la linea de investigacion del grupo.' });
    }
    // Un semillero necesita su tipo (exploracion o profundizacion) y un objetivo de al menos 3 letras
    if (tipo === 'semillero' && (!['exploracion', 'profundizacion'].includes(b.tipo_semillero) || String(b.objetivo ?? '').trim().length < 3)) {
      return res.status(400).json({ error: 'Faltan datos del semillero: tipo (exploracion o profundizacion) y objetivo.' });
    }

    // Todo va junto: la fila del grupo o semillero, su espacio y su lider. O todo, o nada.
    // Se pide una conexion propia para que BEGIN, COMMIT y ROLLBACK ocurran en la misma conexion
    const cliente = await pool.connect();
    try {
      // BEGIN abre la transaccion
      await cliente.query('BEGIN');
      // origenId es el id del grupo o del semillero recien creado
      let origenId;
      if (tipo === 'grupo') {
        // Guarda el grupo
        const r = await cliente.query(
          'INSERT INTO grupo_investigacion (nombre, linea_id, creado_por) VALUES ($1, $2, $3) RETURNING id',
          [nombre, Number(b.linea_id), req.usuario.id]
        );
        origenId = r.rows[0].id;
      } else {
        // Guarda el semillero
        const r = await cliente.query(
          `INSERT INTO semillero (nombre, tipo, grupo_id, objetivo, creado_por)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [nombre, b.tipo_semillero, grupoId, String(b.objetivo).trim(), req.usuario.id]
        );
        origenId = r.rows[0].id;
      }
      // Crea el espacio de ese grupo o semillero, con su codigo para unirse
      const esp = await cliente.query(
        `INSERT INTO espacio (tipo, grupo_id, semillero_id, codigo_union, creado_por)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, codigo_union`,
        [tipo, tipo === 'grupo' ? origenId : null, tipo === 'semillero' ? origenId : null, nuevoCodigo(), req.usuario.id]
      );
      // Deja al lider como primer miembro del espacio
      await cliente.query(
        `INSERT INTO membresia (espacio_id, usuario_id, rol_espacio, agregado_por) VALUES ($1, $2, 'lider', $3)`,
        [esp.rows[0].id, liderId, req.usuario.id]
      );
      // Deja constancia en la bitacora dentro de la misma transaccion
      await registrar(cliente, req.usuario, 'crear', 'espacio', esp.rows[0].id, `${tipo}: ${nombre}`);
      // COMMIT confirma todo; 201 significa "creado"
      await cliente.query('COMMIT');
      res.status(201).json({ id: esp.rows[0].id, tipo, nombre, codigo_union: esp.rows[0].codigo_union });
    } catch (e) {
      // Si algo fallo, ROLLBACK deshace todo y el error se pasa al catch de afuera
      await cliente.query('ROLLBACK');
      throw e;
    } finally {
      // Pase lo que pase, la conexion se devuelve al grupo de conexiones
      cliente.release();
    }
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/unirse  { codigo } -> entro a un espacio como integrante
router.post('/unirse', async (req, res) => {
  // El codigo se limpia y se pasa a mayusculas, como se genero
  const codigo = String(req.body?.codigo ?? '').trim().toUpperCase();
  if (codigo.length < 4) return res.status(400).json({ error: 'Escribe el codigo del espacio.' });
  try {
    // Busca el espacio activo que tenga ese codigo
    const { rows: esp } = await query(
      'SELECT v.id, v.nombre, v.tipo FROM vista_espacio v WHERE v.codigo_union = $1 AND v.activo',
      [codigo]
    );
    // 404 significa "no existe"
    if (esp.length === 0) return res.status(404).json({ error: 'Ese codigo no existe o el espacio esta inactivo.' });
    // Si ya estuvo y salio, se reactiva; si ya esta activo, no se repite.
    // ON CONFLICT: si ya existe esa pareja espacio-persona, en vez de crear otra fila se actualiza la que hay.
    // El WHERE final hace que solo se reactive si estaba inactiva; si ya estaba activa, no cambia nada y RETURNING no devuelve filas
    const { rows } = await query(
      `INSERT INTO membresia (espacio_id, usuario_id, rol_espacio, agregado_por)
       VALUES ($1, $2, 'integrante', $2)
       ON CONFLICT (espacio_id, usuario_id) DO UPDATE
          SET activo = true, rol_espacio = 'integrante', inactivado_por = NULL, fecha_inactivacion = NULL,
              fecha_union = now()
        WHERE membresia.activo = false
       RETURNING id`,
      [esp[0].id, req.usuario.id]
    );
    // Sin filas = ya estaba activa: 409 significa "conflicto"
    if (rows.length === 0) return res.status(409).json({ error: 'Ya perteneces a este espacio.' });
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'unirse', 'espacio', esp[0].id, esp[0].nombre);
    res.status(201).json({ id: esp[0].id, nombre: esp[0].nombre, tipo: esp[0].tipo });
  } catch (e) {
    responderError(e, res);
  }
});

// ---------- Dentro del espacio activo (X-Espacio-Id) ----------
// Guardia reutilizable para las rutas de abajo
const gestiona = requiereRolEspacio('lider'); // solo lider (o administradora) gestiona miembros y codigo

// GET /api/espacios/activo -> datos del espacio donde estoy
router.get('/activo', requiereEspacio, async (req, res) => {
  // e es el espacio donde estoy trabajando (lo puso el middleware requiereEspacio)
  const e = req.espacio;
  try {
    // CASE WHEN $2: el codigo para unirse solo se muestra a la lider; los demas lo reciben vacio
    const { rows } = await query(
      `SELECT v.id, v.tipo, v.nombre, v.grupo_id, v.semillero_id, v.espacio_padre_id, pv.nombre AS grupo_padre,
              CASE WHEN $2 THEN v.codigo_union END AS codigo_union,
              (SELECT count(*) FROM membresia x WHERE x.espacio_id = v.id AND x.activo)::int AS miembros,
              s.objetivo, s.tipo AS tipo_semillero, l.nombre AS linea
         FROM vista_espacio v
         LEFT JOIN vista_espacio pv ON pv.id = v.espacio_padre_id
         LEFT JOIN semillero s ON s.id = v.semillero_id
         LEFT JOIN grupo_investigacion g ON g.id = v.grupo_id
         LEFT JOIN linea_investigacion l ON l.id = g.linea_id
        WHERE v.id = $1`,
      [e.id, e.rol === 'lider']
    );
    // Si estoy en un grupo, tambien se piden sus semilleros (con el id del espacio de cada uno)
    let semilleros = [];
    if (e.tipo === 'grupo') {
      const r = await query(
        `SELECT s.id, s.nombre, s.tipo, ev.id AS espacio_id
           FROM semillero s JOIN espacio ev ON ev.semillero_id = s.id
          WHERE s.grupo_id = $1 AND s.activo ORDER BY s.nombre`,
        [e.grupo_id]
      );
      semilleros = r.rows;
    }
    // Junta los datos del espacio, mi papel y los semilleros en una sola respuesta
    res.json({ ...rows[0], mi_rol: e.rol, semilleros_del_grupo: semilleros });
  } catch (err) {
    responderError(err, res);
  }
});

// GET /api/espacios/activo/miembros -> quienes estan en el espacio
router.get('/activo/miembros', requiereEspacio, async (req, res) => {
  try {
    // El ORDER BY con CASE pone primero a la lider, luego dinamizadores, integrantes y apoyo; dentro de cada papel, por apellido
    const { rows } = await query(
      `SELECT u.id AS usuario_id, u.nombre, u.apellido, r.nombre AS rol_global, m.rol_espacio
         FROM membresia m JOIN usuario u ON u.id = m.usuario_id JOIN rol r ON r.id = u.rol_id
        WHERE m.espacio_id = $1 AND m.activo AND u.activo
        ORDER BY CASE m.rol_espacio WHEN 'lider' THEN 1 WHEN 'dinamizador' THEN 2 WHEN 'integrante' THEN 3 ELSE 4 END,
                 u.apellido, u.nombre`,
      [req.espacio.id]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// GET /api/espacios/activo/candidatos -> personas con cuenta que aun NO estan en este espacio
// gestiona: solo la lider (o la administradora) puede ver esta lista
router.get('/activo/candidatos', requiereEspacio, gestiona, async (req, res) => {
  try {
    // NOT EXISTS deja por fuera a quienes ya tienen membresia activa en este espacio
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.activo AND NOT EXISTS (
                SELECT 1 FROM membresia m WHERE m.espacio_id = $1 AND m.usuario_id = u.id AND m.activo)
        ORDER BY u.apellido, u.nombre`,
      [req.espacio.id]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/miembros  { usuario_id, rol_espacio } -> agregar a alguien
router.post('/activo/miembros', requiereEspacio, gestiona, async (req, res) => {
  // La persona (como numero) y el papel que tendra; el papel de lider no se puede asignar desde aqui
  const usuarioId = Number(req.body?.usuario_id);
  const papel = req.body?.rol_espacio;
  if (!Number.isInteger(usuarioId) || !['dinamizador', 'integrante', 'apoyo'].includes(papel)) {
    return res.status(400).json({ error: 'Faltan datos: usuario_id y rol_espacio (dinamizador, integrante o apoyo).' });
  }
  try {
    // La persona debe tener una cuenta activa
    const { rows: u } = await query('SELECT 1 FROM usuario WHERE id = $1 AND activo', [usuarioId]);
    if (u.length === 0) return res.status(400).json({ error: 'Ese usuario no existe o esta inactivo.' });
    // Igual que en /unirse: si ya estuvo y salio, se reactiva con el papel nuevo; si ya esta activa, no se repite.
    // EXCLUDED es el valor nuevo que se intento insertar
    const { rows } = await query(
      `INSERT INTO membresia (espacio_id, usuario_id, rol_espacio, agregado_por)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (espacio_id, usuario_id) DO UPDATE
          SET activo = true, rol_espacio = EXCLUDED.rol_espacio, agregado_por = EXCLUDED.agregado_por,
              inactivado_por = NULL, fecha_inactivacion = NULL, fecha_union = now()
        WHERE membresia.activo = false
       RETURNING id`,
      [req.espacio.id, usuarioId, papel, req.usuario.id]
    );
    // Sin filas = ya estaba en el espacio (409 = conflicto)
    if (rows.length === 0) return res.status(409).json({ error: 'Esa persona ya esta en el espacio.' });
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'agregar', 'membresia', rows[0].id, `espacio ${req.espacio.id}`);
    res.status(201).json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/espacios/activo/miembros/:usuarioId  { rol_espacio } -> cambiar su papel (no se toca al lider)
router.put('/activo/miembros/:usuarioId', requiereEspacio, gestiona, async (req, res) => {
  // La persona sale de la direccion (/:usuarioId); el papel nuevo, del formulario
  const usuarioId = Number(req.params.usuarioId);
  const papel = req.body?.rol_espacio;
  if (!Number.isInteger(usuarioId) || !['dinamizador', 'integrante', 'apoyo'].includes(papel)) {
    return res.status(400).json({ error: 'Papel no valido (dinamizador, integrante o apoyo).' });
  }
  try {
    // Cambia el papel solo de quien esta activo y no es la lider (rol_espacio <> 'lider')
    const { rows } = await query(
      `UPDATE membresia SET rol_espacio = $3
        WHERE espacio_id = $1 AND usuario_id = $2 AND activo AND rol_espacio <> 'lider' RETURNING id`,
      [req.espacio.id, usuarioId, papel]
    );
    // Sin filas: esa persona no esta en el espacio, o es la lider (404 = no existe)
    if (rows.length === 0) return res.status(404).json({ error: 'Esa persona no esta en el espacio o es la lider.' });
    // Deja constancia en la bitacora con el papel nuevo
    await registrar({ query }, req.usuario, 'cambiar_papel', 'membresia', rows[0].id, papel);
    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/miembros/:usuarioId/inactivar -> sacar a alguien (no se borra: se inactiva)
router.post('/activo/miembros/:usuarioId/inactivar', requiereEspacio, gestiona, async (req, res) => {
  const usuarioId = Number(req.params.usuarioId);
  try {
    // Inactiva (activo = false) y anota quien lo hizo y cuando; la fila NO se borra, queda el historial
    const { rows } = await query(
      `UPDATE membresia SET activo = false, inactivado_por = $3, fecha_inactivacion = now()
        WHERE espacio_id = $1 AND usuario_id = $2 AND activo AND rol_espacio <> 'lider' RETURNING id`,
      [req.espacio.id, usuarioId, req.usuario.id]
    );
    // Sin filas: esa persona no esta en el espacio, o es la lider
    if (rows.length === 0) return res.status(404).json({ error: 'Esa persona no esta en el espacio o es la lider.' });
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'inactivar', 'membresia', rows[0].id, `espacio ${req.espacio.id}`);
    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/salir -> yo me salgo del espacio (la lider no puede: primero se cambia de lider)
router.post('/activo/salir', requiereEspacio, async (req, res) => {
  try {
    // Misma idea que inactivar, pero sobre MI propia membresia (mi id sale del token)
    const { rows } = await query(
      `UPDATE membresia SET activo = false, inactivado_por = $2, fecha_inactivacion = now()
        WHERE espacio_id = $1 AND usuario_id = $2 AND activo AND rol_espacio <> 'lider' RETURNING id`,
      [req.espacio.id, req.usuario.id]
    );
    // Sin filas: no estoy en el espacio, o soy la lider (409 = conflicto)
    if (rows.length === 0) return res.status(409).json({ error: 'No puedes salir: no estas en el espacio o eres su lider.' });
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'salir', 'membresia', rows[0].id, `espacio ${req.espacio.id}`);
    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/codigo -> genera un codigo nuevo (el anterior deja de servir)
router.post('/activo/codigo', requiereEspacio, gestiona, async (req, res) => {
  try {
    // Reemplaza el codigo del espacio por uno nuevo y devuelve el nuevo
    const { rows } = await query('UPDATE espacio SET codigo_union = $2 WHERE id = $1 RETURNING codigo_union', [
      req.espacio.id,
      nuevoCodigo(),
    ]);
    // Deja constancia en la bitacora (no se anota el codigo, por seguridad)
    await registrar({ query }, req.usuario, 'renovar_codigo', 'espacio', req.espacio.id, null);
    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;