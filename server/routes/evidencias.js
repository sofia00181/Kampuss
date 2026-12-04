
// evidencias.js - permite guardar los enlaces de las cartas de los semilleros
// y las certificaciones de los grupos de investigacion.
// Por ahora se guarda el enlace del documento, no el archivo directamente.
// pool permite abrir una conexion para las transacciones y query hacer consultas normales.

import { Router } from 'express';
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { requiereEspacio } from '../middleware/espacio.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Para usar estas rutas, la persona debe haber iniciado sesion y estar dentro de un espacio.
router.use(requiereLogin, requiereEspacio);

// Revisa que el nombre y el enlace del documento esten bien escritos.
function validar(nombre, enlace) {
  // El nombre del documento debe tener al menos 3 caracteres.
  if (nombre.length < 3) return 'El nombre del documento debe tener al menos 3 letras.';

  // El enlace debe comenzar con http:// o https://.
  if (!/^https?:\/\//.test(enlace)) return 'El enlace debe empezar por http:// o https://';

  // Si todo esta bien, devuelve null.
  return null;
}

// GET /api/evidencias -> muestra las cartas y certificaciones del espacio actual.
router.get('/', async (req, res) => {
  try {
    // Consulta los documentos que pertenecen al grupo o a sus semilleros.
    // CASE permite identificar si cada documento es una carta o una certificacion.
    // COALESCE muestra el nombre del semillero o, si no tiene, el del grupo.
    // Los documentos relacionados con productos no se incluyen en esta consulta.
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
      // $1 contiene el grupo y $2 los semilleros que pertenecen al espacio.
      [req.espacio.grupo_id, req.espacio.semilleros]
    );

    // Devuelve la lista de documentos encontrados.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error, lo convierte en una respuesta para el usuario.
    responderError(e, res);
  }
});

// POST /api/evidencias/semillero -> guarda la carta de aprobacion de un semillero.
// Puede hacerlo la administradora o la lider de ese semillero.
router.post('/semillero', async (req, res) => {
  // Recibe los datos del formulario y quita los espacios que sobren.
  const semilleroId = Number(req.body?.semillero_id);
  const nombre = String(req.body?.nombre ?? '').trim();
  const enlace = String(req.body?.enlace ?? '').trim();

  // Comprueba que se haya seleccionado un semillero con un id valido.
  if (!Number.isInteger(semilleroId)) return res.status(400).json({ error: 'Falta elegir el semillero.' });

  // Revisa que el nombre y el enlace cumplan las condiciones.
  const problema = validar(nombre, enlace);
  if (problema) return res.status(400).json({ error: problema });

  try {
    // Comprueba que el semillero pertenezca al espacio donde estoy.
    // Asi no se puede subir una carta a un semillero de otro espacio.
    if (!req.espacio.semilleros.includes(semilleroId)) {
      return res.status(404).json({ error: 'Ese semillero no existe en este espacio.' });
    }

    // Si no es administradora, debe ser lider del semillero.
    if (req.usuario.rol !== 'administrador') {
      // Busca si tengo una membresia activa como lider de ese semillero.
      const { rows } = await query(
        `SELECT 1 FROM membresia m JOIN espacio e ON e.id = m.espacio_id
          WHERE e.semillero_id = $1 AND m.usuario_id = $2 AND m.rol_espacio = 'lider' AND m.activo`,
        [semilleroId, req.usuario.id]
      );

      // Si no aparece en la consulta, no tiene permiso para subir la carta.
      if (rows.length === 0) return res.status(403).json({ error: 'Solo el lider del semillero puede subir su carta.' });
    }
  } catch (e) {
    return responderError(e, res);
  }

  // Se inicia una transaccion para guardar el documento y su registro en la bitacora.
  // Si algo falla, se deshacen los cambios.
  const cliente = await pool.connect();
  try {
    // BEGIN inicia la transaccion.
    await cliente.query('BEGIN');

    // Guarda la carta con el enlace y el usuario que la subio.
    const { rows } = await cliente.query(
      `INSERT INTO evidencia (semillero_id, nombre, enlace_externo, usuario_id)
       VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
      [semilleroId, nombre, enlace, req.usuario.id]
    );

    // Registra en la bitacora que se subio una carta.
    await registrar(cliente, req.usuario, 'subir_carta', 'evidencia', rows[0].id, `semillero ${semilleroId}`);

    // Confirma los cambios y devuelve el documento creado.
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    // Si ocurre un error, deshace los cambios de la transaccion.
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    // Devuelve la conexion para que pueda utilizarse nuevamente.
    cliente.release();
  }
});

// POST /api/evidencias/grupo -> guarda la certificacion de un grupo de investigacion.
// La ruta permite que la administradora o la lider del grupo realicen esta accion.
// La validacion de quien puede revisar estos documentos esta pendiente de confirmar con el profesor.
router.post('/grupo', async (req, res) => {
  // Recibe los datos del formulario y quita los espacios sobrantes.
  const grupoId = Number(req.body?.grupo_id);
  const nombre = String(req.body?.nombre ?? '').trim();
  const enlace = String(req.body?.enlace ?? '').trim();

  // Comprueba que se haya seleccionado un grupo con un id valido.
  if (!Number.isInteger(grupoId)) return res.status(400).json({ error: 'Falta elegir el grupo.' });

  // Revisa que el nombre y el enlace esten correctos.
  const problema = validar(nombre, enlace);
  if (problema) return res.status(400).json({ error: problema });

  // Comprueba que el grupo sea el mismo espacio en el que estoy.
  if (req.espacio.tipo !== 'grupo' || req.espacio.grupo_id !== grupoId) {
    return res.status(404).json({ error: 'Ese grupo no es el espacio donde estas.' });
  }

  // Para subir la certificacion, debo tener el papel de lider en ese espacio.
  if (req.espacio.rol !== 'lider') {
    return res.status(403).json({ error: 'Solo la lider del grupo puede subir su certificacion.' });
  }

  // Se abre una transaccion para guardar el documento y dejar el registro correspondiente.
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');

    // Guarda la certificacion del grupo con su enlace.
    const { rows } = await cliente.query(
      `INSERT INTO evidencia (grupo_id, nombre, enlace_externo, usuario_id)
       VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
      [grupoId, nombre, enlace, req.usuario.id]
    );

    // Deja constancia en la bitacora de que se subio una certificacion.
    await registrar(cliente, req.usuario, 'subir_certificacion', 'evidencia', rows[0].id, `grupo ${grupoId}`);

    // Confirma los cambios y devuelve el documento creado.
    await cliente.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (e) {
    // Si algo falla, cancela los cambios realizados.
    await cliente.query('ROLLBACK');
    responderError(e, res);
  } finally {
    // Devuelve la conexion al grupo de conexiones.
    cliente.release();
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
