
// espacios.js - maneja los grupos, semilleros y las personas que hacen parte de ellos.
// Cada espacio funciona como un lugar de trabajo independiente.
// Una persona puede pertenecer a varios espacios y tener un papel diferente en cada uno.

// crypto permite generar codigos aleatorios para que otras personas puedan unirse.
import crypto from 'node:crypto';
import { Router } from 'express';
// pool permite abrir una conexion propia y query sirve para hacer consultas a la base de datos.
import pool, { query } from '../db.js';
// requiereLogin verifica que la persona haya iniciado sesion.
// tienePermiso comprueba si su rol tiene autorizacion para realizar una accion.
import { requiereLogin, tienePermiso } from '../middleware/auth.js';
// requiereEspacio comprueba que la persona tenga acceso al espacio.
// requiereRolEspacio verifica que tenga el papel necesario para realizar una accion.
import { requiereEspacio, requiereRolEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Todas las rutas de este archivo requieren que la persona haya iniciado sesion.
router.use(requiereLogin);

// Genera un codigo de 8 caracteres para que otras personas puedan unirse al espacio.
const nuevoCodigo = () => crypto.randomBytes(4).toString('hex').toUpperCase();

// ---------- Consultar espacios, crear y unirse ----------

// GET /api/espacios/mis -> muestra los espacios a los que pertenezco.
router.get('/mis', async (req, res) => {
  try {
    // La administradora puede consultar todos los espacios.
    // Los demas usuarios solamente ven aquellos donde tienen una membresia activa.
    const esAdmin = req.usuario.rol === 'administrador';

    // Consulta los grupos y semilleros junto con mi papel en cada uno.
    // Tambien cuenta los miembros activos y los semilleros que tiene cada grupo.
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
      // Envia el id de la persona y confirma si tiene el rol de administradora.
      [req.usuario.id, esAdmin]
    );

    // Devuelve la lista de espacios encontrados.
    res.json(rows);
  } catch (e) {
    // Si ocurre un problema con la consulta, envia el error correspondiente.
    responderError(e, res);
  }
});

