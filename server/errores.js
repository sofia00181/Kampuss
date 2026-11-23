// Traduce los errores de PostgreSQL a mensajes que se entienden.
export function responderError(e, res) {
  if (e.code === '23505') return res.status(409).json({ error: 'Ya existe un registro igual (dato repetido).' });
  if (e.code === '23514') return res.status(400).json({ error: `Dato no valido (regla ${e.constraint}).` });
  if (e.code === '23503') return res.status(400).json({ error: 'Una referencia no existe (el grupo, la linea o el usuario).' });
  if (e.code === '23502') return res.status(400).json({ error: 'Falta un dato obligatorio.' });
  console.error(e);
  res.status(500).json({ error: 'Error del servidor.' });
}