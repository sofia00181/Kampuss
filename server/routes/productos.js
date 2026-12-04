
// productos.js - permite registrar y consultar los productos de investigacion de los semilleros.
// Tambien permite agregar autores y marcar cuando un producto ya fue registrado en CvLAC.
// pool permite abrir una conexion para las transacciones y query hacer consultas normales.

import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Para utilizar estas rutas, el usuario debe haber iniciado sesion.
router.use(requiereLogin);

// Formato que debe tener una fecha: año-mes-dia.
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Comprueba si una persona puede trabajar con los productos de un semillero.
// La administradora siempre tiene permiso; los demas deben ser integrantes activos.
async function esDelSemillero(usuario, semilleroId) {
  // La administradora puede trabajar con cualquier semillero.
  if (usuario.rol === 'administrador') return true;

  // Si no es administradora, revisa si pertenece al semillero.
  return esMiembroDelSemillero(usuario.id, semilleroId);
}

// Comprueba si una persona tiene una membresia activa en el espacio del semillero.
async function esMiembroDelSemillero(usuarioId, semilleroId) {
  const { rows } = await query(
    `SELECT 1 FROM membresia m JOIN espacio e ON e.id = m.espacio_id
      WHERE e.semillero_id = $1 AND m.usuario_id = $2 AND m.activo`,
    [semilleroId, usuarioId]
  );

  // Si encuentra un registro, significa que la persona pertenece al semillero.
  return rows.length > 0;
}

// Comprueba si el producto pertenece a alguno de los semilleros del espacio actual.
// Devuelve sus datos si lo encuentra o null si no pertenece a ese espacio.
async function productoEnEspacio(espacio, productoId) {
  const { rows } = await query(
    'SELECT semillero_id, creado_por FROM producto_investigacion WHERE id = $1 AND activo AND semillero_id = ANY($2::int[])',
    [productoId, espacio.semilleros]
  );

  return rows[0] ?? null;
}

// GET /api/productos/tipologias -> muestra los tipos de productos de investigacion.
// Esta consulta no necesita un espacio especifico porque el catalogo es igual para todos.
router.get('/tipologias', async (req, res) => {
  try {
    // Consulta los tipos de productos que estan activos y los organiza por su numeral.
    const { rows } = await query(
      'SELECT id, numeral, nombre FROM tipologia_producto WHERE activo ORDER BY numeral'
    );

    // Devuelve la lista de tipos disponibles.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error en la consulta, lo maneja esta funcion.
    responderError(e, res);
  }
});

// Desde este punto, las demas rutas necesitan que el usuario este dentro de un espacio.
router.use(requiereEspacio);

