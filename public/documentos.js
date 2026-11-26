// documentos.js - la carta del semillero y la certificacion del grupo (enlaces) del espacio activo.

// Carga la lista de documentos del espacio donde estoy y decide que formularios mostrar.
async function cargarDocumentos() {
  const documentos = await api('/evidencias');
  // La carta se sube desde el espacio del semillero; la certificacion, desde el del grupo. Solo la lider.
  $('bloque-carta').hidden = !(espacio.tipo === 'semillero' && esLider());
  $('bloque-certificacion').hidden = !(espacio.tipo === 'grupo' && esLider());
  // Si no hay documentos, muestra un mensaje y termina aqui
  if (documentos.length === 0) {
    $('tabla-documentos').innerHTML = '<p class="vacio">Todavía no hay documentos.</p>';
    return;
  }
  // Una fila de la tabla por cada documento. esc() convierte el texto en texto seguro para meterlo en HTML
  const filas = documentos.map((d) => `<tr>
      <td>${esc(d.tipo)}</td><td>${esc(d.de)}</td><td>${esc(d.nombre)}</td>
      <td style="white-space:nowrap">${esc(d.fecha)}</td><td>${esc(d.subido_por)}</td>
      <td><a href="${esc(d.enlace)}" target="_blank" rel="noopener noreferrer">Abrir</a></td></tr>`).join('');
  // Arma la tabla completa con sus titulos y las filas de arriba
  $('tabla-documentos').innerHTML = `<div class="envoltura"><table class="tabla"><thead><tr>
      <th>Tipo</th><th>De</th><th>Documento</th><th>Fecha</th><th>Subido por</th><th>Enlace</th>
    </tr></thead><tbody>${filas}</tbody></table></div>`;
}
// Registra la funcion para que corra al abrir la pestana "Documentos"
secciones.documentos = cargarDocumentos;

// Formulario de la carta de aprobacion: la guarda en el semillero activo y recarga la lista
conectarFormulario('form-carta', 'aviso-carta', async () => {
  await enviarJSON('/evidencias/semillero', { semillero_id: espacio.semillero_id, nombre: $('do-nombre').value, enlace: $('do-enlace').value });
  await cargarDocumentos();
  return 'Carta guardada.';
});
// Formulario de la certificacion: la guarda en el grupo activo y recarga la lista
conectarFormulario('form-certificacion', 'aviso-certificacion', async () => {
  await enviarJSON('/evidencias/grupo', { grupo_id: espacio.grupo_id, nombre: $('dg-nombre').value, enlace: $('dg-enlace').value });
  await cargarDocumentos();
  return 'Certificación guardada.';
});