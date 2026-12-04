
// proyectos.js - muestra y permite gestionar los proyectos del espacio donde estoy.

// Estos son los nombres de las fases que se muestran en pantalla. En la base de datos se mantienen los mismos valores.
const NOMBRES_FASE = { formulacion: 'Formulación', en_ejecucion: 'En ejecución', resultados: 'Resultados', cerrado: 'Cerrado' };
const LISTA_FASES = Object.entries(NOMBRES_FASE).map(([valor, texto]) => ({ valor, texto }));
let proyectosVistos = [];

// Consulta los proyectos y semilleros, y llena la tabla y las listas de los formularios.
async function cargarProyectos() {
  // Solo la lider y el dinamizador tienen permiso para crear proyectos.
  const puedeCrear = ['lider', 'dinamizador'].includes(espacio.mi_rol);
  $('bloque-crear-proyecto').hidden = !puedeCrear;

  const [proyectos, semilleros] = await Promise.all([api('/proyectos'), api('/semilleros')]);

  proyectosVistos = proyectos;

  // Convierte el nombre de cada fase para que se muestre de forma legible en la tabla.
  proyectos.forEach((p) => { p.fase_txt = NOMBRES_FASE[p.fase] ?? p.fase; });

  // Organiza los datos de los proyectos en las columnas de la tabla.
  tabla('tabla-proyectos', proyectos, [
    ['Proyecto', 'nombre'], ['Grupo', 'grupo'], ['Responsable', 'responsable'],
    ['Semilleros', 'semilleros'], ['Coinvestigadores', 'coinvestigadores'], ['Productos', 'productos'], ['Enlace', 'enlace_proyecto'], ['Fase', 'fase_txt'],
  ]);

  // Si no tengo permiso para crear proyectos, no es necesario cargar los formularios.
  if (!puedeCrear) return;

  const miembros = await api('/espacios/activo/miembros');

  // Para ser responsable de un proyecto, la persona debe ser docente o administradora.
  const docentes = miembros.filter((m) => m.rol_global === 'docente' || m.rol_global === 'administrador');
  opciones('p-responsable', docentes, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`, 'Elige un docente');

  // La opcion de elegir un semillero solo aparece cuando estoy trabajando dentro de un grupo.
  $('fila-p-semillero').hidden = espacio.tipo !== 'grupo';
  opciones('p-semillero', semilleros, 'id', 'nombre', 'Sin semillero');

  // Llena las listas de proyectos y semilleros para los diferentes formularios.
  opciones('a-proyecto', proyectos, 'id', 'nombre');
  opciones('a-semillero', semilleros, 'id', 'nombre');
  opciones('c-proyecto', proyectos, 'id', 'nombre');
  opciones('f-proyecto', proyectos, 'id', 'nombre');
  opciones('l-proyecto', proyectos, 'id', 'nombre');

  // Muestra el enlace y la fase que tiene actualmente cada proyecto.
  mostrarEnlaceActual();
  opciones('f-fase', LISTA_FASES, 'valor', 'texto');
  mostrarFaseActual();

  // Llena la lista de personas que se pueden agregar como coinvestigadores.
  opciones('c-usuario', miembros, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`);
}

// Cuando selecciono un proyecto, muestra la fase en la que se encuentra actualmente.
function mostrarFaseActual() {
  const p = proyectosVistos.find((x) => String(x.id) === $('f-proyecto').value);
  if (p) $('f-fase').value = p.fase;
}

// Actualiza la fase que aparece cuando cambio el proyecto seleccionado.
$('f-proyecto').addEventListener('change', mostrarFaseActual);

// Muestra el enlace que tiene actualmente el proyecto seleccionado.
// Si no tiene ninguno, deja el campo vacio.
function mostrarEnlaceActual() {
  const p = proyectosVistos.find((x) => String(x.id) === $('l-proyecto').value);
  $('l-enlace').value = p?.enlace_proyecto ?? '';
}

// Actualiza el enlace cuando selecciono otro proyecto.
$('l-proyecto').addEventListener('change', mostrarEnlaceActual);

// Carga la informacion de los proyectos cuando entro a esa seccion.
secciones.proyectos = cargarProyectos;

// Guarda un nuevo proyecto en el espacio donde estoy.
conectarFormulario('form-proyecto', 'aviso-proyecto', async () => {
  const datos = {
    nombre: $('p-nombre').value, descripcion: $('p-descripcion').value,
    fecha_inicio: $('p-fecha').value, responsable_id: Number($('p-responsable').value),
    enlace_proyecto: $('p-enlace').value,
  };

  // Si estoy en un grupo y selecciono un semillero, tambien lo relaciona con el proyecto.
  if (espacio.tipo === 'grupo' && $('p-semillero').value) datos.semillero_id = Number($('p-semillero').value);

  const p = await enviarJSON('/proyectos', datos);

  // Actualiza la tabla para mostrar el proyecto que se acaba de crear.
  await cargarProyectos();

  return `Proyecto creado: ${p.nombre}.`;
});

// Relaciona un proyecto que ya existe con el semillero seleccionado.
conectarFormulario('form-asignar', 'aviso-asignar', async () => {
  await enviarJSON(`/proyectos/${$('a-proyecto').value}/semilleros`, { semillero_id: Number($('a-semillero').value) });

  // Recarga la informacion para mostrar la nueva asignacion.
  await cargarProyectos();

  return 'Proyecto asignado al semillero.';
});

// Agrega a una persona del espacio como coinvestigadora del proyecto seleccionado.
conectarFormulario('form-coinv', 'aviso-coinv', async () => {
  await enviarJSON(`/proyectos/${$('c-proyecto').value}/integrantes`, { usuario_id: Number($('c-usuario').value) });

  // Actualiza la informacion para mostrar la persona agregada.
  await cargarProyectos();

  return 'Coinvestigador agregado.';
});

// Cambia la fase del proyecto seleccionado.
conectarFormulario('form-fase', 'aviso-fase', async () => {
  const r = await ponerJSON(`/proyectos/${$('f-proyecto').value}/fase`, { fase: $('f-fase').value });

  // Recarga los datos para mostrar la nueva fase del proyecto.
  await cargarProyectos();

  return `Fase de ${r.nombre}: ${NOMBRES_FASE[r.fase]}.`;
});

// Actualiza o elimina el enlace del proyecto seleccionado.
conectarFormulario('form-enlace', 'aviso-enlace', async () => {
  const r = await ponerJSON(`/proyectos/${$('l-proyecto').value}/enlace`, { enlace_proyecto: $('l-enlace').value });

  // Actualiza la informacion para mostrar el cambio realizado.
  await cargarProyectos();

  return r.enlace_proyecto ? `Enlace de ${r.nombre} guardado.` : `Enlace de ${r.nombre} borrado.`;
});
