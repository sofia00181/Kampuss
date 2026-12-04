
// perfil.js - permite consultar y actualizar mis datos como investigador.
// Tambien muestra los semilleros, proyectos y grupos a los que estoy vinculado.

import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Todas las rutas necesitan que el usuario haya iniciado sesion.
// Cada persona solo puede consultar y modificar su propio perfil.
// Para identificarla se utiliza el id que viene del token.
router.use(requiereLogin);

// Comprueba que el ORCID tenga un numero de control correcto.
// Esto ayuda a detectar errores cuando una persona escribe su identificador.
function orcidValido(orcid) {
  // Quita los guiones para trabajar solamente con los caracteres.
  const digitos = orcid.replaceAll('-', '');
  let total = 0;

  // Recorre los primeros 15 digitos para calcular el resultado.
  for (const c of digitos.slice(0, 15)) total = (total + Number(c)) * 2;

  // Calcula cual debe ser el ultimo digito del ORCID.
  const resultado = (12 - (total % 11)) % 11;

  // Cuando el resultado es 10, se representa con la letra X.
  const control = resultado === 10 ? 'X' : String(resultado);

  // Compara el ultimo caracter escrito con el que se calculo.
  return digitos[15] === control;
}

// GET /api/perfil/yo -> consulta los datos de mi perfil.
router.get('/yo', async (req, res) => {
  try {
    // Busca mis datos personales y la informacion de mi perfil de investigador.
    // LEFT JOIN permite mostrar el perfil aunque todavia no tenga un registro de CvLAC.
    // La fecha se convierte a un formato que la pagina pueda mostrar facilmente.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol, u.orcid, u.enlace_cvlac,
              to_char(p.fecha_ultima_actualizacion, 'YYYY-MM-DD') AS cvlac_actualizado
         FROM usuario u
         JOIN rol r ON r.id = u.rol_id
         LEFT JOIN perfil_cvlac p ON p.usuario_id = u.id
        WHERE u.id = $1`,
      // Utiliza el id del usuario que inicio sesion.
      [req.usuario.id]
    );

    // Devuelve la informacion encontrada.
    res.json(rows[0]);
  } catch (e) {
    // Si ocurre un error, lo maneja esta funcion.
    responderError(e, res);
  }
});

// PUT /api/perfil -> actualiza mi ORCID y el enlace de CvLAC.
router.put('/', async (req, res) => {
  // Recibe los datos y quita los espacios sobrantes.
  // Si alguno queda vacio, se guarda como NULL.
  // El ORCID se convierte a mayusculas porque puede terminar en X.
  const orcid = String(req.body?.orcid ?? '').trim().toUpperCase() || null;
  const enlace = String(req.body?.enlace_cvlac ?? '').trim() || null;

  // Si se escribio un ORCID, comprueba su formato y que el ultimo digito sea correcto.
  if (orcid && (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid) || !orcidValido(orcid))) {
    return res.status(400).json({ error: 'El ORCID no es valido. Formato: 0000-0002-1825-0097 (revisa el ultimo digito).' });
  }

  // Si se escribio un enlace de CvLAC, debe comenzar por http:// o https://.
  if (enlace && !/^https?:\/\//.test(enlace)) {
    return res.status(400).json({ error: 'El enlace al CvLAC debe empezar por http:// o https://' });
  }

  try {
    // Actualiza los datos del usuario que inicio sesion.
    await query('UPDATE usuario SET orcid = $1, enlace_cvlac = $2 WHERE id = $3', [orcid, enlace, req.usuario.id]);

    // Registra en la bitacora que se actualizaron los datos del perfil.
    await registrar({ query }, req.usuario, 'actualizar', 'usuario', req.usuario.id, 'perfil de investigador');

    // Informa que la actualizacion se realizo correctamente.
    res.json({ ok: true });
  } catch (e) {
    // Si el ORCID ya esta registrado por otra persona, la base de datos evita repetirlo.
    responderError(e, res);
  }
});

// PUT /api/perfil/cvlac -> actualiza la fecha de revision de mi CvLAC.
router.put('/cvlac', async (req, res) => {
  // Recibe la fecha enviada desde el formulario.
  const fecha = req.body?.fecha_ultima_actualizacion;

  // Comprueba que la fecha tenga el formato AAAA-MM-DD.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '')) {
    return res.status(400).json({ error: 'Falta la fecha (AAAA-MM-DD).' });
  }

  try {
    // Si todavia no existe un registro de CvLAC, lo crea.
    // Si ya existe, actualiza la fecha que tenia guardada.
    await query(
      `INSERT INTO perfil_cvlac (usuario_id, fecha_ultima_actualizacion) VALUES ($1, $2)
       ON CONFLICT (usuario_id)
       DO UPDATE SET fecha_ultima_actualizacion = EXCLUDED.fecha_ultima_actualizacion, fecha_modificacion = now()`,
      [req.usuario.id, fecha]
    );

    // Guarda en la bitacora la actualizacion y la fecha registrada.
    await registrar({ query }, req.usuario, 'actualizar', 'perfil_cvlac', req.usuario.id, fecha);

    // Informa que la fecha se guardo correctamente.
    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// GET /api/perfil/mis-cosas -> muestra mis semilleros, proyectos y grupos.
router.get('/mis-cosas', async (req, res) => {
  // Obtiene el id del usuario que inicio sesion.
  const yo = req.usuario.id;

  try {
    // Busca los semilleros en los que participo y el papel que tengo en cada uno.
    const semilleros = await query(
      `SELECT s.id, s.nombre, m.rol_espacio AS mi_rol, g.nombre AS grupo
         FROM membresia m
         JOIN espacio e ON e.id = m.espacio_id AND e.semillero_id IS NOT NULL
         JOIN semillero s ON s.id = e.semillero_id AND s.activo
         LEFT JOIN grupo_investigacion g ON g.id = s.grupo_id
        WHERE m.usuario_id = $1 AND m.activo ORDER BY s.nombre`,
      [yo]
    );

    // Consulta los proyectos en los que participo como responsable o coinvestigador.
    const proyectos = await query(
      `SELECT p.id, p.nombre, pi.rol AS mi_rol, p.fase
         FROM proyecto_integrante pi
         JOIN proyecto_investigacion p ON p.id = pi.proyecto_id AND p.activo
        WHERE pi.usuario_id = $1 AND pi.activo ORDER BY p.nombre`,
      [yo]
    );

    // Busca los grupos a los que pertenezco por medio de una membresia
    // o porque estoy registrado en el GrupLAC.
    // UNION une las dos consultas y evita que aparezca el mismo grupo dos veces.
    const grupos = await query(
      `SELECT g.id, g.nombre, l.nombre AS linea
         FROM grupo_investigacion g
         JOIN linea_investigacion l ON l.id = g.linea_id
        WHERE g.id IN (
                SELECT e.grupo_id FROM membresia m
                  JOIN espacio e ON e.id = m.espacio_id AND e.grupo_id IS NOT NULL
                 WHERE m.usuario_id = $1 AND m.activo
                UNION
                SELECT grupo_id FROM vinculacion_gruplac WHERE usuario_id = $1 AND activo
              )
        ORDER BY g.nombre`,
      [yo]
    );

    // Devuelve las tres listas juntas para mostrarlas en el perfil.
    res.json({ semilleros: semilleros.rows, proyectos: proyectos.rows, grupos: grupos.rows });
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
