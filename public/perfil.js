// perfil.js - mis datos de investigador y lo que tengo en todos mis espacios.

// Trae mi perfil (ORCID y CvLAC) y las tres tablas de "mis cosas": grupos, semilleros y proyectos.
async function cargarPerfil() {
  // Las dos peticiones salen al mismo tiempo para que la pantalla cargue mas rapido
  const [yo, cosas] = await Promise.all([api('/perfil/yo'), api('/perfil/mis-cosas')]);
  // Si un dato no existe, el campo queda vacio en vez de decir "undefined"
  $('pf-orcid').value = yo.orcid ?? '';
  $('pf-cvlac').value = yo.enlace_cvlac ?? '';
  $('pf-cvlac-fecha').value = yo.cvlac_actualizado ?? '';
  // Las tablas muestran: mis grupos, mis semilleros (con mi papel) y mis proyectos (con su fase)
  tabla('tabla-mi-grupo', cosas.grupos, [['Grupo', 'nombre'], ['Línea', 'linea']]);
  tabla('tabla-mis-semilleros', cosas.semilleros, [['Semillero', 'nombre'], ['Mi papel', 'mi_rol'], ['Grupo', 'grupo']]);
  tabla('tabla-mis-proyectos', cosas.proyectos, [['Proyecto', 'nombre'], ['Mi papel', 'mi_rol'], ['Fase', 'fase']]);
}
// Hace que todo esto se cargue cuando se abre la pestana "Mi perfil"
secciones.perfil = cargarPerfil;

// Al guardar el formulario: manda el ORCID y el enlace del CvLAC, y la fecha de actualizacion si la escribio
conectarFormulario('form-perfil', 'aviso-perfil', async () => {
  await ponerJSON('/perfil', { orcid: $('pf-orcid').value, enlace_cvlac: $('pf-cvlac').value });
  if ($('pf-cvlac-fecha').value) await ponerJSON('/perfil/cvlac', { fecha_ultima_actualizacion: $('pf-cvlac-fecha').value });
  // Vuelve a cargar para mostrar lo que quedo guardado
  await cargarPerfil();
  return 'Perfil guardado.';
});