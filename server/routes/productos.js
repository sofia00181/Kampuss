// routes/productos.js - productos de investigacion de los semilleros (articulos, software, etc.),
// sus autores y la marca "ya lo cargue en mi CvLAC" (con fecha y evidencia).
// pool permite abrir una conexion propia (para las transacciones); query hace consultas sencillas
import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin); // todo lo de este archivo exige sesion

const FECHA = /^\d{4}-\d{2}-\d{2}$/; // AAAA-MM-DD

// Puede trabajar con los productos de un semillero: el administrador o quien sea miembro activo
// del ESPACIO de ese semillero (tabla membresia).
async function esDelSemillero(usuario, semilleroId) {
  // El administrador siempre puede
  if (usuario.rol === 'administrador') return true;
  // Si no, debe ser miembro activo de ese semillero
  return esMiembroDelSemillero(usuario.id, semilleroId);
}
// Dice si una persona tiene membresia activa en el espacio de un semillero
async function esMiembroDelSemillero(usuarioId, semilleroId) {
  const { rows } = await query(
    `SELECT 1 FROM membresia m JOIN espacio e ON e.id = m.espacio_id
      WHERE e.semillero_id = $1 AND m.usuario_id = $2 AND m.activo`,
    [semilleroId, usuarioId]
  );
  // true si se encontro al menos una fila
  return rows.length > 0;
}

// ¿El producto es de un semillero de mi espacio? Si no, es como si no existiera (404).
// Devuelve el semillero y quien lo creo, o null si no es de mi espacio
async function productoEnEspacio(espacio, productoId) {
  const { rows } = await query(
    'SELECT semillero_id, creado_por FROM producto_investigacion WHERE id = $1 AND activo AND semillero_id = ANY($2::int[])',
    [productoId, espacio.semilleros]
  );
  return rows[0] ?? null;
}

// GET /api/productos/tipologias -> el catalogo de tipos de producto (MinCiencias)
// Esta ruta va ANTES de requiereEspacio: el catalogo es el mismo para todos los espacios
router.get('/tipologias', async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT id, numeral, nombre FROM tipologia_producto WHERE activo ORDER BY numeral'
    );
    res.json(rows);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// Desde aqui, todo se hace DENTRO de un espacio (cabecera X-Espacio-Id).
router.use(requiereEspacio);

