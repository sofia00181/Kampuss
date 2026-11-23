import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';

const router = Router();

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

    const token = jwt.sign({ id: u.id, rol: u.rol, nivel: u.nivel }, process.env.JWT_SECRET, {
      expiresIn: '8h',
    });
    res.json({
      token,
      usuario: { id: u.id, nombre: u.nombre, apellido: u.apellido, email: u.email, rol: u.rol },
    });
  } catch (e) {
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