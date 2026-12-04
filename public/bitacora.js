// bitacora.js - muestra quien hizo que y cuando. Solo la ve la administradora y no se puede cambiar nada desde aqui.

// Le pide al servidor los ultimos 100 movimientos y los muestra en una tabla.
async function cargarBitacora() {
  // api() le habla al servidor y le manda quien soy
  const movimientos = await api('/bitacora?limite=100');
  // Cada par [titulo, campo] es una columna: el titulo es lo que se ve arriba y el campo es el dato que trae el servidor
  tabla('tabla-bitacora', movimientos, [['Fecha', 'fecha'], ['Quién', 'usuario'], ['Rol', 'rol'], ['Acción', 'accion'], ['Sobre', 'entidad'], ['Detalle', 'detalle']]);
  // Para que la fecha no se parta en dos renglones
  document.querySelectorAll('#tabla-bitacora td:first-child').forEach((td) => (td.style.whiteSpace = 'nowrap'));
}
// Asi, cuando se abre la pestana Bitacora, se carga esta tabla
secciones.bitacora = cargarBitacora;