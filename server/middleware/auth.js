import jwt from 'jsonwebtoken';
import { query } from '../db.js';

// Revisa que la peticion traiga un token valido: Authorization: Bearer <token>
export function requiereLogin(req, res, next) {
  const cabecera = req.headers.authorization ?? '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Debes iniciar sesion.' });
  try {
    req.usuario = jwt.verify(token, process.env.JWT_SECRET); // { id, rol, nivel }
    next();
  } catch {
    res.status(401).json({ error: 'La sesion no es valida o ya vencio.' });
  }
}

// Deja pasar solo a los roles indicados: requiereRol('administrador', 'docente')
export function requiereRol(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.usuario?.rol)) {
      return res.status(403).json({ error: 'No tienes permiso para esto.' });
    }
    next();
  };
}

// Responde si un rol tiene un permiso (tabla rol_permiso). Lo usan requierePermiso y las rutas de espacios.
export async function tienePermiso(nombreRol, codigo) {
  const { rows } = await query(
    `SELECT 1 FROM rol_permiso rp
       JOIN rol r ON r.id = rp.rol_id
       JOIN permiso p ON p.id = rp.permiso_id
      WHERE r.nombre = $1 AND p.codigo = $2`,
    [nombreRol, codigo]
  );
  return rows.length > 0;
}

// Deja pasar solo a quien tenga el permiso en la tabla rol_permiso: requierePermiso('crear_semilleros')
export function requierePermiso(codigo) {
  return async (req, res, next) => {
    try {
      if (!(await tienePermiso(req.usuario.rol, codigo))) {
        return res.status(403).json({ error: 'No tienes permiso para esto.' });
      }
      next();
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Error del servidor.' });
    }
  };
}