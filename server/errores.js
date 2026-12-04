
// errores.js - Convierte los errores de PostgreSQL en respuestas entendibles.

// Recibe el error que se produjo y la respuesta que se enviara al frontend.
export function responderError(e, res) {

  // Error 23505: indica que se intento guardar un dato que ya existe,
  // por ejemplo, registrar un correo que ya esta en la base de datos.
  if (e.code === '23505') {
    return res.status(409).json({
      error: 'Ya existe un registro igual (dato repetido).'
    });
  }

  // Error 23514: indica que un dato no cumple una regla definida en la tabla.
  if (e.code === '23514') {
    return res.status(400).json({
      error: `Dato no valido (regla ${e.constraint}).`
    });
  }

  // Error 23503: indica que se esta haciendo referencia a un registro
  // que no existe, como un grupo, una linea o un usuario.
  if (e.code === '23503') {
    return res.status(400).json({
      error: 'Una referencia no existe (el grupo, la linea o el usuario).'
    });
  }

  // Error 23502: indica que falta un dato que es obligatorio.
  if (e.code === '23502') {
    return res.status(400).json({
      error: 'Falta un dato obligatorio.'
    });
  }

  // Si ocurre otro error que no esta contemplado,
  // lo muestra en la consola y envia una respuesta general.
  console.error(e);
  res.status(500).json({
    error: 'Error del servidor.'
  });
}
