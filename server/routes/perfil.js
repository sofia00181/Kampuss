// routes/perfil.js - "Mi perfil": mis datos de investigador (ORCID y CvLAC)
// y todo lo que me une a la plataforma (mis semilleros, mis proyectos y mi grupo).
// Router crea el grupo de rutas; query habla con la base; los demas son control de sesion, de errores y bitacora
import { Router } from 'express';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Todas las rutas de este archivo exigen haber iniciado sesion.
// Aqui NO hace falta pedir un rol: cada persona solo toca SU propio perfil
// (siempre se usa req.usuario.id, que viene del token, nunca un id que mande el navegador).
router.use(requiereLogin);

// El ultimo caracter de un ORCID es un digito de control (norma ISO 7064, MOD 11-2).
// La base solo revisa que el formato sea 0000-0000-0000-0000; aqui revisamos ademas
// que el digito de control sea el correcto, para detectar errores al escribirlo.
function orcidValido(orcid) {
  // Quita los guiones: quedan 16 caracteres
  const digitos = orcid.replaceAll('-', '');
  let total = 0;
  // Recorre los primeros 15 digitos: suma cada uno al total y duplica el resultado
  for (const c of digitos.slice(0, 15)) total = (total + Number(c)) * 2;
  // Con el total se calcula cual deberia ser el digito de control
  const resultado = (12 - (total % 11)) % 11;
  // Si el resultado es 10, el digito de control se escribe con la letra X
  const control = resultado === 10 ? 'X' : String(resultado);
  // Es valido solo si el ultimo caracter escrito coincide con el calculado
  return digitos[15] === control;
}

// GET /api/perfil/yo -> mis datos de investigador
router.get('/yo', async (req, res) => {
  try {
    // LEFT JOIN: si la persona aun no tiene control de CvLAC, igual se devuelve su perfil.
    // to_char convierte la fecha a texto AAAA-MM-DD para que la pagina la muestre bien
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol, u.orcid, u.enlace_cvlac,
              to_char(p.fecha_ultima_actualizacion, 'YYYY-MM-DD') AS cvlac_actualizado
         FROM usuario u
         JOIN rol r ON r.id = u.rol_id
         LEFT JOIN perfil_cvlac p ON p.usuario_id = u.id
        WHERE u.id = $1`,
      // $1 es mi id, tomado del token
      [req.usuario.id]
    );
    res.json(rows[0]);
  } catch (e) {
    // Cualquier error de la base se traduce a un mensaje claro
    responderError(e, res);
  }
});

// PUT /api/perfil  { orcid, enlace_cvlac }  (los dos son opcionales: vacio = borrar)
router.put('/', async (req, res) => {
  // Un texto vacio se guarda como NULL (la base distingue "no hay dato" de "dato vacio").
  // El ORCID se pasa a mayusculas porque su ultimo caracter puede ser la letra X
  const orcid = String(req.body?.orcid ?? '').trim().toUpperCase() || null;
  const enlace = String(req.body?.enlace_cvlac ?? '').trim() || null;

  // Si escribio un ORCID: debe tener el formato 0000-0000-0000-000X y el digito de control correcto
  if (orcid && (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid) || !orcidValido(orcid))) {
    return res.status(400).json({ error: 'El ORCID no es valido. Formato: 0000-0002-1825-0097 (revisa el ultimo digito).' });
  }
  // Si escribio un enlace al CvLAC: debe empezar por http:// o https://
  if (enlace && !/^https?:\/\//.test(enlace)) {
    return res.status(400).json({ error: 'El enlace al CvLAC debe empezar por http:// o https://' });
  }
  try {
    // Guarda los dos datos en MI cuenta (el id sale del token)
    await query('UPDATE usuario SET orcid = $1, enlace_cvlac = $2 WHERE id = $3', [orcid, enlace, req.usuario.id]);
    // Deja constancia en la bitacora
    await registrar({ query }, req.usuario, 'actualizar', 'usuario', req.usuario.id, 'perfil de investigador');
    res.json({ ok: true });
  } catch (e) {
    // Si el ORCID ya lo tiene otra persona, la regla UNIQUE de la base responde 23505 (-> 409).
    responderError(e, res);
  }
});

// PUT /api/perfil/cvlac  { fecha_ultima_actualizacion }  -> control de mi CvLAC
router.put('/cvlac', async (req, res) => {
  // La fecha llega como texto AAAA-MM-DD
  const fecha = req.body?.fecha_ultima_actualizacion;
  // Si no tiene esa forma, 400 significa "datos incorrectos"
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '')) {
    return res.status(400).json({ error: 'Falta la fecha (AAAA-MM-DD).' });
  }
  try {
    // "Upsert": si no tengo control de CvLAC lo crea; si ya tengo, solo actualiza la fecha.
    // EXCLUDED es el valor nuevo que se intento insertar
    await query(
      `INSERT INTO perfil_cvlac (usuario_id, fecha_ultima_actualizacion) VALUES ($1, $2)
       ON CONFLICT (usuario_id)
       DO UPDATE SET fecha_ultima_actualizacion = EXCLUDED.fecha_ultima_actualizacion, fecha_modificacion = now()`,
      [req.usuario.id, fecha]
    );
    // Deja constancia en la bitacora con la fecha guardada
    await registrar({ query }, req.usuario, 'actualizar', 'perfil_cvlac', req.usuario.id, fecha);
    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// GET /api/perfil/mis-cosas -> mis semilleros, mis proyectos y mi(s) grupo(s)
router.get('/mis-cosas', async (req, res) => {
  // Mi id, tomado del token
  const yo = req.usuario.id;
  try {
    // Semilleros donde participo activamente, con mi papel en cada uno (tabla membresia).
    const semilleros = await query(
      `SELECT s.id, s.nombre, m.rol_espacio AS mi_rol, g.nombre AS grupo
         FROM membresia m
         JOIN espacio e ON e.id = m.espacio_id AND e.semillero_id IS NOT NULL
         JOIN semillero s ON s.id = e.semillero_id AND s.activo
         LEFT JOIN grupo_investigacion g ON g.id = s.grupo_id
        WHERE m.usuario_id = $1 AND m.activo ORDER BY s.nombre`,
      [yo]
    );
    // Proyectos donde estoy (como responsable o coinvestigador).
    const proyectos = await query(
      `SELECT p.id, p.nombre, pi.rol AS mi_rol, p.fase
         FROM proyecto_integrante pi
         JOIN proyecto_investigacion p ON p.id = pi.proyecto_id AND p.activo
        WHERE pi.usuario_id = $1 AND pi.activo ORDER BY p.nombre`,
      [yo]
    );
    // Mis grupos: aquellos de los que soy miembro, o a los que estoy vinculado en el GrupLAC (sin repetir).
    // UNION junta las dos listas y quita los repetidos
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
    // Devuelve las tres listas juntas en una sola respuesta
    res.json({ semilleros: semilleros.rows, proyectos: proyectos.rows, grupos: grupos.rows });
  } catch (e) {
    responderError(e, res);
  }
});

// Exporta el router para que server.js lo use
export default router;