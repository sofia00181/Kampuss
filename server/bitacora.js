// Deja constancia de quien hizo que (tabla bitacora, solo se inserta).
export async function registrar(cliente, usuario, accion, entidad, entidadId, detalle = null) {
  await cliente.query(
    `INSERT INTO bitacora (usuario_id, rol_usuario, accion, entidad, entidad_id, detalle)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [usuario.id, usuario.rol, accion, entidad, entidadId, detalle]
  );
}