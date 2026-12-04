// bitacora.js - Muestra quién realizó cada acción y en qué momento.
// Esta sección solo está disponible para la administradora y sirve únicamente para consultar información.

// Solicita al servidor los últimos 100 movimientos y los muestra en una tabla.
async function cargarBitacora() {
  // Utiliza api() para pedir la información al servidor y enviar los datos de la sesión.
  const movimientos = await api('/bitacora?limite=100');

  // Organiza la información en columnas. El primer dato es el título que aparece
  // en la tabla y el segundo indica de dónde se obtiene cada valor.
  tabla('tabla-bitacora', movimientos, [['Fecha', 'fecha'], ['Quién', 'usuario'], ['Rol', 'rol'], ['Acción', 'accion'], ['Sobre', 'entidad'], ['Detalle', 'detalle']]);

  // Mantiene la fecha en una sola línea para que sea más fácil de leer.
  document.querySelectorAll('#tabla-bitacora td:first-child').forEach((td) => (td.style.whiteSpace = 'nowrap'));
}

// Cuando se abre la pestaña Bitácora, se ejecuta esta función para cargar los movimientos.
secciones.bitacora = cargarBitacora;