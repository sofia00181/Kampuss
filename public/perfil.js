// perfil.js - mis datos de investigador y mis vinculaciones (de todos mis espacios).
async function cargarPerfil() {
  const [yo, cosas] = await Promise.all([api('/perfil/yo'), api('/perfil/mis-cosas')]);
  $('pf-orcid').value = yo.orcid ?? '';
  $('pf-cvlac').value = yo.enlace_cvlac ?? '';
  $('pf-cvlac-fecha').value = yo.cvlac_actualizado ?? '';
  tabla('tabla-mi-grupo', cosas.grupos, [['Grupo', 'nombre'], ['Línea', 'linea']]);
  tabla('tabla-mis-semilleros', cosas.semilleros, [['Semillero', 'nombre'], ['Mi papel', 'mi_rol'], ['Grupo', 'grupo']]);
  tabla('tabla-mis-proyectos', cosas.proyectos, [['Proyecto', 'nombre'], ['Mi papel', 'mi_rol'], ['Fase', 'fase']]);
}
secciones.perfil = cargarPerfil;

conectarFormulario('form-perfil', 'aviso-perfil', async () => {
  await ponerJSON('/perfil', { orcid: $('pf-orcid').value, enlace_cvlac: $('pf-cvlac').value });
  if ($('pf-cvlac-fecha').value) await ponerJSON('/perfil/cvlac', { fecha_ultima_actualizacion: $('pf-cvlac-fecha').value });
  await cargarPerfil();
  return 'Perfil guardado.';
});