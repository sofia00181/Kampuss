// miembros.js - muestra quienes estan en el espacio, el codigo para unirse y el papel de cada persona.

// Como se escribe cada papel en pantalla (en la base van en minusculas)
const PAPEL = { lider: 'Líder', dinamizador: 'Dinamizador', integrante: 'Integrante', apoyo: 'Apoyo' };

// Trae el codigo para unirse y la lista de personas del espacio donde estoy.
async function cargarMiembros() {
  // Solo quien lidera puede ver el codigo, agregar gente y cambiar papeles (la administradora cuenta como lider)
  const gestiona = esLider();
  // Pide al mismo tiempo los datos del espacio (de ahi sale el codigo) y la lista de personas
  const [activo, miembros] = await Promise.all([api('/espacios/activo'), api('/espacios/activo/miembros')]);
  // Los bloques del codigo y de agregar personas solo se ven si lidero
  $('bloque-codigo').hidden = !gestiona;
  $('bloque-agregar').hidden = !gestiona;
  $('codigo-union').textContent = activo.codigo_union ?? '-';

  // Una fila por persona. Quien lidera puede cambiar el papel de los demas o inactivarlos; el resto solo ve una etiqueta con el papel
  $('lista-miembros').innerHTML = miembros.map((m) => {
    // esYo sirve para escribir "(tú)" junto a mi propio nombre
    const esYo = m.usuario_id === sesion.id;
    // A la lider del espacio no se le cambia el papel ni se le inactiva
    const editable = gestiona && m.rol_espacio !== 'lider';
    const papel = editable
      ? `<select data-papel="${m.usuario_id}" aria-label="Papel de ${esc(m.nombre)}">
           ${['dinamizador', 'integrante', 'apoyo'].map((p) => `<option value="${p}"${p === m.rol_espacio ? ' selected' : ''}>${PAPEL[p]}</option>`).join('')}</select>
         <button type="button" class="boton-claro peq" data-quitar="${m.usuario_id}">Inactivar</button>`
      : `<span class="etiqueta ${m.rol_espacio === 'lider' ? 'grupo' : ''}">${PAPEL[m.rol_espacio]}</span>`;
    return `<div class="miembro-fila"><div class="quien"><b>${esc(m.nombre)} ${esc(m.apellido)}</b>${esYo ? ' (tú)' : ''}<br><small>${esc(m.rol_global)}</small></div>${papel}</div>`;
  }).join('');

  // Al cambiar el papel en la lista se guarda en el servidor; si falla, sale el error y se recarga la lista para volver al papel real
  document.querySelectorAll('[data-papel]').forEach((s) => s.addEventListener('change', async () => {
    try { await ponerJSON(`/espacios/activo/miembros/${s.dataset.papel}`, { rol_espacio: s.value }); aviso('aviso-codigo', 'Papel actualizado.', true); }
    catch (e) { aviso('aviso-codigo', e.message); await cargarMiembros(); }
  }));
  // El boton "Inactivar" saca a la persona del espacio, pidiendo confirmacion antes (no se borra: se puede volver a agregar)
  document.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('¿Inactivar a esta persona en el espacio? Podrás volver a agregarla.')) return;
    try { await enviarJSON(`/espacios/activo/miembros/${b.dataset.quitar}/inactivar`, {}); await cargarMiembros(); }
    catch (e) { aviso('aviso-codigo', e.message); }
  }));

  // Las personas con cuenta que todavia no estan en el espacio (las que se pueden agregar) solo se piden si lidero
  if (gestiona) {
    const candidatos = await api('/espacios/activo/candidatos');
    opciones('m-usuario', candidatos, 'id', (u) => `${u.nombre} ${u.apellido} (${u.rol})`);
  }
}
// Asi, cuando se abre la pestana Miembros, se carga esta lista
secciones.miembros = cargarMiembros;

// Formulario "Agregar a alguien con cuenta": la mete al espacio con el papel elegido y vuelve a cargar la lista
conectarFormulario('form-miembro', 'aviso-miembro', async () => {
  await enviarJSON('/espacios/activo/miembros', { usuario_id: Number($('m-usuario').value), rol_espacio: $('m-rol').value });
  await cargarMiembros();
  return 'Persona agregada.';
});

// Boton "Copiar": copia el codigo para unirse; si el navegador no deja, avisa para copiarlo a mano
$('btn-copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('codigo-union').textContent); aviso('aviso-codigo', 'Código copiado.', true); }
  catch { aviso('aviso-codigo', 'No se pudo copiar; selecciónalo y copia a mano.'); }
});
// Boton "Generar uno nuevo": pide confirmacion y cambia el codigo; el anterior deja de servir
$('btn-renovar').addEventListener('click', async () => {
  if (!confirm('El código anterior dejará de servir. ¿Generar uno nuevo?')) return;
  try { const r = await enviarJSON('/espacios/activo/codigo', {}); $('codigo-union').textContent = r.codigo_union; aviso('aviso-codigo', 'Código nuevo listo.', true); }
  catch (e) { aviso('aviso-codigo', e.message); }
});
// Boton "Salir de este espacio": pide confirmacion, me saca del espacio y vuelvo a la pantalla de elegir. La lider no puede salir: el servidor lo rechaza y se muestra el aviso
$('btn-salir-espacio').addEventListener('click', async () => {
  if (!confirm('¿Salir de este espacio? Para volver necesitarás el código.')) return;
  try { await enviarJSON('/espacios/activo/salir', {}); await abrirEspacios(); }
  catch (e) { aviso('aviso-salir', e.message); }
});