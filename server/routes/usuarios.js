import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { requiereLogin, requierePermiso } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();
router.use(requiereLogin);

// GET /api/usuarios -> lista de cuentas activas (sin la clave)
router.get('/', requierePermiso('crear_cuentas'), async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.activo ORDER BY r.nivel DESC, u.apellido, u.nombre`
    );
    res.json(rows);
  } catch (e) {
    responderError(e, res);
  }
});

// POST /api/usuarios  { nombre, apellido, email, clave, rol }
// Solo se puede crear una cuenta de un rol INFERIOR al propio.
router.post('/', requierePermiso('crear_cuentas'), async (req, res) => {
  const { nombre, apellido, email, clave, rol } = req.body ?? {};
  if (!nombre || !apellido || !email || !clave || !rol) {
    return res.status(400).json({ error: 'Faltan datos: nombre, apellido, email, clave y rol.' });
  }
  if (String(clave).length < 8) {
    return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });
  }
  try {
    const { rows: roles } = await query('SELECT id, nivel FROM rol WHERE nombre = $1', [rol]);
    if (roles.length === 0) return res.status(400).json({ error: 'Ese rol no existe.' });
    if (roles[0].nivel >= req.usuario.nivel) {
      return res.status(403).json({ error: 'Solo puedes crear cuentas de un rol inferior al tuyo.' });
    }
    const hash = await bcrypt.hash(String(clave), 10);
    const { rows } = await query(
      `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id, registrado_por)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, nombre, apellido, email`,
      [String(nombre).trim(), String(apellido).trim(), String(email).trim().toLowerCase(), hash, roles[0].id, req.usuario.id]
    );
    await registrar({ query }, req.usuario, 'crear', 'usuario', rows[0].id, `rol ${rol}`);
    res.status(201).json({ ...rows[0], rol });
  } catch (e) {
    responderError(e, res);
  }
});

export default router;