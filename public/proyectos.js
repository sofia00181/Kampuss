// proyectos.js - los proyectos del espacio activo.
async function cargarProyectos() {
  const puedeCrear = ['lider', 'dinamizador'].includes(espacio.mi_rol);
  $('bloque-crear-proyecto').hidden = !puedeCrear;
  const [proyectos, semilleros] = await Promise.all([api('/proyectos'), api('/semilleros')]);
  tabla('tabla-proyectos', proyectos, [
    ['Proyecto', 'nombre'], ['Grupo', 'grupo'], ['Responsable', 'responsable'],
    ['Semilleros', 'semilleros'], ['Coinvestigadores', 'coinvestigadores'], ['Fase', 'fase'],
  ]);
  if (!puedeCrear) return;
  const miembros = await api('/espacios/activo/miembros');
  const docentes = miembros.filter((m) => m.rol_global === 'docente' || m.rol_global === 'administrador');
  opciones('p-responsable', docentes, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`, 'Elige un docente');
  $('fila-p-semillero').hidden = espacio.tipo !== 'grupo';
  opciones('p-semillero', semilleros, 'id', 'nombre', 'Sin semillero');
  opciones('a-proyecto', proyectos, 'id', 'nombre');
  opciones('a-semillero', semilleros, 'id', 'nombre');
  opciones('c-proyecto', proyectos, 'id', 'nombre');
  opciones('c-usuario', miembros, 'usuario_id', (m) => `${m.nombre} ${m.apellido}`);
}
secciones.proyectos = cargarProyectos;

conectarFormulario('form-proyecto', 'aviso-proyecto', async () => {
  const datos = {
    nombre: $('p-nombre').value, descripcion: $('p-descripcion').value,
    fecha_inicio: $('p-fecha').value, responsable_id: Number($('p-responsable').value),
  };
  if (espacio.tipo === 'grupo' && $('p-semillero').value) datos.semillero_id = Number($('p-semillero').value);
  const p = await enviarJSON('/proyectos', datos);
  await cargarProyectos();
  return `Proyecto creado: ${p.nombre}.`;
});
conectarFormulario('form-asignar', 'aviso-asignar', async () => {
  await enviarJSON(`/proyectos/${$('a-proyecto').value}/semilleros`, { semillero_id: Number($('a-semillero').value) });
  await cargarProyectos();
  return 'Proyecto asignado al semillero.';
});
conectarFormulario('form-coinv', 'aviso-coinv', async () => {
  await enviarJSON(`/proyectos/${$('c-proyecto').value}/integrantes`, { usuario_id: Number($('c-usuario').value) });
  await cargarProyectos();
  return 'Coinvestigador agregado.';
});