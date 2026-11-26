// bitacora.js - Deja constancia de quien hizo que (tabla bitacora, solo se inserta).

// Agrega una linea a la bitacora.
//   cliente: la conexion a la base de datos que se esta usando
//   usuario: quien hizo la accion (su id y su rol)
//   accion: que hizo (por ejemplo, 'crear')
//   entidad y entidadId: sobre que cosa lo hizo (por ejemplo, 'proyecto' numero 7)
//   detalle: un texto opcional con mas informacion
export async function registrar(cliente, usuario, accion, entidad, entidadId, detalle = null) {
  // Los $1, $2... son espacios que se llenan con la lista de abajo; asi se evita la inyeccion SQL
  await cliente.query(
    `INSERT INTO bitacora (usuario_id, rol_usuario, accion, entidad, entidad_id, detalle)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [usuario.id, usuario.rol, accion, entidad, entidadId, detalle]
  );
}