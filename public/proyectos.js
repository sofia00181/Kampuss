// proyectos.js - los proyectos del espacio activo.

// Nombres de las fases tal como se muestran (lo que se guarda en la base no cambia)
const NOMBRES_FASE = { formulacion: 'Formulación', en_ejecucion: 'En ejecución', resultados: 'Resultados', cerrado: 'Cerrado' };
const LISTA_FASES = Object.entries(NOMBRES_FASE).map(([valor, texto]) => ({ valor, texto }));
let proyectosVistos = [];

// Carga la tabla de proyectos y llena las listas de los formularios.
async function cargarProyectos() {
  // Solo la lider y el dinamizador pueden crear proyectos
  const puedeCrear = ['lider', 'dinamizador'].includes(espacio.mi_rol);
  $('bloque-crear-proyecto').hidden = !puedeCrear;
  const [proyectos, semilleros] = await Promise.all([api('/proyectos'), api('/semilleros')]);
  proyectosVistos = proyectos;
  proyectos.forEach((p) => { p.fase_txt = NOMBRES_FASE[p.fase] ?? p.fase; });
  // Cada par [titulo, campo] es una columna de la tabla
  tabla('tabla-proyectos', proyectos, [
    ['Proyecto', 'nombre'], ['Grupo', 'grupo'], ['Responsable', 'responsable'],
    ['Semilleros', 'semilleros'], ['Coinvestigadores', 'coinvestigadores'], ['Productos', 'productos'], ['Enlace', 'enlace_proyecto'], ['Fase', 'fase_txt'],
  ]);
  // Si no puedo crear, no hace falta llenar los formularios
  if (!puedeCrear) return;
  const miembros = await api('/espacios/activo/miembros');
  // El responsable de un proyecto debe ser docente (o administradora)
  const docentes = miembros.filter((m) => m.rol_global === 'docente' || m.rol_global === 'administrador');
  opciones('p-responsable', docentes, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`, 'Elige un docente');
  // Elegir semillero al crear un proyecto solo tiene sentido dentro de un grupo
  $('fila-p-semillero').hidden = espacio.tipo !== 'grupo';
  opciones('p-semillero', semilleros, 'id', 'nombre', 'Sin semillero');
  // Listas de los formularios de "asignar a un semillero" y "agregar un coinvestigador"
  opciones('a-proyecto', proyectos, 'id', 'nombre');
  opciones('a-semillero', semilleros, 'id', 'nombre');
  opciones('c-proyecto', proyectos, 'id', 'nombre');
  opciones('f-proyecto', proyectos, 'id', 'nombre');
  opciones('l-proyecto', proyectos, 'id', 'nombre');
  mostrarEnlaceActual();
  opciones('f-fase', LISTA_FASES, 'valor', 'texto');
  mostrarFaseActual();
  opciones('c-usuario', miembros, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`);
}
// Al elegir un proyecto en "Cambiar la fase", deja marcada la fase en la que esta hoy
function mostrarFaseActual() {
  const p = proyectosVistos.find((x) => String(x.id) === $('f-proyecto').value);
  if (p) $('f-fase').value = p.fase;
}
$('f-proyecto').addEventListener('change', mostrarFaseActual);

// Al elegir un proyecto en "Cambiar el enlace", muestra el enlace que tiene hoy (vacio si no tiene)
function mostrarEnlaceActual() {
  const p = proyectosVistos.find((x) => String(x.id) === $('l-proyecto').value);
  $('l-enlace').value = p?.enlace_proyecto ?? '';
}
$('l-proyecto').addEventListener('change', mostrarEnlaceActual);

// Registra la funcion para que corra al abrir la pestana "Proyectos"
secciones.proyectos = cargarProyectos;

// Formulario "Nuevo proyecto": lo crea en el espacio activo
conectarFormulario('form-proyecto', 'aviso-proyecto', async () => {
  const datos = {
    nombre: $('p-nombre').value, descripcion: $('p-descripcion').value,
    fecha_inicio: $('p-fecha').value, responsable_id: Number($('p-responsable').value),
    enlace_proyecto: $('p-enlace').value,
  };
  // Dentro de un grupo se puede asignar el proyecto a un semillero desde el inicio
  if (espacio.tipo === 'grupo' && $('p-semillero').value) datos.semillero_id = Number($('p-semillero').value);
  const p = await enviarJSON('/proyectos', datos);
  await cargarProyectos();
  return `Proyecto creado: ${p.nombre}.`;
});
// Formulario "Asignar": agrega un proyecto existente a un semillero
conectarFormulario('form-asignar', 'aviso-asignar', async () => {
  await enviarJSON(`/proyectos/${$('a-proyecto').value}/semilleros`, { semillero_id: Number($('a-semillero').value) });
  await cargarProyectos();
  return 'Proyecto asignado al semillero.';
});
// Formulario "Agregar coinvestigador": suma a una persona del espacio a un proyecto
conectarFormulario('form-coinv', 'aviso-coinv', async () => {
  await enviarJSON(`/proyectos/${$('c-proyecto').value}/integrantes`, { usuario_id: Number($('c-usuario').value) });
  await cargarProyectos();
  return 'Coinvestigador agregado.';
});
// Formulario "Cambiar la fase": solo el administrador o el responsable del proyecto pueden
conectarFormulario('form-fase', 'aviso-fase', async () => {
  const r = await ponerJSON(`/proyectos/${$('f-proyecto').value}/fase`, { fase: $('f-fase').value });
  await cargarProyectos();
  return `Fase de ${r.nombre}: ${NOMBRES_FASE[r.fase]}.`;
});
// Formulario "Cambiar el enlace": solo el administrador o el responsable del proyecto pueden
conectarFormulario('form-enlace', 'aviso-enlace', async () => {
  const r = await ponerJSON(`/proyectos/${$('l-proyecto').value}/enlace`, { enlace_proyecto: $('l-enlace').value });
  await cargarProyectos();
  return r.enlace_proyecto ? `Enlace de ${r.nombre} guardado.` : `Enlace de ${r.nombre} borrado.`;
});