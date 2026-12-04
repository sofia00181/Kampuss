// auth.js - revisa quien inicio sesion y que permisos tiene dentro del sistema.

import jwt from 'jsonwebtoken';
import { query } from '../db.js';

// Comprueba que la solicitud tenga un token valido para permitir el acceso.
// El token se envia en la cabecera Authorization con la palabra Bearer.
export function requiereLogin(req, res, next) {
  // Obtiene el token de la cabecera y quita la palabra "Bearer ".
  const cabecera = req.headers.authorization ?? '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;

  // Si no hay token, significa que la persona no ha iniciado sesion.
  if (!token) return res.status(401).json({ error: 'Debes iniciar sesion.' });

  try {
    // Verifica el token y guarda los datos de la persona para usarlos en las rutas.
    req.usuario = jwt.verify(token, process.env.JWT_SECRET); // { id, rol, nivel }
    next();
  } catch {
    // Si el token no es valido o ya vencio, no permite continuar.
    res.status(401).json({ error: 'La sesion no es valida o ya vencio.' });
  }
}

// Permite el acceso solo a los roles que se indiquen.
// Por ejemplo: requiereRol('administrador', 'docente').
export function requiereRol(...roles) {
  return (req, res, next) => {
    // Comprueba si el rol de la persona esta dentro de los roles permitidos.
    if (!roles.includes(req.usuario?.rol)) {
      return res.status(403).json({ error: 'No tienes permiso para esto.' });
    }
    next();
  };
}

// Consulta si un rol tiene un permiso especifico en la base de datos.
// Para esto relaciona las tablas rol, permiso y rol_permiso.
export async function tienePermiso(nombreRol, codigo) {
  const { rows } = await query(
    `SELECT 1 FROM rol_permiso rp
       JOIN rol r ON r.id = rp.rol_id
       JOIN permiso p ON p.id = rp.permiso_id
      WHERE r.nombre = $1 AND p.codigo = $2`,
    [nombreRol, codigo]
  );

  // Devuelve true si encuentra el permiso y false si no lo encuentra.
  return rows.length > 0;
}

// Comprueba que la persona tenga el permiso necesario antes de continuar.
// Por ejemplo: requierePermiso('crear_semilleros').
export function requierePermiso(codigo) {
  return async (req, res, next) => {
    try {
      // Consulta en la base de datos si el rol tiene el permiso solicitado.
      if (!(await tienePermiso(req.usuario.rol, codigo))) {
        return res.status(403).json({ error: 'No tienes permiso para esto.' });
      }
      next();
    } catch (e) {
      // Si ocurre un error durante la consulta, lo muestra en la consola.
      console.error(e);
      res.status(500).json({ error: 'Error del servidor.' });
    }
  };
}