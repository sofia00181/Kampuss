// errores.js - Traduce los errores de PostgreSQL a mensajes que se entienden.

// Recibe el error que lanzo la base de datos (e) y la respuesta (res) para contestarle a la pagina.
export function responderError(e, res) {
  // 23505: se intento guardar algo que ya existe (por ejemplo, un correo repetido). 409 significa "conflicto"
  if (e.code === '23505') return res.status(409).json({ error: 'Ya existe un registro igual (dato repetido).' });
  // 23514: un dato no cumple una regla de la tabla (por ejemplo, una fecha o un valor fuera de rango)
  if (e.code === '23514') return res.status(400).json({ error: `Dato no valido (regla ${e.constraint}).` });
  // 23503: se menciono algo que no existe (un grupo, una linea o un usuario inexistente)
  if (e.code === '23503') return res.status(400).json({ error: 'Una referencia no existe (el grupo, la linea o el usuario).' });
  // 23502: falto un dato que es obligatorio
  if (e.code === '23502') return res.status(400).json({ error: 'Falta un dato obligatorio.' });
  // Cualquier otro error es inesperado: se anota en la consola del servidor y a la persona se le da un mensaje general
  console.error(e);
  res.status(500).json({ error: 'Error del servidor.' });
}