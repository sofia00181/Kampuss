// routes/auth.js - entrar a la plataforma: iniciar sesion, crear una cuenta y saber quien soy.
// Router crea el grupo de rutas; bcrypt revisa y cifra claves; jwt crea el token (el "carne" de sesion)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
// crypto es una herramienta que ya trae Node: genera el token al azar y lo convierte en huella (hash)
import crypto from 'node:crypto';
// pool abre una conexion propia (para las transacciones); query hace consultas sencillas
// requiereLogin revisa el token; registrar deja constancia en la bitacora
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { registrar } from '../bitacora.js';
// enviarCorreo manda el correo (o lo escribe en la consola si el correo aun no esta configurado)
import { enviarCorreo } from '../correo.js';

const router = Router();

// Crea el token (el "carne" de sesion) de una persona. Dura 8 horas.
function emitirToken(u) {
  // Dentro del token solo se guarda quien es (id), su rol y su nivel; se firma con la clave secreta del .env
  return jwt.sign({ id: u.id, rol: u.rol, nivel: u.nivel }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

// POST /api/auth/login  { "email": "...", "clave": "..." }
router.post('/login', async (req, res) => {
  // Saca el correo y la clave del cuerpo de la peticion (?? {} evita error si llega vacio)
  const { email, clave } = req.body ?? {};
  // Si falta alguno, 400 significa "datos incompletos"
  if (!email || !clave) {
    return res.status(400).json({ error: 'Falta el correo o la clave.' });
  }
  try {
    // Busca la cuenta activa con ese correo (en minusculas y sin espacios) junto con su rol y su nivel
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, u.password_hash, r.nombre AS rol, r.nivel
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.email = $1 AND u.activo`,
      [String(email).trim().toLowerCase()]
    );
    // Si no hubo ninguna fila, u queda vacio
    const u = rows[0];
    // Mismo mensaje si el correo no existe o la clave esta mal: no se da pistas.
    // bcrypt.compare cifra la clave escrita y la compara con la guardada (la clave real nunca se guarda)
    const ok = u && (await bcrypt.compare(String(clave), u.password_hash));
    // 401 significa "no autorizado"
    if (!ok) return res.status(401).json({ error: 'Correo o clave incorrectos.' });

    // Todo bien: crea el token y lo devuelve junto con los datos basicos de la persona (nunca la clave)
    const token = emitirToken(u);
    res.json({
      token,
      usuario: { id: u.id, nombre: u.nombre, apellido: u.apellido, email: u.email, rol: u.rol },
    });
  } catch (e) {
    // Error inesperado: se anota en la consola del servidor y se responde 500 (error del servidor)
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});


// POST /api/auth/registro  { nombre, apellido, email, clave }
// Cualquier persona puede crear su cuenta. Entra con el rol "estudiante" (el mas basico).
// Despues crea un grupo o semillero, o se une a uno con un codigo.
router.post('/registro', async (req, res) => {
  // Saca del cuerpo de la peticion los datos de la cuenta nueva
  const { nombre, apellido, email, clave } = req.body ?? {};
  // Limpia el correo: sin espacios y en minusculas
  const correo = String(email ?? '').trim().toLowerCase();
  // Exige nombre, apellido y un correo con forma valida (algo@algo.algo)
  if (!String(nombre ?? '').trim() || !String(apellido ?? '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    return res.status(400).json({ error: 'Escribe tu nombre, apellido y un correo valido.' });
  }
  // La clave debe tener minimo 8 caracteres
  if (String(clave ?? '').length < 8) {
    return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });
  }
  try {
    // Cifra la clave antes de guardarla (el 10 es que tan fuerte es el cifrado)
    const hash = await bcrypt.hash(String(clave), 10);
    // Guarda la cuenta nueva; el rol "estudiante" se busca por su nombre en la tabla rol
    const { rows } = await query(
      `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id)
       SELECT $1, $2, $3, $4, id FROM rol WHERE nombre = 'estudiante'
       RETURNING id, nombre, apellido, email`,
      [String(nombre).trim(), String(apellido).trim(), correo, hash]
    );
    // Arma los datos de la persona recien creada, con su rol y su nivel (1 = el mas basico)
    const u = rows[0];
    const usuario = { ...u, rol: 'estudiante', nivel: 1 };
    // Deja constancia en la bitacora de que alguien se registro
    await registrar({ query }, usuario, 'registrarse', 'usuario', u.id, 'rol estudiante');
    // 201 significa "creado"; la persona queda con la sesion iniciada (recibe su token)
    res.status(201).json({ token: emitirToken(usuario), usuario });
  } catch (e) {
    // 23505 es el codigo de la base para "valor repetido": ese correo ya tiene cuenta (409 = conflicto)
    if (e.code === '23505') return res.status(409).json({ error: 'Ese correo ya tiene una cuenta.' });
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// GET /api/auth/yo  -> quien soy segun el token
// requiereLogin revisa el token ANTES de entrar a esta ruta
router.get('/yo', requiereLogin, async (req, res) => {
  try {
    // Lee mis datos usando el id que viene en el token (nunca un id que mande el navegador)
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo`,
      [req.usuario.id]
    );
    // Si la cuenta ya no existe o esta inactiva, 401 para que la pagina pida iniciar sesion de nuevo
    if (!rows[0]) return res.status(401).json({ error: 'Usuario no encontrado.' });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// ---------- Recuperar la clave ----------
// El token que viaja en el enlace NO se guarda: en la base solo queda su huella (hash SHA-256, 64 letras y numeros).
// Asi, si alguien viera la base de datos, no podria usar los enlaces.
const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');

// POST /api/auth/olvide  { email }  -> manda un enlace de un solo uso, que dura 1 hora
router.post('/olvide', async (req, res) => {
  // Se limpia el correo: sin espacios y en minusculas
  const correo = String(req.body?.email ?? '').trim().toLowerCase();
  if (!correo) return res.status(400).json({ error: 'Escribe tu correo.' });
  // La respuesta es SIEMPRE la misma, exista o no la cuenta, para no dar pistas de quien tiene cuenta
  const respuesta = { mensaje: 'Si ese correo tiene una cuenta, te enviamos un enlace para cambiar la clave. Dura 1 hora.' };
  try {
    // Busca la cuenta activa con ese correo
    const { rows } = await query('SELECT id, nombre FROM usuario WHERE email = $1 AND activo', [correo]);
    // Si no existe, no se hace nada y se responde igual
    if (rows.length === 0) return res.json(respuesta);
    const u = rows[0];
    // El token es un texto al azar de 64 caracteres: imposible de adivinar
    const token = crypto.randomBytes(32).toString('hex');
    // Los enlaces anteriores de esta persona quedan invalidos (se marcan como usados)
    await query('UPDATE token_recuperacion SET usado = true WHERE usuario_id = $1 AND NOT usado', [u.id]);
    // Guarda la huella del token nuevo, valido por 1 hora
    await query(
      `INSERT INTO token_recuperacion (usuario_id, token_hash, expira_en)
       VALUES ($1, $2, now() + interval '1 hour')`,
      [u.id, huella(token)]
    );
    // Si APP_URL esta en el .env se usa; si no, se usa la direccion desde la que la persona entro
    const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const enlace = `${base}/?restablecer=${token}`;
    await enviarCorreo({
      para: correo,
      asunto: 'Kampuss: cambia tu clave',
      texto: `Hola ${u.nombre},\n\nPara cambiar tu clave de Kampuss abre este enlace (dura 1 hora y sirve una sola vez):\n${enlace}\n\nSi no fuiste tu, ignora este mensaje: tu clave sigue igual.`,
    });
    res.json(respuesta);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// POST /api/auth/restablecer  { token, clave }  -> cambia la clave si el enlace sirve
router.post('/restablecer', async (req, res) => {
  const token = String(req.body?.token ?? '');
  const clave = String(req.body?.clave ?? '');
  // La clave nueva debe tener minimo 8 caracteres
  if (clave.length < 8) return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });
  // Se pide una conexion propia para que BEGIN, COMMIT y ROLLBACK ocurran en la misma conexion
  const cliente = await pool.connect();
  try {
    // BEGIN abre la transaccion: o se hace todo o no se hace nada
    await cliente.query('BEGIN');
    // El enlace sirve si su huella existe, no se ha usado y no ha vencido.
    // FOR UPDATE bloquea esa fila para que dos personas no usen el mismo enlace a la vez
    const { rows } = await cliente.query(
      `SELECT id, usuario_id FROM token_recuperacion
        WHERE token_hash = $1 AND NOT usado AND expira_en > now() FOR UPDATE`,
      [huella(token)]
    );
    if (rows.length === 0) {
      await cliente.query('ROLLBACK');
      return res.status(400).json({ error: 'El enlace no es valido o ya vencio. Pide uno nuevo.' });
    }
    // Cifra la clave nueva y la guarda
    const hash = await bcrypt.hash(clave, 10);
    await cliente.query('UPDATE usuario SET password_hash = $1 WHERE id = $2', [hash, rows[0].usuario_id]);
    // El enlace queda gastado: no se puede usar otra vez
    await cliente.query('UPDATE token_recuperacion SET usado = true WHERE id = $1', [rows[0].id]);
    // La bitacora guarda tambien el rol de quien hizo la accion, asi que se busca su nombre
    const { rows: roles } = await cliente.query(
      'SELECT r.nombre FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1', [rows[0].usuario_id]
    );
    // Deja constancia en la bitacora (la accion la hizo esa misma persona)
    await registrar(cliente, { id: rows[0].usuario_id, rol: roles[0].nombre }, 'restablecer_clave', 'usuario', rows[0].usuario_id, null);
    // COMMIT confirma todo
    await cliente.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    // Si algo fallo, ROLLBACK deshace todo
    await cliente.query('ROLLBACK');
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  } finally {
    // Pase lo que pase, la conexion se devuelve
    cliente.release();
  }
});

// Exporta el router para que server.js lo use
export default router;