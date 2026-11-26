// inicio.js - Inicio: cifras, grafica de productos por tipo y mis pendientes (todo del espacio activo).

// La grafica se guarda aqui para poder borrarla y volverla a dibujar cuando cambien los datos
let graficaTipos = null;
// Colores de la grafica: verde oliva, dorado y sus tonos
const COLORES_GRAFICA = ['#55711f', '#e5b239', '#7c9a3a', '#c99a1e', '#a9bf6b', '#8a6d14'];
// Pone la primera letra en mayuscula: "sofia" pasa a "Sofia"
const conMayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Convierte un numero de dias en texto: 0 es "hoy", 1 es "hace 1 día", 5 es "hace 5 días"
const hace = (d) => (d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`);

// Carga todo lo que se ve en la pestana Inicio.
async function cargarInicio() {
  // El saludo cambia segun la hora del dia
  const hora = new Date().getHours();
  const momento = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  $('saludo').textContent = `${momento}, ${conMayuscula(sesion.nombre)}. Estás en ${espacio.nombre}.`;

  // Pide al servidor el resumen del espacio: cifras, pendientes y productos por tipo
  const r = await api('/resumen');
  // Cada cifra es [numero, texto, esAlerta]; la de alertas se pinta distinta si es mayor que 0
  const cifras = [
    [r.semilleros, espacio.tipo === 'grupo' ? 'Semilleros activos' : 'Semillero', false],
    [r.proyectos, 'Proyectos de investigación', false],
    [r.productos, 'Productos registrados', false],
    [r.alertas, 'Alertas de CvLAC', r.alertas > 0],
  ];
  $('cifras').innerHTML = cifras
    .map(([n, t, alerta]) => `<div class="cifra${alerta ? ' alerta' : ''}"><span class="cifra-numero">${n}</span><span class="cifra-texto">${esc(t)}</span></div>`)
    .join('');

  // Lista de productos que faltan por cargar en el CvLAC; si pasan de 15 dias se marcan como "tarde"
  $('lista-pendientes').innerHTML = r.pendientes.length
    ? r.pendientes.map((p) => `<li><span>${esc(p.titulo)}</span><span class="dias${p.dias > 15 ? ' tarde' : ''}">${hace(p.dias)}</span></li>`).join('')
    : '<li class="vacio">No tienes productos pendientes de cargar en tu CvLAC.</li>';

  // Si no hay productos, se oculta la grafica y se muestra un mensaje
  const hayDatos = r.tipos.length > 0;
  $('grafica-tipos').parentElement.hidden = !hayDatos;
  $('vacio-grafica').hidden = hayDatos;
  // Borra la grafica anterior para que no se dibuje una encima de otra
  if (graficaTipos) graficaTipos.destroy();
  if (hayDatos) {
    Chart.defaults.font.family = 'Ubuntu, "Segoe UI", sans-serif';
    // Grafica de dona: una porcion por cada tipo de producto
    graficaTipos = new Chart($('grafica-tipos'), {
      type: 'doughnut',
      data: { labels: r.tipos.map((t) => t.nombre), datasets: [{ data: r.tipos.map((t) => t.total), backgroundColor: COLORES_GRAFICA, borderColor: '#fffcf2', borderWidth: 3 }] },
      options: {
        maintainAspectRatio: false, cutout: '62%',
        // En pantallas angostas la leyenda va abajo; en las anchas, a la derecha
        plugins: { legend: { position: window.innerWidth < 700 ? 'bottom' : 'right', labels: { color: '#33401a', boxWidth: 12, padding: 12 } } },
      },
    });
  }
}
// Registra la funcion para que corra al abrir la pestana "Inicio"
secciones.inicio = cargarInicio;