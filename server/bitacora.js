
// bitacora.js - Guarda un registro de las acciones que realizan los usuarios.

// Registra una accion en la tabla bitacora.
// Recibe la conexion a la base de datos, los datos del usuario,
// la accion que realizo y el elemento sobre el que trabajo.
export async function registrar(cliente, usuario, accion, entidad, entidadId, detalle = null) {

  // Guarda la informacion de la accion en la base de datos.
  // Los valores se envian por separado para evitar problemas
  // con los datos ingresados y prevenir inyecciones SQL.
  await cliente.query(
    `INSERT INTO bitacora (usuario_id, rol_usuario, accion, entidad, entidad_id, detalle)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [usuario.id, usuario.rol, accion, entidad, entidadId, detalle]
  );
}
