// inicio.js - la pestana Inicio: las cifras, la grafica de productos por tipo y mis pendientes del CvLAC (todo del espacio donde estoy).

// Aqui se guarda la grafica para poder borrarla y dibujarla de nuevo cada vez que se abre Inicio
let graficaTipos = null;
// Colores de la grafica (verdes y dorados); son 6, los mismos tipos que el servidor manda como maximo
const COLORES_GRAFICA = ['#55711f', '#e5b239', '#7c9a3a', '#c99a1e', '#a9bf6b', '#8a6d14'];
// Pone la primera letra en mayuscula (por ejemplo, "hola" pasa a "Hola")
const conMayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Dice hace cuantos dias fue algo: 0 es "hoy", 1 es "hace 1 día", 5 es "hace 5 días"
const hace = (d) => (d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`);

// Arma todo lo que se ve en la pestana Inicio.
async function cargarInicio() {
  // El saludo cambia segun la hora: antes de las 12 es de dias, hasta las 7 de la noche de tardes y despues de noches
  const hora = new Date().getHours();
  const momento = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  $('saludo').textContent = `${momento}, ${conMayuscula(sesion.nombre)}. Estás en ${espacio.nombre}.`;

  // Le pide al servidor el resumen del espacio: las cifras, los pendientes y los productos por tipo
  const r = await api('/resumen');
  // Cada cifra es [numero, texto, esAlerta]; la de alertas se pinta distinta cuando es mayor que 0
  const cifras = [
    [r.semilleros, espacio.tipo === 'grupo' ? 'Semilleros activos' : 'Semillero', false],
    [r.proyectos, 'Proyectos de investigación', false],
    [r.productos, 'Productos registrados', false],
    [r.alertas, 'Alertas de CvLAC', r.alertas > 0],
  ];
  // Dibuja una tarjeta por cada cifra
  $('cifras').innerHTML = cifras
    .map(([n, t, alerta]) => `<div class="cifra${alerta ? ' alerta' : ''}"><span class="cifra-numero">${n}</span><span class="cifra-texto">${esc(t)}</span></div>`)
    .join('');

  // Mis productos que aun no he marcado como cargados en mi CvLAC (el servidor manda los 5 mas antiguos); si pasan de 15 dias se marcan como "tarde"
  $('lista-pendientes').innerHTML = r.pendientes.length
    ? r.pendientes.map((p) => `<li><span>${esc(p.titulo)}</span><span class="dias${p.dias > 15 ? ' tarde' : ''}">${hace(p.dias)}</span></li>`).join('')
    : '<li class="vacio">No tienes productos pendientes de cargar en tu CvLAC.</li>';

  // Si no hay productos, se esconde la grafica y sale un mensaje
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
        // En pantallas angostas (menos de 700 px) la leyenda va abajo; en las anchas, a la derecha
        plugins: { legend: { position: window.innerWidth < 700 ? 'bottom' : 'right', labels: { color: '#33401a', boxWidth: 12, padding: 12 } } },
      },
    });
  }
}
// Asi, cuando se abre la pestana Inicio, se carga todo esto
secciones.inicio = cargarInicio;