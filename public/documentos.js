// documentos.js - la carta del semillero y la certificacion del grupo (enlaces) del espacio activo.
async function cargarDocumentos() {
  const documentos = await api('/evidencias');
  // La carta se sube desde el espacio del semillero; la certificacion, desde el del grupo. Solo la lider.
  $('bloque-carta').hidden = !(espacio.tipo === 'semillero' && esLider());
  $('bloque-certificacion').hidden = !(espacio.tipo === 'grupo' && esLider());
  if (documentos.length === 0) {
    $('tabla-documentos').innerHTML = '<p class="vacio">Todavía no hay documentos.</p>';
    return;
  }
  const filas = documentos.map((d) => `<tr>
      <td>${esc(d.tipo)}</td><td>${esc(d.de)}</td><td>${esc(d.nombre)}</td>
      <td style="white-space:nowrap">${esc(d.fecha)}</td><td>${esc(d.subido_por)}</td>
      <td><a href="${esc(d.enlace)}" target="_blank" rel="noopener noreferrer">Abrir</a></td></tr>`).join('');
  $('tabla-documentos').innerHTML = `<div class="envoltura"><table class="tabla"><thead><tr>
      <th>Tipo</th><th>De</th><th>Documento</th><th>Fecha</th><th>Subido por</th><th>Enlace</th>
    </tr></thead><tbody>${filas}</tbody></table></div>`;
}
secciones.documentos = cargarDocumentos;

conectarFormulario('form-carta', 'aviso-carta', async () => {
  await enviarJSON('/evidencias/semillero', { semillero_id: espacio.semillero_id, nombre: $('do-nombre').value, enlace: $('do-enlace').value });
  await cargarDocumentos();
  return 'Carta guardada.';
});
conectarFormulario('form-certificacion', 'aviso-certificacion', async () => {
  await enviarJSON('/evidencias/grupo', { grupo_id: espacio.grupo_id, nombre: $('dg-nombre').value, enlace: $('dg-enlace').value });
  await cargarDocumentos();
  return 'Certificación guardada.';
});