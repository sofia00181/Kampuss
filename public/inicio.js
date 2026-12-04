
// inicio.js - Muestra la información principal de la pestaña Inicio:
// las cifras del espacio, la gráfica de productos por tipo y los pendientes del CvLAC.

// Guarda la gráfica actual para poder eliminarla antes de crear una nueva.
let graficaTipos = null;

// Define los colores que se utilizan en la gráfica. Son seis porque corresponden
// a los tipos de productos que puede enviar el servidor como máximo.
const COLORES_GRAFICA = ['#55711f', '#e5b239', '#7c9a3a', '#c99a1e', '#a9bf6b', '#8a6d14'];

// Convierte la primera letra de un texto en mayúscula.
const conMayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Indica cuánto tiempo ha pasado desde que ocurrió algo.
// Si fue hoy, muestra "hoy"; si fue otro día, indica cuántos días han pasado.
const hace = (d) => (d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`);

// Carga la información que se muestra en la pestaña Inicio.
async function cargarInicio() {
  // Muestra un saludo según la hora actual y el nombre de la persona y del espacio.
  const hora = new Date().getHours();
  const momento = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  $('saludo').textContent = `${momento}, ${conMayuscula(sesion.nombre)}. Estás en ${espacio.nombre}.`;

  // Solicita al servidor el resumen del espacio, que incluye las cifras,
  // los productos pendientes y la información para la gráfica.
  const r = await api('/resumen');

  // Organiza las cifras que se van a mostrar. Cada elemento contiene
  // el número, el texto de la tarjeta y si debe resaltarse como alerta.
  const cifras = [
    [r.semilleros, espacio.tipo === 'grupo' ? 'Semilleros activos' : 'Semillero', false],
    [r.proyectos, 'Proyectos de investigación', false],
    [r.productos, 'Productos registrados', false],
    [r.alertas, 'Alertas de CvLAC', r.alertas > 0],
  ];

  // Crea una tarjeta para cada cifra del resumen.
  $('cifras').innerHTML = cifras
    .map(([n, t, alerta]) => `<div class="cifra${alerta ? ' alerta' : ''}"><span class="cifra-numero">${n}</span><span class="cifra-texto">${esc(t)}</span></div>`)
    .join('');

  // Muestra los productos que todavía están pendientes de cargar en el CvLAC.
  // El servidor envía los cinco más antiguos y los que llevan más de 15 días
  // aparecen marcados como tarde.
  $('lista-pendientes').innerHTML = r.pendientes.length
    ? r.pendientes.map((p) => `<li><span>${esc(p.titulo)}</span><span class="dias${p.dias > 15 ? ' tarde' : ''}">${hace(p.dias)}</span></li>`).join('')
    : '<li class="vacio">No tienes productos pendientes de cargar en tu CvLAC.</li>';

  // Comprueba si hay productos para mostrar la gráfica.
  // Si no hay información, oculta la gráfica y muestra el mensaje correspondiente.
  const hayDatos = r.tipos.length > 0;
  $('grafica-tipos').parentElement.hidden = !hayDatos;
  $('vacio-grafica').hidden = hayDatos;

  // Elimina la gráfica anterior para evitar que se dibuje encima de la nueva.
  if (graficaTipos) graficaTipos.destroy();
  if (hayDatos) {
    Chart.defaults.font.family = 'Ubuntu, "Segoe UI", sans-serif';

    // Crea una gráfica de dona con la cantidad de productos que hay en cada tipo.
    graficaTipos = new Chart($('grafica-tipos'), {
      type: 'doughnut',
      data: { labels: r.tipos.map((t) => t.nombre), datasets: [{ data: r.tipos.map((t) => t.total), backgroundColor: COLORES_GRAFICA, borderColor: '#fffcf2', borderWidth: 3 }] },
      options: {
        maintainAspectRatio: false, cutout: '62%',
        // Ajusta la ubicación de la leyenda según el tamaño de la pantalla:
        // abajo cuando mide menos de 700 px y a la derecha cuando es más ancha.
        plugins: { legend: { position: window.innerWidth < 700 ? 'bottom' : 'right', labels: { color: '#33401a', boxWidth: 12, padding: 12 } } },
      },
    });
  }
}

// Cuando se abre la pestaña Inicio, ejecuta esta función para cargar la información.
secciones.inicio = cargarInicio;
