import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Crea el token (el "carne" de sesion) de una persona. Dura 8 horas.
function emitirToken(u) {
  return jwt.sign({ id: u.id, rol: u.rol, nivel: u.nivel }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

// POST /api/auth/login  { "email": "...", "clave": "..." }
router.post('/login', async (req, res) => {
  const { email, clave } = req.body ?? {};
  if (!email || !clave) {
    return res.status(400).json({ error: 'Falta el correo o la clave.' });
  }
  try {
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, u.password_hash, r.nombre AS rol, r.nivel
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.email = $1 AND u.activo`,
      [String(email).trim().toLowerCase()]
    );
    const u = rows[0];
    // Mismo mensaje si el correo no existe o la clave esta mal: no se da pistas.
    const ok = u && (await bcrypt.compare(String(clave), u.password_hash));
    if (!ok) return res.status(401).json({ error: 'Correo o clave incorrectos.' });

    const token = emitirToken(u);
    res.json({
      token,
      usuario: { id: u.id, nombre: u.nombre, apellido: u.apellido, email: u.email, rol: u.rol },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});


// POST /api/auth/registro  { nombre, apellido, email, clave }
// Cualquier persona puede crear su cuenta. Entra con el rol "estudiante" (el mas basico).
// Despues crea un grupo o semillero, o se une a uno con un codigo.
router.post('/registro', async (req, res) => {
  const { nombre, apellido, email, clave } = req.body ?? {};
  const correo = String(email ?? '').trim().toLowerCase();
  if (!String(nombre ?? '').trim() || !String(apellido ?? '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    return res.status(400).json({ error: 'Escribe tu nombre, apellido y un correo valido.' });
  }
  if (String(clave ?? '').length < 8) {
    return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });
  }
  try {
    const hash = await bcrypt.hash(String(clave), 10);
    const { rows } = await query(
      `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id)
       SELECT $1, $2, $3, $4, id FROM rol WHERE nombre = 'estudiante'
       RETURNING id, nombre, apellido, email`,
      [String(nombre).trim(), String(apellido).trim(), correo, hash]
    );
    const u = rows[0];
    const usuario = { ...u, rol: 'estudiante', nivel: 1 };
    await registrar({ query }, usuario, 'registrarse', 'usuario', u.id, 'rol estudiante');
    res.status(201).json({ token: emitirToken(usuario), usuario });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ese correo ya tiene una cuenta.' });
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// GET /api/auth/yo  -> quien soy segun el token
router.get('/yo', requiereLogin, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo`,
      [req.usuario.id]
    );
    if (!rows[0]) return res.status(401).json({ error: 'Usuario no encontrado.' });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

export default router;