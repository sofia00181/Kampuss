// bitacora.js - quien hizo que y cuando. Solo la ve el administrador; es de solo lectura.

// Pide al servidor los ultimos 100 movimientos y los dibuja en una tabla.
async function cargarBitacora() {
  // api() manda la peticion con la sesion de quien esta conectado
  const movimientos = await api('/bitacora?limite=100');
  // Cada par [titulo, campo] es una columna: el titulo se muestra y el campo es el dato que viene del servidor
  tabla('tabla-bitacora', movimientos, [['Fecha', 'fecha'], ['Quién', 'usuario'], ['Rol', 'rol'], ['Acción', 'accion'], ['Sobre', 'entidad'], ['Detalle', 'detalle']]);
  // La primera columna (la fecha) no se parte en dos lineas
  document.querySelectorAll('#tabla-bitacora td:first-child').forEach((td) => (td.style.whiteSpace = 'nowrap'));
}
// Registra esta funcion para que se ejecute al abrir la pestana Bitacora
secciones.bitacora = cargarBitacora;