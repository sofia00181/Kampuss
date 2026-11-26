// inicio.js - Inicio: cifras, grafica de productos por tipo y mis pendientes (todo del espacio activo).
let graficaTipos = null;
const COLORES_GRAFICA = ['#55711f', '#e5b239', '#7c9a3a', '#c99a1e', '#a9bf6b', '#8a6d14'];
const conMayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const hace = (d) => (d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`);

async function cargarInicio() {
  const hora = new Date().getHours();
  const momento = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  $('saludo').textContent = `${momento}, ${conMayuscula(sesion.nombre)}. Estás en ${espacio.nombre}.`;

  const r = await api('/resumen');
  const cifras = [
    [r.semilleros, espacio.tipo === 'grupo' ? 'Semilleros activos' : 'Semillero', false],
    [r.proyectos, 'Proyectos de investigación', false],
    [r.productos, 'Productos registrados', false],
    [r.alertas, 'Alertas de CvLAC', r.alertas > 0],
  ];
  $('cifras').innerHTML = cifras
    .map(([n, t, alerta]) => `<div class="cifra${alerta ? ' alerta' : ''}"><span class="cifra-numero">${n}</span><span class="cifra-texto">${esc(t)}</span></div>`)
    .join('');

  $('lista-pendientes').innerHTML = r.pendientes.length
    ? r.pendientes.map((p) => `<li><span>${esc(p.titulo)}</span><span class="dias${p.dias > 15 ? ' tarde' : ''}">${hace(p.dias)}</span></li>`).join('')
    : '<li class="vacio">No tienes productos pendientes de cargar en tu CvLAC.</li>';

  const hayDatos = r.tipos.length > 0;
  $('grafica-tipos').parentElement.hidden = !hayDatos;
  $('vacio-grafica').hidden = hayDatos;
  if (graficaTipos) graficaTipos.destroy();
  if (hayDatos) {
    Chart.defaults.font.family = 'Ubuntu, "Segoe UI", sans-serif';
    graficaTipos = new Chart($('grafica-tipos'), {
      type: 'doughnut',
      data: { labels: r.tipos.map((t) => t.nombre), datasets: [{ data: r.tipos.map((t) => t.total), backgroundColor: COLORES_GRAFICA, borderColor: '#fffcf2', borderWidth: 3 }] },
      options: {
        maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { position: window.innerWidth < 700 ? 'bottom' : 'right', labels: { color: '#33401a', boxWidth: 12, padding: 12 } } },
      },
    });
  }
}
secciones.inicio = cargarInicio;