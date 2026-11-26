// routes/auth.js - entrar a la plataforma: iniciar sesion, crear una cuenta y saber quien soy.
// Router crea el grupo de rutas; bcrypt revisa y cifra claves; jwt crea el token (el "carne" de sesion)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
// query habla con la base de datos; requiereLogin revisa el token; registrar deja constancia en la bitacora
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { registrar } from '../bitacora.js';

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

// Exporta el router para que server.js lo use
export default router;