// POST /api/espacios
// Permite crear un grupo o un semillero.
// Quien lo crea queda como lider, aunque la administradora puede elegir a un docente.
router.post('/', async (req, res) => {
  // Obtiene los datos enviados desde el formulario.
  const b = req.body ?? {};
  const tipo = b.tipo;
  const nombre = String(b.nombre ?? '').trim();

  // Comprueba que se haya seleccionado si se quiere crear un grupo o un semillero.
  if (!['grupo', 'semillero'].includes(tipo)) {
    return res.status(400).json({ error: 'Falta el tipo: grupo o semillero.' });
  }

  try {
    // Revisa si el rol de la persona tiene permiso para crear el tipo de espacio elegido.
    const permiso = tipo === 'grupo' ? 'crear_grupos' : 'crear_semilleros';

    // Si no tiene el permiso correspondiente, no permite continuar.
    if (!(await tienePermiso(req.usuario.rol, permiso))) {
      return res.status(403).json({ error: `Tu rol no puede crear ${tipo === 'grupo' ? 'grupos' : 'semilleros'}.` });
    }

    // Comprueba que el nombre tenga al menos 3 caracteres.
    if (nombre.length < 3) {
      return res.status(400).json({ error: 'El nombre debe tener al menos 3 letras.' });
    }

    // Por defecto, la persona que crea el espacio queda como lider.
    let liderId = req.usuario.id;

    if (b.lider_id != null) {
      // Solamente la administradora puede elegir a otra persona como lider.
      if (req.usuario.rol !== 'administrador') {
        return res.status(403).json({ error: 'Solo la administradora puede elegir a otra persona como lider.' });
      }

      liderId = Number(b.lider_id);

      // Comprueba que la persona elegida sea un docente con cuenta activa.
      const { rows } = await query(
        `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo AND r.nombre = 'docente'`,
        [liderId]
      );

      if (rows.length === 0) return res.status(400).json({ error: 'El lider debe ser un docente activo.' });
    }

    // Guarda el grupo al que pertenecera el semillero, si se selecciono uno.
    let grupoId = null;

    if (tipo === 'semillero' && b.grupo_espacio_id != null) {
      // Comprueba que el grupo exista, este activo y que la persona pertenezca a el.
      // La administradora puede realizar esta accion sin tener una membresia.
      const { rows } = await query(
        `SELECT e.grupo_id FROM espacio e
           LEFT JOIN membresia m ON m.espacio_id = e.id AND m.usuario_id = $2 AND m.activo
          WHERE e.id = $1 AND e.tipo = 'grupo' AND e.activo AND (m.id IS NOT NULL OR $3::boolean)`,
        [Number(b.grupo_espacio_id), req.usuario.id, req.usuario.rol === 'administrador']
      );

      if (rows.length === 0) return res.status(403).json({ error: 'Solo puedes crear semilleros en un grupo al que perteneces.' });

      grupoId = rows[0].grupo_id;
    }

    // Para crear un grupo es obligatorio seleccionar una linea de investigacion.
    if (tipo === 'grupo' && !Number.isInteger(Number(b.linea_id))) {
      return res.status(400).json({ error: 'Falta elegir la linea de investigacion del grupo.' });
    }

    // Para crear un semillero se necesita seleccionar su tipo y escribir un objetivo.
    if (tipo === 'semillero' && (!['exploracion', 'profundizacion'].includes(b.tipo_semillero) || String(b.objetivo ?? '').trim().length < 3)) {
      return res.status(400).json({ error: 'Faltan datos del semillero: tipo (exploracion o profundizacion) y objetivo.' });
    }

    // Guarda toda la informacion en una sola transaccion.
    // Asi se evita que quede creado un grupo o semillero sin su espacio y sin su lider.
    const cliente = await pool.connect();

    try {
      // Inicia la transaccion.
      await cliente.query('BEGIN');

      // Guarda el id del grupo o semillero que se acaba de crear.
      let origenId;

      if (tipo === 'grupo') {
        // Registra el nuevo grupo de investigacion.
        const r = await cliente.query(
          'INSERT INTO grupo_investigacion (nombre, linea_id, creado_por) VALUES ($1, $2, $3) RETURNING id',
          [nombre, Number(b.linea_id), req.usuario.id]
        );

        origenId = r.rows[0].id;
      } else {
        // Registra el nuevo semillero con su tipo, objetivo y grupo al que pertenece.
        const r = await cliente.query(
          `INSERT INTO semillero (nombre, tipo, grupo_id, objetivo, creado_por)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [nombre, b.tipo_semillero, grupoId, String(b.objetivo).trim(), req.usuario.id]
        );

        origenId = r.rows[0].id;
      }

      // Crea el espacio de trabajo y genera el codigo que se utilizara para unirse.
      const esp = await cliente.query(
        `INSERT INTO espacio (tipo, grupo_id, semillero_id, codigo_union, creado_por)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, codigo_union`,
        [tipo, tipo === 'grupo' ? origenId : null, tipo === 'semillero' ? origenId : null, nuevoCodigo(), req.usuario.id]
      );

      // Agrega al lider como primer miembro del espacio.
      await cliente.query(
        `INSERT INTO membresia (espacio_id, usuario_id, rol_espacio, agregado_por) VALUES ($1, $2, 'lider', $3)`,
        [esp.rows[0].id, liderId, req.usuario.id]
      );

      // Registra en la bitacora la creacion del espacio.
      await registrar(cliente, req.usuario, 'crear', 'espacio', esp.rows[0].id, `${tipo}: ${nombre}`);

      // Confirma todos los cambios realizados.
      await cliente.query('COMMIT');

      // Devuelve los datos del espacio creado y su codigo para unirse.
      res.status(201).json({ id: esp.rows[0].id, tipo, nombre, codigo_union: esp.rows[0].codigo_union });
    } catch (e) {
      // Si algo falla, cancela los cambios realizados en la transaccion.
      await cliente.query('ROLLBACK');
      throw e;
    } finally {
      // Devuelve la conexion para que pueda utilizarse nuevamente.
      cliente.release();
    }
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/unirse { codigo } -> permite entrar a un espacio usando su codigo.
router.post('/unirse', async (req, res) => {
  // Obtiene el codigo, quita los espacios y lo convierte a mayusculas.
  const codigo = String(req.body?.codigo ?? '').trim().toUpperCase();

  if (codigo.length < 4) return res.status(400).json({ error: 'Escribe el codigo del espacio.' });

  try {
    // Busca el espacio activo que tenga el codigo ingresado.
    const { rows: esp } = await query(
      'SELECT v.id, v.nombre, v.tipo FROM vista_espacio v WHERE v.codigo_union = $1 AND v.activo',
      [codigo]
    );

    // Si no encuentra el espacio, informa que el codigo no existe o ya no esta activo.
    if (esp.length === 0) return res.status(404).json({ error: 'Ese codigo no existe o el espacio esta inactivo.' });

    // Si la persona ya habia pertenecido al espacio y salio, se activa nuevamente su membresia.
    // Si ya pertenece, no crea otro registro ni cambia el que existe.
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

    // Si no devuelve filas, significa que la persona ya pertenecia al espacio.
    if (rows.length === 0) return res.status(409).json({ error: 'Ya perteneces a este espacio.' });

    // Registra en la bitacora que la persona se unio al espacio.
    await registrar({ query }, req.usuario, 'unirse', 'espacio', esp[0].id, esp[0].nombre);

    // Confirma que la persona se unio correctamente.
    res.status(201).json({ id: esp[0].id, nombre: esp[0].nombre, tipo: esp[0].tipo });
  } catch (e) {
    responderError(e, res);
  }
});

// ---------- Rutas del espacio activo (X-Espacio-Id) ----------

// Esta validacion permite que solamente la lider o la administradora gestionen los miembros y el codigo.
const gestiona = requiereRolEspacio('lider');

// GET /api/espacios/activo -> muestra la informacion del espacio seleccionado.
router.get('/activo', requiereEspacio, async (req, res) => {
  // Obtiene los datos del espacio que el middleware ya verifico.
  const e = req.espacio;

  try {
    // Consulta la informacion del espacio, sus datos relacionados y la cantidad de miembros.
    // El codigo para unirse solamente se muestra cuando la persona tiene el papel de lider.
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

    // Si el espacio es un grupo, tambien consulta los semilleros que hacen parte de el.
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

    // Devuelve la informacion del espacio, mi papel y los semilleros relacionados.
    res.json({ ...rows[0], mi_rol: e.rol, semilleros_del_grupo: semilleros });
  } catch (err) {
    responderError(err, res);
  }
});

// GET /api/espacios/activo/miembros -> consulta las personas que pertenecen al espacio.
router.get('/activo/miembros', requiereEspacio, async (req, res) => {
  try {
    // Busca los miembros activos y muestra tanto su rol general como su papel dentro del espacio.
    // Primero aparece la lider, despues los dinamizadores, integrantes y personas de apoyo.
    const { rows } = await query(
      `SELECT u.id AS usuario_id, u.nombre, u.apellido, r.nombre AS rol_global, m.rol_espacio
         FROM membresia m JOIN usuario u ON u.id = m.usuario_id JOIN rol r ON r.id = u.rol_id
        WHERE m.espacio_id = $1 AND m.activo AND u.activo
        ORDER BY CASE m.rol_espacio WHEN 'lider' THEN 1 WHEN 'dinamizador' THEN 2 WHEN 'integrante' THEN 3 ELSE 4 END,
                 u.apellido, u.nombre`,
      [req.espacio.id]
    );

    // Devuelve la lista de miembros.
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// GET /api/espacios/activo/candidatos -> muestra personas que todavia no pertenecen al espacio.
// Solo la lider o la administradora pueden consultar esta lista.
router.get('/activo/candidatos', requiereEspacio, gestiona, async (req, res) => {
  try {
    // Busca las cuentas activas y deja por fuera a quienes ya son miembros del espacio.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.activo AND NOT EXISTS (
                SELECT 1 FROM membresia m WHERE m.espacio_id = $1 AND m.usuario_id = u.id AND m.activo)
        ORDER BY u.apellido, u.nombre`,
      [req.espacio.id]
    );

    // Devuelve las personas que pueden ser agregadas.
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/miembros { usuario_id, rol_espacio } -> agrega una persona al espacio.
router.post('/activo/miembros', requiereEspacio, gestiona, async (req, res) => {
  // Obtiene el id de la persona y el papel que tendra dentro del espacio.
  const usuarioId = Number(req.body?.usuario_id);
  const papel = req.body?.rol_espacio;

  // Comprueba que los datos sean correctos y que el papel sea uno de los permitidos.
  // El papel de lider no se puede asignar desde esta ruta.
  if (!Number.isInteger(usuarioId) || !['dinamizador', 'integrante', 'apoyo'].includes(papel)) {
    return res.status(400).json({ error: 'Faltan datos: usuario_id y rol_espacio (dinamizador, integrante o apoyo).' });
  }

  try {
    // Comprueba que la persona que se quiere agregar tenga una cuenta activa.
    const { rows: u } = await query('SELECT 1 FROM usuario WHERE id = $1 AND activo', [usuarioId]);

    if (u.length === 0) return res.status(400).json({ error: 'Ese usuario no existe o esta inactivo.' });

    // Agrega a la persona o reactiva su membresia si ya habia pertenecido al espacio.
    // Si ya esta activa, no se crea otro registro.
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

    // Si no devuelve filas, significa que esa persona ya esta en el espacio.
    if (rows.length === 0) return res.status(409).json({ error: 'Esa persona ya esta en el espacio.' });

    // Registra en la bitacora que se agrego un nuevo miembro.
    await registrar({ query }, req.usuario, 'agregar', 'membresia', rows[0].id, `espacio ${req.espacio.id}`);

    res.status(201).json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/espacios/activo/miembros/:usuarioId -> cambia el papel de una persona.
// No permite modificar el papel de la lider.
router.put('/activo/miembros/:usuarioId', requiereEspacio, gestiona, async (req, res) => {
  // Obtiene el id de la persona desde la direccion y el nuevo papel desde el formulario.
  const usuarioId = Number(req.params.usuarioId);
  const papel = req.body?.rol_espacio;

  // Comprueba que el id y el nuevo papel sean validos.
  if (!Number.isInteger(usuarioId) || !['dinamizador', 'integrante', 'apoyo'].includes(papel)) {
    return res.status(400).json({ error: 'Papel no valido (dinamizador, integrante o apoyo).' });
  }

  try {
    // Actualiza el papel solamente si la persona pertenece al espacio y no es la lider.
    const { rows } = await query(
      `UPDATE membresia SET rol_espacio = $3
        WHERE espacio_id = $1 AND usuario_id = $2 AND activo AND rol_espacio <> 'lider' RETURNING id`,
      [req.espacio.id, usuarioId, papel]
    );

    // Si no encuentra una membresia que pueda modificar, informa que no se pudo realizar el cambio.
    if (rows.length === 0) return res.status(404).json({ error: 'Esa persona no esta en el espacio o es la lider.' });

    // Registra en la bitacora el cambio de papel.
    await registrar({ query }, req.usuario, 'cambiar_papel', 'membresia', rows[0].id, papel);

    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/miembros/:usuarioId/inactivar -> retira a una persona del espacio.
// No elimina el registro, solamente deja su membresia inactiva.
router.post('/activo/miembros/:usuarioId/inactivar', requiereEspacio, gestiona, async (req, res) => {
  const usuarioId = Number(req.params.usuarioId);

  try {
    // Desactiva la membresia y guarda quien realizo el cambio y en que momento.
    // La lider no se puede retirar desde esta ruta.
    const { rows } = await query(
      `UPDATE membresia SET activo = false, inactivado_por = $3, fecha_inactivacion = now()
        WHERE espacio_id = $1 AND usuario_id = $2 AND activo AND rol_espacio <> 'lider' RETURNING id`,
      [req.espacio.id, usuarioId, req.usuario.id]
    );

    // Si no encuentra una membresia que pueda desactivar, informa que no se pudo realizar la accion.
    if (rows.length === 0) return res.status(404).json({ error: 'Esa persona no esta en el espacio o es la lider.' });

    // Registra en la bitacora que se inactivo la membresia.
    await registrar({ query }, req.usuario, 'inactivar', 'membresia', rows[0].id, `espacio ${req.espacio.id}`);

    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/salir -> permite que una persona salga de un espacio.
// La lider no puede salir hasta que se asigne otra persona en su lugar.
router.post('/activo/salir', requiereEspacio, async (req, res) => {
  try {
    // Desactiva mi propia membresia usando el id que viene en el token.
    const { rows } = await query(
      `UPDATE membresia SET activo = false, inactivado_por = $2, fecha_inactivacion = now()
        WHERE espacio_id = $1 AND usuario_id = $2 AND activo AND rol_espacio <> 'lider' RETURNING id`,
      [req.espacio.id, req.usuario.id]
    );

    // Si no encuentra mi membresia o soy la lider, no permite salir del espacio.
    if (rows.length === 0) return res.status(409).json({ error: 'No puedes salir: no estas en el espacio o eres su lider.' });

    // Registra en la bitacora que la persona salio del espacio.
    await registrar({ query }, req.usuario, 'salir', 'membresia', rows[0].id, `espacio ${req.espacio.id}`);

    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/espacios/activo/codigo -> genera un nuevo codigo para entrar al espacio.
// El codigo anterior deja de funcionar.
router.post('/activo/codigo', requiereEspacio, gestiona, async (req, res) => {
  try {
    // Actualiza el codigo del espacio y devuelve el nuevo.
    const { rows } = await query('UPDATE espacio SET codigo_union = $2 WHERE id = $1 RETURNING codigo_union', [
      req.espacio.id,
      nuevoCodigo(),
    ]);

    // Registra en la bitacora que se genero un nuevo codigo.
    // No guarda el codigo en el historial por seguridad.
    await registrar({ query }, req.usuario, 'renovar_codigo', 'espacio', req.espacio.id, null);

    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta las rutas para que puedan utilizarse desde server.js.
export default router;
