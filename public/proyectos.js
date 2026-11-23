// proyectos.js - pantalla de proyectos. Usa las funciones que ya estan en app.js
// ($, api, enviarJSON, tabla, opciones, conectarFormulario, esAdmin, sesion, secciones).

async function cargarProyectos() {
  const puedeCrear = ['docente', 'administrador'].includes(sesion.rol);
  $('bloque-crear-proyecto').hidden = !puedeCrear;
  $('fila-responsable').hidden = !esAdmin();
  $('nota-proyecto').textContent = esAdmin()
    ? 'Elige el docente que sera el responsable del proyecto.'
    : 'Tu seras el responsable del proyecto que crees.';

  const [proyectos, grupos, semilleros] = await Promise.all([api('/proyectos'), api('/grupos'), api('/semilleros')]);
  tabla('tabla-proyectos', proyectos, [
    ['Proyecto', 'nombre'],
    ['Grupo', 'grupo'],
    ['Responsable', 'responsable'],
    ['Semilleros', 'semilleros'],
    ['Coinvestigadores', 'coinvestigadores'],
    ['Fase', 'fase'],
  ]);

  if (puedeCrear) {
    const usuarios = await api('/usuarios');
    opciones('p-grupo', grupos, 'id', 'nombre');
    opciones('p-semillero', semilleros, 'id', 'nombre', 'Sin semillero');
    opciones('a-proyecto', proyectos, 'id', 'nombre');
    opciones('a-semillero', semilleros, 'id', 'nombre');
    opciones('c-proyecto', proyectos, 'id', 'nombre');
    opciones('c-usuario', usuarios, 'id', (u) => `${u.nombre} ${u.apellido} (${u.rol})`);
    if (esAdmin()) {
      const docentes = usuarios.filter((u) => u.rol === 'docente');
      opciones('p-responsable', docentes, 'id', (u) => `${u.nombre} ${u.apellido}`, 'Elige un docente');
    }
  }
}
secciones.proyectos = cargarProyectos;

conectarFormulario('form-proyecto', 'aviso-proyecto', async () => {
  const datos = {
    nombre: $('p-nombre').value,
    descripcion: $('p-descripcion').value,
    grupo_id: Number($('p-grupo').value),
    fecha_inicio: $('p-fecha').value,
    semillero_id: $('p-semillero').value ? Number($('p-semillero').value) : null,
  };
  if (esAdmin()) datos.responsable_id = Number($('p-responsable').value);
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