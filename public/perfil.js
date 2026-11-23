// perfil.js - pantalla "Mi perfil": mis datos de investigador y mis vinculaciones.
// Igual que proyectos.js, reutiliza las funciones de app.js
// ($, api, enviarJSON, tabla, aviso, conectarFormulario, secciones, irA).
//
// Esta pantalla crea su propia pestana y su propia seccion desde JavaScript
// (insertAdjacentHTML), asi no hay que tocar el index.html mas que para cargar este archivo.

// 1. La pestana nueva, al final de la barra de pestanas.
document.querySelector('.pestanas').insertAdjacentHTML(
  'beforeend',
  '<button type="button" class="pestana" data-vista="perfil">Mi perfil</button>'
);
// app.js ya conecto los clics de las pestanas que existian, asi que esta la conectamos aqui.
document.querySelector('[data-vista="perfil"]').addEventListener('click', () => irA('perfil'));

// 2. La seccion nueva, al final del contenido.
document.querySelector('main.contenido').insertAdjacentHTML(
  'beforeend',
  `
  <section id="sec-perfil" hidden>
    <h2>Mi perfil</h2>
    <p class="subtitulo">Tus datos de investigador. El ORCID y el enlace al CvLAC son opcionales.</p>

    <form id="form-perfil" class="formulario">
      <div class="fila">
        <div><label for="pf-orcid">ORCID</label><input id="pf-orcid" placeholder="0000-0002-1825-0097" maxlength="19"></div>
        <div><label for="pf-cvlac-fecha">Ultima actualizacion de tu CvLAC</label><input id="pf-cvlac-fecha" type="date"></div>
      </div>
      <label for="pf-cvlac">Enlace a tu CvLAC</label>
      <input id="pf-cvlac" type="url" placeholder="https://scienti.minciencias.gov.co/cvlac/...">
      <button type="submit">Guardar mi perfil</button>
      <p id="aviso-perfil" class="aviso" role="alert"></p>
    </form>

    <h3>Mi grupo</h3>
    <div id="tabla-mi-grupo"></div>
    <h3>Mis semilleros</h3>
    <div id="tabla-mis-semilleros"></div>
    <h3>Mis proyectos</h3>
    <div id="tabla-mis-proyectos"></div>
  </section>`
);

// 3. Cargar los datos cada vez que se entra a la pestana.
async function cargarPerfil() {
  const [yo, cosas] = await Promise.all([api('/perfil/yo'), api('/perfil/mis-cosas')]);
  // Se rellenan los campos con lo que ya hay guardado (si no hay nada, queda vacio).
  $('pf-orcid').value = yo.orcid ?? '';
  $('pf-cvlac').value = yo.enlace_cvlac ?? '';
  $('pf-cvlac-fecha').value = yo.cvlac_actualizado ?? '';
  tabla('tabla-mi-grupo', cosas.grupos, [['Grupo', 'nombre'], ['Linea', 'linea']]);
  tabla('tabla-mis-semilleros', cosas.semilleros, [['Semillero', 'nombre'], ['Mi papel', 'mi_rol'], ['Grupo', 'grupo']]);
  tabla('tabla-mis-proyectos', cosas.proyectos, [['Proyecto', 'nombre'], ['Mi papel', 'mi_rol'], ['Fase', 'fase']]);
}
secciones.perfil = cargarPerfil;

// 4. Guardar el perfil. Son dos llamadas: una para ORCID y enlace, otra para la fecha del CvLAC.
conectarFormulario('form-perfil', 'aviso-perfil', async () => {
  await api('/perfil', {
    method: 'PUT',
    body: JSON.stringify({ orcid: $('pf-orcid').value, enlace_cvlac: $('pf-cvlac').value }),
  });
  if ($('pf-cvlac-fecha').value) {
    await api('/perfil/cvlac', {
      method: 'PUT',
      body: JSON.stringify({ fecha_ultima_actualizacion: $('pf-cvlac-fecha').value }),
    });
  }
  await cargarPerfil(); // vuelve a pintar los datos guardados
  return 'Perfil guardado.';
});