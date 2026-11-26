// miembros.js - quienes estan en el espacio, el codigo para unirse y los papeles.

// Nombres de los papeles tal como se muestran en pantalla
const PAPEL = { lider: 'Líder', dinamizador: 'Dinamizador', integrante: 'Integrante', apoyo: 'Apoyo' };

// Carga el codigo de union y la lista de personas del espacio donde estoy.
async function cargarMiembros() {
  // Solo quien lidera puede ver el codigo, agregar gente y cambiar papeles
  const gestiona = esLider();
  const [activo, miembros] = await Promise.all([api('/espacios/activo'), api('/espacios/activo/miembros')]);
  $('bloque-codigo').hidden = !gestiona;
  $('bloque-agregar').hidden = !gestiona;
  $('codigo-union').textContent = activo.codigo_union ?? '-';

  // Una fila por persona. La lider puede cambiar el papel de los demas; los otros solo ven una etiqueta
  $('lista-miembros').innerHTML = miembros.map((m) => {
    const esYo = m.usuario_id === sesion.id;
    // No se puede editar a la lider del espacio
    const editable = gestiona && m.rol_espacio !== 'lider';
    const papel = editable
      ? `<select data-papel="${m.usuario_id}" aria-label="Papel de ${esc(m.nombre)}">
           ${['dinamizador', 'integrante', 'apoyo'].map((p) => `<option value="${p}"${p === m.rol_espacio ? ' selected' : ''}>${PAPEL[p]}</option>`).join('')}</select>
         <button type="button" class="boton-claro peq" data-quitar="${m.usuario_id}">Inactivar</button>`
      : `<span class="etiqueta ${m.rol_espacio === 'lider' ? 'grupo' : ''}">${PAPEL[m.rol_espacio]}</span>`;
    return `<div class="miembro-fila"><div class="quien"><b>${esc(m.nombre)} ${esc(m.apellido)}</b>${esYo ? ' (tú)' : ''}<br><small>${esc(m.rol_global)}</small></div>${papel}</div>`;
  }).join('');

  // Al cambiar el papel en la lista, se guarda en el servidor; si falla, se recarga la lista
  document.querySelectorAll('[data-papel]').forEach((s) => s.addEventListener('change', async () => {
    try { await ponerJSON(`/espacios/activo/miembros/${s.dataset.papel}`, { rol_espacio: s.value }); aviso('aviso-codigo', 'Papel actualizado.', true); }
    catch (e) { aviso('aviso-codigo', e.message); await cargarMiembros(); }
  }));
  // El boton "Inactivar" saca a la persona del espacio (no la borra, se puede volver a agregar)
  document.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('¿Inactivar a esta persona en el espacio? Podrás volver a agregarla.')) return;
    try { await enviarJSON(`/espacios/activo/miembros/${b.dataset.quitar}/inactivar`, {}); await cargarMiembros(); }
    catch (e) { aviso('aviso-codigo', e.message); }
  }));

  // La lista de personas que se pueden agregar solo se pide si soy quien lidera
  if (gestiona) {
    const candidatos = await api('/espacios/activo/candidatos');
    opciones('m-usuario', candidatos, 'id', (u) => `${u.nombre} ${u.apellido} (${u.rol})`);
  }
}
// Registra la funcion para que corra al abrir la pestana "Miembros"
secciones.miembros = cargarMiembros;

// Formulario "Agregar a alguien con cuenta": la mete al espacio con el papel elegido
conectarFormulario('form-miembro', 'aviso-miembro', async () => {
  await enviarJSON('/espacios/activo/miembros', { usuario_id: Number($('m-usuario').value), rol_espacio: $('m-rol').value });
  await cargarMiembros();
  return 'Persona agregada.';
});

// Boton "Copiar": copia el codigo de union al portapapeles
$('btn-copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('codigo-union').textContent); aviso('aviso-codigo', 'Código copiado.', true); }
  catch { aviso('aviso-codigo', 'No se pudo copiar; selecciónalo y copia a mano.'); }
});
// Boton "Generar uno nuevo": el codigo anterior deja de servir
$('btn-renovar').addEventListener('click', async () => {
  if (!confirm('El código anterior dejará de servir. ¿Generar uno nuevo?')) return;
  try { const r = await enviarJSON('/espacios/activo/codigo', {}); $('codigo-union').textContent = r.codigo_union; aviso('aviso-codigo', 'Código nuevo listo.', true); }
  catch (e) { aviso('aviso-codigo', e.message); }
});
// Boton "Salir de este espacio": me saca del espacio y vuelvo a la pantalla de elegir
$('btn-salir-espacio').addEventListener('click', async () => {
  if (!confirm('¿Salir de este espacio? Para volver necesitarás el código.')) return;
  try { await enviarJSON('/espacios/activo/salir', {}); await abrirEspacios(); }
  catch (e) { aviso('aviso-salir', e.message); }
});