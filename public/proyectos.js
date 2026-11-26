// proyectos.js - los proyectos del espacio activo.

// Carga la tabla de proyectos y llena las listas de los formularios.
async function cargarProyectos() {
  // Solo la lider y el dinamizador pueden crear proyectos
  const puedeCrear = ['lider', 'dinamizador'].includes(espacio.mi_rol);
  $('bloque-crear-proyecto').hidden = !puedeCrear;
  const [proyectos, semilleros] = await Promise.all([api('/proyectos'), api('/semilleros')]);
  // Cada par [titulo, campo] es una columna de la tabla
  tabla('tabla-proyectos', proyectos, [
    ['Proyecto', 'nombre'], ['Grupo', 'grupo'], ['Responsable', 'responsable'],
    ['Semilleros', 'semilleros'], ['Coinvestigadores', 'coinvestigadores'], ['Fase', 'fase'],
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
  opciones('c-usuario', miembros, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`);
}
// Registra la funcion para que corra al abrir la pestana "Proyectos"
secciones.proyectos = cargarProyectos;

// Formulario "Nuevo proyecto": lo crea en el espacio activo
conectarFormulario('form-proyecto', 'aviso-proyecto', async () => {
  const datos = {
    nombre: $('p-nombre').value, descripcion: $('p-descripcion').value,
    fecha_inicio: $('p-fecha').value, responsable_id: Number($('p-responsable').value),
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