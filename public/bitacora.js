// bitacora.js - quien hizo que y cuando. Solo la ve el administrador; es de solo lectura.
async function cargarBitacora() {
  const movimientos = await api('/bitacora?limite=100');
  tabla('tabla-bitacora', movimientos, [['Fecha', 'fecha'], ['Quién', 'usuario'], ['Rol', 'rol'], ['Acción', 'accion'], ['Sobre', 'entidad'], ['Detalle', 'detalle']]);
  document.querySelectorAll('#tabla-bitacora td:first-child').forEach((td) => (td.style.whiteSpace = 'nowrap'));
}
secciones.bitacora = cargarBitacora;