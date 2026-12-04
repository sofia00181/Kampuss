// auth.js - revisa quien es la persona (si entro con su cuenta) y que puede hacer (su rol y sus permisos).
import jwt from 'jsonwebtoken';
import { query } from '../db.js';

// Revisa que la peticion traiga un token valido (el pase de entrada): Authorization: Bearer <token>
// Un "middleware" es una funcion que corre ANTES de la ruta: si todo esta bien llama a next() y la ruta sigue
export function requiereLogin(req, res, next) {
  // Lee la cabecera Authorization y le quita la palabra "Bearer " para quedarse solo con el token
  const cabecera = req.headers.authorization ?? '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;
  // Sin token no hay sesion: 401 quiere decir "no has iniciado sesion"
  if (!token) return res.status(401).json({ error: 'Debes iniciar sesion.' });
  try {
    // Si el token es valido, deja los datos de la persona en req.usuario para que las rutas los usen
    req.usuario = jwt.verify(token, process.env.JWT_SECRET); // { id, rol, nivel }
    next();
  } catch {
    res.status(401).json({ error: 'La sesion no es valida o ya vencio.' });
  }
}

// Deja pasar solo a los roles indicados: requiereRol('administrador', 'docente')
// ...roles recibe todos los nombres de rol que se pongan
export function requiereRol(...roles) {
  return (req, res, next) => {
    // Si el rol de la persona no esta en la lista, 403 quiere decir "no tienes permiso"
    if (!roles.includes(req.usuario?.rol)) {
      return res.status(403).json({ error: 'No tienes permiso para esto.' });
    }
    next();
  };
}

// Responde si un rol tiene un permiso (tabla rol_permiso). Lo usan requierePermiso y las rutas de espacios.
// La consulta junta las tablas rol, permiso y rol_permiso; si devuelve una fila, el rol tiene el permiso
export async function tienePermiso(nombreRol, codigo) {
  const { rows } = await query(
    `SELECT 1 FROM rol_permiso rp
       JOIN rol r ON r.id = rp.rol_id
       JOIN permiso p ON p.id = rp.permiso_id
      WHERE r.nombre = $1 AND p.codigo = $2`,
    [nombreRol, codigo]
  );
  // true si el rol tiene el permiso, false si no
  return rows.length > 0;
}

// Deja pasar solo a quien tenga el permiso en la tabla rol_permiso: requierePermiso('crear_semilleros')
// Revisa el permiso en la base de datos antes de dejar pasar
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