// routes/perfil.js - "Mi perfil": mis datos de investigador (ORCID y CvLAC)
// y todo lo que me une a la plataforma (mis semilleros, mis proyectos y mi grupo).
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
  const digitos = orcid.replaceAll('-', '');
  let total = 0;
  for (const c of digitos.slice(0, 15)) total = (total + Number(c)) * 2;
  const resultado = (12 - (total % 11)) % 11;
  const control = resultado === 10 ? 'X' : String(resultado);
  return digitos[15] === control;
}

// GET /api/perfil/yo -> mis datos de investigador
router.get('/yo', async (req, res) => {
  try {
    // LEFT JOIN: si la persona aun no tiene control de CvLAC, igual se devuelve su perfil.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol, u.orcid, u.enlace_cvlac,
              to_char(p.fecha_ultima_actualizacion, 'YYYY-MM-DD') AS cvlac_actualizado
         FROM usuario u
         JOIN rol r ON r.id = u.rol_id
         LEFT JOIN perfil_cvlac p ON p.usuario_id = u.id
        WHERE u.id = $1`,
      [req.usuario.id]
    );
    res.json(rows[0]);
  } catch (e) {
    responderError(e, res);
  }
});

// PUT /api/perfil  { orcid, enlace_cvlac }  (los dos son opcionales: vacio = borrar)
router.put('/', async (req, res) => {
  // Un texto vacio se guarda como NULL (la base distingue "no hay dato" de "dato vacio").
  const orcid = String(req.body?.orcid ?? '').trim().toUpperCase() || null;
  const enlace = String(req.body?.enlace_cvlac ?? '').trim() || null;

  if (orcid && (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid) || !orcidValido(orcid))) {
    return res.status(400).json({ error: 'El ORCID no es valido. Formato: 0000-0002-1825-0097 (revisa el ultimo digito).' });
  }
  if (enlace && !/^https?:\/\//.test(enlace)) {
    return res.status(400).json({ error: 'El enlace al CvLAC debe empezar por http:// o https://' });
  }
  try {
    await query('UPDATE usuario SET orcid = $1, enlace_cvlac = $2 WHERE id = $3', [orcid, enlace, req.usuario.id]);
    await registrar({ query }, req.usuario, 'actualizar', 'usuario', req.usuario.id, 'perfil de investigador');
    res.json({ ok: true });
  } catch (e) {
    // Si el ORCID ya lo tiene otra persona, la regla UNIQUE de la base responde 23505 (-> 409).
    responderError(e, res);
  }
});

// PUT /api/perfil/cvlac  { fecha_ultima_actualizacion }  -> control de mi CvLAC
router.put('/cvlac', async (req, res) => {
  const fecha = req.body?.fecha_ultima_actualizacion;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '')) {
    return res.status(400).json({ error: 'Falta la fecha (AAAA-MM-DD).' });
  }
  try {
    // "Upsert": si no tengo control de CvLAC lo crea; si ya tengo, solo actualiza la fecha.
    await query(
      `INSERT INTO perfil_cvlac (usuario_id, fecha_ultima_actualizacion) VALUES ($1, $2)
       ON CONFLICT (usuario_id)
       DO UPDATE SET fecha_ultima_actualizacion = EXCLUDED.fecha_ultima_actualizacion, fecha_modificacion = now()`,
      [req.usuario.id, fecha]
    );
    await registrar({ query }, req.usuario, 'actualizar', 'perfil_cvlac', req.usuario.id, fecha);
    res.json({ ok: true });
  } catch (e) {
    responderError(e, res);
  }
});

// GET /api/perfil/mis-cosas -> mis semilleros, mis proyectos y mi(s) grupo(s)
router.get('/mis-cosas', async (req, res) => {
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
    res.json({ semilleros: semilleros.rows, proyectos: proyectos.rows, grupos: grupos.rows });
  } catch (e) {
    responderError(e, res);
  }
});

export default router;