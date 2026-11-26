// routes/evidencias.js - documentos de soporte: la carta de aprobacion de un semillero
// y la certificacion de un grupo de investigacion (nota 7 del profe).
// Por ahora se guardan como ENLACE (por ejemplo a Google Drive): la tabla evidencia
// tambien tiene una columna "archivo" para cuando se decida donde guardar los archivos.
// pool permite abrir una conexion propia (para las transacciones); query hace consultas sencillas
import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin, requiereEspacio); // sesion iniciada Y dentro de un espacio

// Lee y valida el nombre y el enlace que llegan del formulario. Devuelve un texto de error o null.
function validar(nombre, enlace) {
  // El nombre debe tener al menos 3 letras
  if (nombre.length < 3) return 'El nombre del documento debe tener al menos 3 letras.';
  // El enlace debe empezar por http:// o https://
  if (!/^https?:\/\//.test(enlace)) return 'El enlace debe empezar por http:// o https://';
  // null significa "no hay problema"
  return null;
}

// GET /api/evidencias -> cartas y certificaciones DEL ESPACIO (las de productos no se mezclan aqui)
router.get('/', async (req, res) => {
  try {
    // CASE decide el tipo: si el documento es de un semillero es una carta; si no, una certificacion.
    // COALESCE toma el nombre del semillero o, si no hay, el del grupo.
    // producto_id IS NULL deja por fuera las evidencias de productos.
    const { rows } = await query(
      `SELECT e.id, e.nombre, e.enlace_externo AS enlace,
              CASE WHEN e.semillero_id IS NOT NULL THEN 'Carta del semillero' ELSE 'Certificacion del grupo' END AS tipo,
              COALESCE(s.nombre, g.nombre) AS de,
              u.nombre || ' ' || u.apellido AS subido_por,
              to_char(e.fecha_subida, 'YYYY-MM-DD') AS fecha
         FROM evidencia e
         LEFT JOIN semillero s ON s.id = e.semillero_id
         LEFT JOIN grupo_investigacion g ON g.id = e.grupo_id
         JOIN usuario u ON u.id = e.usuario_id
        WHERE e.activo AND e.producto_id IS NULL
          AND (e.grupo_id = $1 OR e.semillero_id = ANY($2::int[]))
        ORDER BY e.fecha_subida DESC, e.id DESC`,
      // $1 es el grupo del espacio y $2 la lista de semilleros que abarca
      [req.espacio.grupo_id, req.espacio.semilleros]
    );
    res.json(rows);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// POST /api/evidencias/semillero  { semillero_id, nombre, enlace }  -> carta de aprobacion
// La sube el administrador o el LIDER de ese semillero.
router.post('/semillero', async (req, res) => {
  // Lee los datos del formulario: el id como numero y los textos sin espacios sobrantes
  const semilleroId = Number(req.body?.semillero_id);
  const nombre = String(req.body?.nombre ?? '').trim();
  const enlace = String(req.body?.enlace ?? '').trim();
  // Si el semillero no es un numero entero, falta elegirlo (400 = datos incorrectos)
  if (!Number.isInteger(semilleroId)) return res.status(400).json({ error: 'Falta elegir el semillero.' });
  // Revisa el nombre y el enlace con la funcion de arriba
  const problema = validar(nombre, enlace);
  if (problema) return res.status(400).json({ error: problema });

  try {
    // El semillero debe ser de mi espacio.
    // 404 significa "no existe": no se revela si existe en otro espacio
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(404).json({ error: 'Ese semillero no existe en este espacio.' });
    }
    // La sube la administradora o la LIDER de ese semillero (su papel en el espacio del semillero).
    if (req.usuario.rol !== 'administrador') {
      // Busca si tengo membresia activa de lider en el espacio de ese semillero
      const { rows } = await query(
        `SELECT 1 FROM membresia m JOIN espacio e ON e.id = m.espacio_id
          WHERE e.semillero_id = $1 AND m.usuario_id = $2 AND m.rol_espacio = 'lider' AND m.activo`,
        [semilleroId, req.usuario.id]
      );
      // Si no aparecio ninguna fila, no soy lider: 403 significa "no tienes permiso"
      if (rows.length === 0) return res.status(403).json({ error: 'Solo el lider del semillero puede subir su carta.' });
    }
  } catch (e) {
    return responderError(e, res);
  }

  // Transaccion: se guarda el documento y su registro en bitacora, o no se guarda nada.
  // Se pide una conexion propia para que BEGIN, COMMIT y ROLLBACK ocurran en la misma conexion
  const cliente = await pool.connect();
  try {
    // BEGIN abre la transaccion
    await cliente.query('BEGIN');
    // Guarda la carta (el enlace va en enlace_externo)
    const { rows } = await cliente.query(
      `INSERT INTO evidencia (semillero_id, nombre, enlace_externo, usuario_id)
       VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
      [semilleroId, nombre, enlace, req.usuario.id]
    );
    // Deja constancia en la bitacora dentro de la misma transaccion
    await registrar(cliente, req.usuario, 'subir_carta', 'evidencia', rows[0].id, `semillero ${semilleroId}`);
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

// POST /api/evidencias/grupo  { grupo_id, nombre, enlace }  -> certificacion del grupo
// Solo la administradora o la LIDER del grupo, y estando dentro del espacio de ese grupo
// (quien valida estos documentos esta por confirmar con el profe).
router.post('/grupo', async (req, res) => {
  // Lee los datos del formulario: el id como numero y los textos sin espacios sobrantes
  const grupoId = Number(req.body?.grupo_id);
  const nombre = String(req.body?.nombre ?? '').trim();
  const enlace = String(req.body?.enlace ?? '').trim();
  // Si el grupo no es un numero entero, falta elegirlo
  if (!Number.isInteger(grupoId)) return res.status(400).json({ error: 'Falta elegir el grupo.' });
  // Revisa el nombre y el enlace con la funcion de arriba
  const problema = validar(nombre, enlace);
  if (problema) return res.status(400).json({ error: problema });
  // Debo estar dentro del espacio de ESE grupo (si no, 404 y no se revela nada)
  if (req.espacio.tipo !== 'grupo' || req.espacio.grupo_id !== grupoId) {
    return res.status(404).json({ error: 'Ese grupo no es el espacio donde estas.' });
  }
  // Solo la lider del grupo (su papel en este espacio) puede subir la certificacion
  if (req.espacio.rol !== 'lider') {
    return res.status(403).json({ error: 'Solo la lider del grupo puede subir su certificacion.' });
  }

  // Misma idea que arriba: transaccion con conexion propia
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    // Guarda la certificacion (el enlace va en enlace_externo)
    const { rows } = await cliente.query(
      `INSERT INTO evidencia (grupo_id, nombre, enlace_externo, usuario_id)
       VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
      [grupoId, nombre, enlace, req.usuario.id]
    );
    // Deja constancia en la bitacora dentro de la misma transaccion
    await registrar(cliente, req.usuario, 'subir_certificacion', 'evidencia', rows[0].id, `grupo ${grupoId}`);
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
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