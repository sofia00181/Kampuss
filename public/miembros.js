
// miembros.js - Muestra quiénes forman parte del espacio, el código para unirse y el papel de cada persona.

// Traduce los nombres de los papeles para mostrarlos en pantalla con la primera letra en mayúscula.
const PAPEL = { lider: 'Líder', dinamizador: 'Dinamizador', integrante: 'Integrante', apoyo: 'Apoyo' };

// Carga el código para unirse y la lista de personas que pertenecen al espacio actual.
async function cargarMiembros() {
  // Comprueba si la persona que inició sesión puede administrar los miembros.
  // La administradora también tiene estos permisos.
  const gestiona = esLider();

  // Solicita al mismo tiempo la información del espacio y las personas que lo integran.
  const [activo, miembros] = await Promise.all([api('/espacios/activo'), api('/espacios/activo/miembros')]);

  // Muestra las opciones para compartir el código y agregar personas solo a quien puede gestionar el espacio.
  $('bloque-codigo').hidden = !gestiona;
  $('bloque-agregar').hidden = !gestiona;
  $('codigo-union').textContent = activo.codigo_union ?? '-';

  // Crea una fila para cada persona del espacio.
  // Quien lidera puede cambiar los papeles o inactivar integrantes; las demás personas solo pueden consultar la información.
  $('lista-miembros').innerHTML = miembros.map((m) => {
    // Comprueba si la persona de esta fila es quien inició sesión para agregar la indicación "(tú)".
    const esYo = m.usuario_id === sesion.id;

    // Evita que se pueda modificar o inactivar a quien tiene el papel de líder.
    const editable = gestiona && m.rol_espacio !== 'lider';

    // Si la persona puede gestionar este miembro, muestra las opciones para cambiar su papel o inactivarlo.
    // En caso contrario, muestra únicamente el papel que tiene asignado.
    const papel = editable
      ? `<select data-papel="${m.usuario_id}" aria-label="Papel de ${esc(m.nombre)}">
           ${['dinamizador', 'integrante', 'apoyo'].map((p) => `<option value="${p}"${p === m.rol_espacio ? ' selected' : ''}>${PAPEL[p]}</option>`).join('')}</select>
         <button type="button" class="boton-claro peq" data-quitar="${m.usuario_id}">Inactivar</button>`
      : `<span class="etiqueta ${m.rol_espacio === 'lider' ? 'grupo' : ''}">${PAPEL[m.rol_espacio]}</span>`;
    return `<div class="miembro-fila"><div class="quien"><b>${esc(m.nombre)} ${esc(m.apellido)}</b>${esYo ? ' (tú)' : ''}<br><small>${esc(m.rol_global)}</small></div>${papel}</div>`;
  }).join('');

  // Cuando se cambia el papel de una persona, envía el nuevo dato al servidor.
  // Si ocurre un error, muestra el mensaje y vuelve a cargar la lista para recuperar la información actual.
  document.querySelectorAll('[data-papel]').forEach((s) => s.addEventListener('change', async () => {
    try { await ponerJSON(`/espacios/activo/miembros/${s.dataset.papel}`, { rol_espacio: s.value }); aviso('aviso-codigo', 'Papel actualizado.', true); }
    catch (e) { aviso('aviso-codigo', e.message); await cargarMiembros(); }
  }));

  // Al seleccionar "Inactivar", pide confirmación antes de retirar a la persona del espacio.
  // La cuenta no se elimina y la persona puede volver a ser agregada después.
  document.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('¿Inactivar a esta persona en el espacio? Podrás volver a agregarla.')) return;
    try { await enviarJSON(`/espacios/activo/miembros/${b.dataset.quitar}/inactivar`, {}); await cargarMiembros(); }
    catch (e) { aviso('aviso-codigo', e.message); }
  }));

  // Consulta las personas que tienen cuenta, pero todavía no pertenecen al espacio.
  // Esta lista solo se necesita cuando quien inició sesión puede gestionar los miembros.
  if (gestiona) {
    const candidatos = await api('/espacios/activo/candidatos');
    opciones('m-usuario', candidatos, 'id', (u) => `${u.nombre} ${u.apellido} (${u.rol})`);
  }
}

// Cuando se abre la pestaña Miembros, ejecuta esta función para mostrar la información.
secciones.miembros = cargarMiembros;

// Al enviar el formulario, agrega al espacio a la persona seleccionada con el papel elegido.
// Después actualiza la lista para mostrar el nuevo integrante.
conectarFormulario('form-miembro', 'aviso-miembro', async () => {
  await enviarJSON('/espacios/activo/miembros', { usuario_id: Number($('m-usuario').value), rol_espacio: $('m-rol').value });
  await cargarMiembros();
  return 'Persona agregada.';
});

// Permite copiar el código de unión al portapapeles.
// Si el navegador no permite hacerlo, muestra un aviso para que se copie manualmente.
$('btn-copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('codigo-union').textContent); aviso('aviso-codigo', 'Código copiado.', true); }
  catch { aviso('aviso-codigo', 'No se pudo copiar; selecciónalo y copia a mano.'); }
});

// Permite generar un código de unión nuevo.
// Primero pide confirmación porque el código anterior dejará de funcionar.
$('btn-renovar').addEventListener('click', async () => {
  if (!confirm('El código anterior dejará de servir. ¿Generar uno nuevo?')) return;
  try { const r = await enviarJSON('/espacios/activo/codigo', {}); $('codigo-union').textContent = r.codigo_union; aviso('aviso-codigo', 'Código nuevo listo.', true); }
  catch (e) { aviso('aviso-codigo', e.message); }
});

// Permite salir del espacio actual después de confirmar la decisión.
// Si el servidor no permite salir, por ejemplo por el papel de líder, muestra el mensaje correspondiente.
$('btn-salir-espacio').addEventListener('click', async () => {
  if (!confirm('¿Salir de este espacio? Para volver necesitarás el código.')) return;
  try { await enviarJSON('/espacios/activo/salir', {}); await abrirEspacios(); }
  catch (e) { aviso('aviso-salir', e.message); }
});