// GET /api/productos -> muestra los productos activos del espacio, junto con sus autores.
// Tambien calcula una alerta cuando algun autor lleva mas de 15 dias sin marcar el producto en CvLAC.
router.get('/', async (req, res) => {
  try {
    // Consulta los productos, sus semilleros, tipos y proyectos relacionados.
    // string_agg reúne los nombres de los autores en un solo texto.
    // Tambien indica cuales ya marcaron el producto en CvLAC y cuales estan pendientes.
    // CURRENT_DATE permite calcular cuantos dias han pasado desde la fecha del producto.
    const { rows } = await query(
      `SELECT p.id, p.titulo, p.semillero_id, s.nombre AS semillero, t.nombre AS tipo,
              pr.nombre AS proyecto, p.enlace_producto,
              to_char(p.fecha_producto, 'YYYY-MM-DD') AS fecha_producto,
              (SELECT string_agg(
                        u.nombre || ' ' || u.apellido || CASE WHEN pa.registrado_cvlac THEN ' (en CvLAC)' ELSE ' (pendiente)' END,
                        ', ' ORDER BY u.apellido)
                 FROM producto_autor pa JOIN usuario u ON u.id = pa.usuario_id
                WHERE pa.producto_id = p.id AND pa.activo) AS autores,
              (EXISTS (SELECT 1 FROM producto_autor pa
                        WHERE pa.producto_id = p.id AND pa.activo AND NOT pa.registrado_cvlac)
               AND (CURRENT_DATE - p.fecha_producto) > 15) AS alerta,
              -- Estos datos permiten saber si yo cree el producto, soy autor o ya lo marque en CvLAC.
              (p.creado_por = $1) AS lo_cree,
              EXISTS (SELECT 1 FROM producto_autor pa
                       WHERE pa.producto_id = p.id AND pa.usuario_id = $1 AND pa.activo) AS soy_autor,
              COALESCE((SELECT pa.registrado_cvlac FROM producto_autor pa
                         WHERE pa.producto_id = p.id AND pa.usuario_id = $1 AND pa.activo), false) AS mi_cvlac
         FROM producto_investigacion p
         JOIN semillero s ON s.id = p.semillero_id
         JOIN tipologia_producto t ON t.id = p.tipologia_id
         LEFT JOIN proyecto_investigacion pr ON pr.id = p.proyecto_id
        WHERE p.activo AND p.semillero_id = ANY($2::int[])
        ORDER BY p.fecha_producto DESC, p.titulo`,
      // $1 es el id del usuario y $2 contiene los semilleros del espacio actual.
      [req.usuario.id, req.espacio.semilleros]
    );

    // Devuelve los productos encontrados.
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/productos -> registra un nuevo producto de investigacion.
// La persona que lo registra queda automaticamente como su primer autor.
router.post('/', async (req, res) => {
  // Recibe los datos enviados desde el formulario.
  const b = req.body ?? {};

  // Si el espacio es un semillero, utiliza ese semillero automaticamente.
  const semilleroId = Number(b.semillero_id ?? req.espacio.semillero_id);
  const tipologiaId = Number(b.tipologia_id);

  // El proyecto es opcional; si no se selecciona, queda sin uno relacionado.
  const proyectoId = b.proyecto_id ? Number(b.proyecto_id) : null;

  // Recibe el titulo y quita los espacios sobrantes.
  const titulo = String(b.titulo ?? '').trim();

  // Los campos opcionales que queden vacios se guardan como NULL.
  // El ISSN se convierte a mayusculas porque puede terminar en X.
  const resumen = String(b.resumen ?? '').trim() || null;
  const enlace = String(b.enlace_producto ?? '').trim() || null;
  const doi = String(b.doi ?? '').trim() || null;
  const issn = String(b.issn ?? '').trim().toUpperCase() || null;

  // Comprueba que esten los datos obligatorios: semillero, tipo, titulo y fecha.
  if (!Number.isInteger(semilleroId) || !Number.isInteger(tipologiaId) || !titulo || !FECHA.test(b.fecha_producto ?? '')) {
    return res.status(400).json({ error: 'Faltan datos: semillero, tipo, titulo y fecha del producto.' });
  }

  // Si se escribio un enlace, debe comenzar por http:// o https://.
  // El DOI y el ISSN tambien deben tener el formato correspondiente.
  if (enlace && !/^https?:\/\//.test(enlace)) return res.status(400).json({ error: 'El enlace debe empezar por http:// o https://' });
  if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) return res.status(400).json({ error: 'El DOI no es valido (ejemplo: 10.1000/abc123).' });
  if (issn && !/^\d{4}-\d{3}[\dX]$/.test(issn)) return res.status(400).json({ error: 'El ISSN no es valido (ejemplo: 1234-5678).' });

  try {
    // Comprueba que el semillero seleccionado pertenezca al espacio actual.
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(400).json({ error: 'Ese semillero no es de este espacio.' });
    }

    // Solo pueden registrar productos los integrantes del semillero o la administradora.
    if (!(await esDelSemillero(req.usuario, semilleroId))) {
      return res.status(403).json({ error: 'Solo los integrantes del semillero pueden registrar sus productos.' });
    }

    // Si se selecciono un proyecto, comprueba que este activo y relacionado con ese semillero.
    if (proyectoId !== null) {
      const { rows: asignado } = await query(
        `SELECT 1 FROM proyecto_investigacion p JOIN proyecto_semillero ps ON ps.proyecto_id = p.id
          WHERE p.id = $1 AND p.activo AND ps.activo AND ps.semillero_id = $2`,
        [proyectoId, semilleroId]
      );

      // Si no encuentra la relacion, no permite registrar el producto con ese proyecto.
      if (asignado.length === 0) {
        return res.status(400).json({ error: 'Ese proyecto no esta asignado a ese semillero.' });
      }
    }
  } catch (e) {
    return responderError(e, res);
  }

  // Abre una conexion propia para guardar el producto, su autor y el registro en bitacora.
  const cliente = await pool.connect();
  try {
    // Inicia la transaccion para guardar todos los datos juntos.
    await cliente.query('BEGIN');

    // Guarda el producto y devuelve su id y su titulo.
    const { rows } = await cliente.query(
      `INSERT INTO producto_investigacion
         (semillero_id, tipologia_id, titulo, resumen, fecha_producto, enlace_producto, doi, issn, creado_por, proyecto_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, titulo`,
      [semilleroId, tipologiaId, titulo, resumen, b.fecha_producto, enlace, doi, issn, req.usuario.id, proyectoId]
    );

    // Registra automaticamente a quien creo el producto como su primer autor.
    await cliente.query('INSERT INTO producto_autor (producto_id, usuario_id) VALUES ($1, $2)', [rows[0].id, req.usuario.id]);

    // Guarda en la bitacora que se registro un nuevo producto.
    await registrar(cliente, req.usuario, 'crear', 'producto_investigacion', rows[0].id, rows[0].titulo);

    // Confirma todos los cambios y devuelve el producto creado.
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    // Si algo falla, deshace los cambios realizados.
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    // Devuelve la conexion para que pueda utilizarse nuevamente.
    cliente.release();
  }
});

// POST /api/productos/:id/autores -> permite agregar otro autor al producto.
// Puede hacerlo la administradora o la persona que registro el producto.
router.post('/:id/autores', async (req, res) => {
  // Obtiene el id del producto desde la direccion y el id del autor desde el formulario.
  const productoId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);

  // Comprueba que los dos identificadores sean numeros enteros.
  if (!Number.isInteger(productoId) || !Number.isInteger(usuarioId)) {
    return res.status(400).json({ error: 'Falta el usuario_id.' });
  }

  try {
    // Comprueba que el producto pertenezca al espacio actual.
    const prod = await productoEnEspacio(req.espacio, productoId);
    if (!prod) return res.status(404).json({ error: 'Ese producto no existe en este espacio.' });

    // Solo la administradora o quien creo el producto puede agregar autores.
    if (req.usuario.rol !== 'administrador' && prod.creado_por !== req.usuario.id) {
      return res.status(403).json({ error: 'Solo quien creo el producto (o el administrador) puede agregar autores.' });
    }

    // La persona que se va a agregar debe pertenecer al semillero del producto.
    if (!(await esMiembroDelSemillero(usuarioId, prod.semillero_id))) {
      return res.status(400).json({ error: 'Esa persona no es integrante del semillero de este producto.' });
    }

    // Guarda la relacion entre el producto y el nuevo autor.
    const { rows } = await query(
      'INSERT INTO producto_autor (producto_id, usuario_id) VALUES ($1, $2) RETURNING id, producto_id, usuario_id',
      [productoId, usuarioId]
    );

    // Registra en la bitacora que se agrego un autor.
    await registrar({ query }, req.usuario, 'agregar', 'producto_autor', rows[0].id, `producto ${productoId}`);

    // Devuelve la informacion del autor agregado.
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/productos/:id/cvlac -> permite marcar que ya registre el producto en mi CvLAC.
// Cada autor solamente puede actualizar su propio registro.
router.put('/:id/cvlac', async (req, res) => {
  // Obtiene el id del producto y los datos enviados desde el formulario.
  const productoId = Number(req.params.id);
  const { fecha_cvlac } = req.body ?? {};
  const nombre = String(req.body?.nombre_evidencia ?? '').trim();
  const enlace = String(req.body?.enlace_evidencia ?? '').trim();

  // Comprueba que el producto, la fecha, el nombre de la evidencia y el enlace sean validos.
  if (!Number.isInteger(productoId) || !FECHA.test(fecha_cvlac ?? '') || nombre.length < 3 || !/^https?:\/\//.test(enlace)) {
    return res.status(400).json({ error: 'Faltan datos: fecha, nombre de la evidencia y su enlace (http:// o https://).' });
  }

  // Comprueba que el producto pertenezca al espacio actual.
  if (!(await productoEnEspacio(req.espacio, productoId))) {
    return res.status(404).json({ error: 'Ese producto no existe en este espacio.' });
  }

  // Se inicia una transaccion para actualizar CvLAC, guardar la evidencia y registrar la accion.
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');

    // Actualiza solamente el registro del autor que inicio sesion.
    // No permite marcar el producto en nombre de otra persona.
    // RETURNING devuelve el id si se encontro y actualizo el registro.
    const { rows } = await cliente.query(
      `UPDATE producto_autor SET registrado_cvlac = true, fecha_cvlac = $1
        WHERE producto_id = $2 AND usuario_id = $3 AND activo AND NOT registrado_cvlac
        RETURNING id`,
      [fecha_cvlac, productoId, req.usuario.id]
    );

    // Si no se actualizo ningun registro, la persona no es autora o ya habia realizado esta accion.
    if (rows.length === 0) {
      await cliente.query('ROLLBACK');
      return res.status(409).json({ error: 'No eres autor de este producto, o ya lo habias marcado.' });
    }

    // Guarda el nombre y el enlace que sirven como evidencia del registro en CvLAC.
    await cliente.query(
      'INSERT INTO evidencia (producto_id, nombre, enlace_externo, usuario_id) VALUES ($1, $2, $3, $4)',
      [productoId, nombre, enlace, req.usuario.id]
    );

    // Registra en la bitacora que el autor marco el producto como registrado en CvLAC.
    await registrar(cliente, req.usuario, 'marcar_cvlac', 'producto_autor', rows[0].id, `producto ${productoId}`);

    // Confirma los cambios y responde que todo salio bien.
    await cliente.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    // Si algo falla, deshace todos los cambios de la transaccion.
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    // Devuelve la conexion al grupo de conexiones.
    cliente.release();
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