// GET /api/productos -> productos activos, con sus autores y la ALERTA de CvLAC.
// La alerta NO se guarda en ninguna tabla: se calcula en cada consulta.
// Regla: hay alerta si algun autor activo no ha cargado el producto a su CvLAC
// y ya pasaron mas de 15 dias desde la fecha del producto.
router.get('/', async (req, res) => {
  try {
    // string_agg junta los autores en un solo texto, marcando quien ya cargo su CvLAC y quien esta pendiente.
    // CURRENT_DATE - fecha da los dias transcurridos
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
              -- Para la pantalla: ¿lo cree yo? ¿soy autor? ¿ya lo marque en mi CvLAC?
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
      // $1 es mi id (del token) y $2 la lista de semilleros del espacio
      [req.usuario.id, req.espacio.semilleros]
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/productos  { semillero_id, tipologia_id, titulo, resumen, fecha_producto, enlace_producto, doi, issn, proyecto_id (opcional) }
// Quien lo crea queda como primer autor.
router.post('/', async (req, res) => {
  // b son los datos del formulario
  const b = req.body ?? {};
  // En un semillero no hace falta elegirlo: es el del espacio.
  const semilleroId = Number(b.semillero_id ?? req.espacio.semillero_id);
  const tipologiaId = Number(b.tipologia_id);
  // El proyecto es opcional: si no se elige, el producto queda sin proyecto
  const proyectoId = b.proyecto_id ? Number(b.proyecto_id) : null;
  const titulo = String(b.titulo ?? '').trim();
  // Los campos opcionales vacios se guardan como NULL.
  // El ISSN se pasa a mayusculas porque su ultimo caracter puede ser la letra X
  const resumen = String(b.resumen ?? '').trim() || null;
  const enlace = String(b.enlace_producto ?? '').trim() || null;
  const doi = String(b.doi ?? '').trim() || null;
  const issn = String(b.issn ?? '').trim().toUpperCase() || null;

  // Datos obligatorios: semillero, tipo, titulo y fecha (400 = datos incompletos)
  if (!Number.isInteger(semilleroId) || !Number.isInteger(tipologiaId) || !titulo || !FECHA.test(b.fecha_producto ?? '')) {
    return res.status(400).json({ error: 'Faltan datos: semillero, tipo, titulo y fecha del producto.' });
  }
  // Los opcionales, si se escribieron, deben tener la forma correcta: enlace con http(s), DOI tipo 10.xxxx/..., ISSN tipo 1234-5678
  if (enlace && !/^https?:\/\//.test(enlace)) return res.status(400).json({ error: 'El enlace debe empezar por http:// o https://' });
  if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) return res.status(400).json({ error: 'El DOI no es valido (ejemplo: 10.1000/abc123).' });
  if (issn && !/^\d{4}-\d{3}[\dX]$/.test(issn)) return res.status(400).json({ error: 'El ISSN no es valido (ejemplo: 1234-5678).' });

  try {
    // El semillero debe ser de mi espacio
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(400).json({ error: 'Ese semillero no es de este espacio.' });
    }
    // 403 significa "no tienes permiso": solo integrantes del semillero (o el administrador)
    if (!(await esDelSemillero(req.usuario, semilleroId))) {
      return res.status(403).json({ error: 'Solo los integrantes del semillero pueden registrar sus productos.' });
    }
    // Si eligio un proyecto, debe estar activo y asignado a ese mismo semillero
    if (proyectoId !== null) {
      const { rows: asignado } = await query(
        `SELECT 1 FROM proyecto_investigacion p JOIN proyecto_semillero ps ON ps.proyecto_id = p.id
          WHERE p.id = $1 AND p.activo AND ps.activo AND ps.semillero_id = $2`,
        [proyectoId, semilleroId]
      );
      if (asignado.length === 0) {
        return res.status(400).json({ error: 'Ese proyecto no esta asignado a ese semillero.' });
      }
    }
  } catch (e) {
    return responderError(e, res);
  }

  // Se pide una conexion propia para que BEGIN, COMMIT y ROLLBACK ocurran en la misma conexion
  const cliente = await pool.connect();
  try {
    // El producto y su primer autor se guardan juntos: o los dos o ninguno.
    await cliente.query('BEGIN');
    // Guarda el producto y devuelve su id y su titulo
    const { rows } = await cliente.query(
      `INSERT INTO producto_investigacion
         (semillero_id, tipologia_id, titulo, resumen, fecha_producto, enlace_producto, doi, issn, creado_por, proyecto_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id, titulo`,
      [semilleroId, tipologiaId, titulo, resumen, b.fecha_producto, enlace, doi, issn, req.usuario.id, proyectoId]
    );
    // Anota a quien lo crea como primer autor
    await cliente.query('INSERT INTO producto_autor (producto_id, usuario_id) VALUES ($1, $2)', [rows[0].id, req.usuario.id]);
    // Deja constancia en la bitacora dentro de la misma transaccion
    await registrar(cliente, req.usuario, 'crear', 'producto_investigacion', rows[0].id, rows[0].titulo);
    // COMMIT confirma todo; 201 significa "creado"
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    // Si algo fallo, ROLLBACK deshace todo lo que se alcanzo a guardar
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    // Pase lo que pase, la conexion se devuelve al grupo de conexiones
    cliente.release();
  }
});

// POST /api/productos/:id/autores  { usuario_id }  -> agrega un autor.
// Lo puede hacer el administrador o quien creo el producto.
router.post('/:id/autores', async (req, res) => {
  // Toma el producto de la direccion (/:id) y la persona del formulario, los dos como numeros
  const productoId = Number(req.params.id);
  const usuarioId = Number(req.body?.usuario_id);
  if (!Number.isInteger(productoId) || !Number.isInteger(usuarioId)) {
    return res.status(400).json({ error: 'Falta el usuario_id.' });
  }
  try {
    // 404 significa "no existe": el producto debe ser de mi espacio
    const prod = await productoEnEspacio(req.espacio, productoId);
    if (!prod) return res.status(404).json({ error: 'Ese producto no existe en este espacio.' });
    // Solo el administrador o quien creo el producto
    if (req.usuario.rol !== 'administrador' && prod.creado_por !== req.usuario.id) {
      return res.status(403).json({ error: 'Solo quien creo el producto (o el administrador) puede agregar autores.' });
    }
    // El autor debe ser de ese semillero.
    if (!(await esMiembroDelSemillero(usuarioId, prod.semillero_id))) {
      return res.status(400).json({ error: 'Esa persona no es integrante del semillero de este producto.' });
    }
    // Guarda el autor
    const { rows } = await query(
      'INSERT INTO producto_autor (producto_id, usuario_id) VALUES ($1, $2) RETURNING id, producto_id, usuario_id',
      [productoId, usuarioId]
    );
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'agregar', 'producto_autor', rows[0].id, `producto ${productoId}`);
    res.status(201).json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/productos/:id/cvlac  { fecha_cvlac, nombre_evidencia, enlace_evidencia }
// Cada autor marca SU propio registro: "ya cargue este producto en mi CvLAC".
// La base exige la fecha (ck_autor_cvlac); aqui exigimos ademas la evidencia (nota 14 del profe).
router.put('/:id/cvlac', async (req, res) => {
  // Toma el producto de la direccion y los datos del formulario
  const productoId = Number(req.params.id);
  const { fecha_cvlac } = req.body ?? {};
  const nombre = String(req.body?.nombre_evidencia ?? '').trim();
  const enlace = String(req.body?.enlace_evidencia ?? '').trim();
  // Exige producto, fecha AAAA-MM-DD, nombre de al menos 3 letras y un enlace http(s)
  if (!Number.isInteger(productoId) || !FECHA.test(fecha_cvlac ?? '') || nombre.length < 3 || !/^https?:\/\//.test(enlace)) {
    return res.status(400).json({ error: 'Faltan datos: fecha, nombre de la evidencia y su enlace (http:// o https://).' });
  }
  // El producto debe ser de mi espacio
  if (!(await productoEnEspacio(req.espacio, productoId))) {
    return res.status(404).json({ error: 'Ese producto no existe en este espacio.' });
  }
  // Transaccion: se marca el CvLAC, se guarda la evidencia y se registra en bitacora, o nada
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    // El WHERE usa el id del TOKEN: nadie puede marcar el CvLAC de otra persona.
    // RETURNING id devuelve la fila cambiada (si no cambio ninguna, rows queda vacio)
    const { rows } = await cliente.query(
      `UPDATE producto_autor SET registrado_cvlac = true, fecha_cvlac = $1
        WHERE producto_id = $2 AND usuario_id = $3 AND activo AND NOT registrado_cvlac
        RETURNING id`,
      [fecha_cvlac, productoId, req.usuario.id]
    );
    // Si no cambio nada: no soy autor, o ya lo habia marcado (409 = conflicto)
    if (rows.length === 0) {
      await cliente.query('ROLLBACK');
      return res.status(409).json({ error: 'No eres autor de este producto, o ya lo habias marcado.' });
    }
    // Guarda la evidencia (nombre y enlace) de que el producto esta en el CvLAC
    await cliente.query(
      'INSERT INTO evidencia (producto_id, nombre, enlace_externo, usuario_id) VALUES ($1, $2, $3, $4)',
      [productoId, nombre, enlace, req.usuario.id]
    );
    // Deja constancia en la bitacora dentro de la misma transaccion
    await registrar(cliente, req.usuario, 'marcar_cvlac', 'producto_autor', rows[0].id, `producto ${productoId}`);
    await cliente.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    // Si algo fallo, se deshace todo
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    // La conexion siempre se devuelve
    cliente.release();
  }
});

// Exporta el router para que server.js lo use
export default router;