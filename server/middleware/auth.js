import jwt from 'jsonwebtoken';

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