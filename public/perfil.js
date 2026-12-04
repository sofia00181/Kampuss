
// perfil.js - muestra mis datos de investigador y la informacion que tengo en mis espacios.

// Consulta mis datos de perfil y la informacion de los grupos, semilleros y proyectos en los que participo.
async function cargarPerfil() {
  // Hace las dos consultas al mismo tiempo para que la informacion cargue mas rapido.
  const [yo, cosas] = await Promise.all([api('/perfil/yo'), api('/perfil/mis-cosas')]);

  // Muestra los datos de ORCID y CvLAC. Si alguno esta vacio, deja el campo en blanco.
  $('pf-orcid').value = yo.orcid ?? '';
  $('pf-cvlac').value = yo.enlace_cvlac ?? '';
  $('pf-cvlac-fecha').value = yo.cvlac_actualizado ?? '';

  // Organiza la informacion de mis grupos, semilleros y proyectos en sus respectivas tablas.
  tabla('tabla-mi-grupo', cosas.grupos, [['Grupo', 'nombre'], ['Línea', 'linea']]);
  tabla('tabla-mis-semilleros', cosas.semilleros, [['Semillero', 'nombre'], ['Mi papel', 'mi_rol'], ['Grupo', 'grupo']]);
  tabla('tabla-mis-proyectos', cosas.proyectos, [['Proyecto', 'nombre'], ['Mi papel', 'mi_rol'], ['Fase', 'fase']]);
}

// Carga la informacion del perfil cuando entro a esa seccion.
secciones.perfil = cargarPerfil;

// Guarda los datos del formulario de perfil.
conectarFormulario('form-perfil', 'aviso-perfil', async () => {
  // Guarda el ORCID y el enlace del CvLAC.
  await ponerJSON('/perfil', { orcid: $('pf-orcid').value, enlace_cvlac: $('pf-cvlac').value });

  // Si escribi una fecha de actualizacion, tambien la guarda.
  if ($('pf-cvlac-fecha').value) await ponerJSON('/perfil/cvlac', { fecha_ultima_actualizacion: $('pf-cvlac-fecha').value });

  // Actualiza la informacion para mostrar los datos que quedaron guardados.
  await cargarPerfil();

  return 'Perfil guardado.';
});
