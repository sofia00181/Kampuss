// documentos.js - Muestra las cartas de aprobación de los semilleros y las certificaciones de los grupos.
// Estos documentos se guardan como enlaces y corresponden al espacio que está seleccionado.

// Consulta los documentos del espacio y muestra los formularios según el tipo de espacio y el rol.
async function cargarDocumentos() {
  const documentos = await api('/evidencias');

  // La carta se gestiona desde el espacio de un semillero y la certificación desde el espacio de un grupo.
  // Estos formularios solo aparecen para quien tiene el rol de líder; la administradora también cuenta como líder.
  $('bloque-carta').hidden = !(espacio.tipo === 'semillero' && esLider());
  $('bloque-certificacion').hidden = !(espacio.tipo === 'grupo' && esLider());

  // Si todavía no hay documentos registrados, muestra un mensaje y termina la función.
  if (documentos.length === 0) {
    $('tabla-documentos').innerHTML = '<p class="vacio">Todavía no hay documentos.</p>';
    return;
  }

  // Organiza los documentos en filas para mostrarlos en la tabla.
  // esc() protege la información antes de mostrarla en la página.
  const filas = documentos.map((d) => `<tr>
      <td>${esc(d.tipo)}</td><td>${esc(d.de)}</td><td>${esc(d.nombre)}</td>
      <td style="white-space:nowrap">${esc(d.fecha)}</td><td>${esc(d.subido_por)}</td>
      <td><a href="${esc(d.enlace)}" target="_blank" rel="noopener noreferrer">Abrir</a></td></tr>`).join('');

  // Construye la tabla con los títulos de las columnas y los documentos consultados.
  $('tabla-documentos').innerHTML = `<div class="envoltura"><table class="tabla"><thead><tr>
      <th>Tipo</th><th>De</th><th>Documento</th><th>Fecha</th><th>Subido por</th><th>Enlace</th>
    </tr></thead><tbody>${filas}</tbody></table></div>`;
}

// Cuando se abre la pestaña Documentos, se ejecuta esta función para mostrar la información.
secciones.documentos = cargarDocumentos;

// Formulario para guardar la carta de aprobación del semillero.
// Después de guardarla, vuelve a consultar los documentos para actualizar la lista.
conectarFormulario('form-carta', 'aviso-carta', async () => {
  await enviarJSON('/evidencias/semillero', { semillero_id: espacio.semillero_id, nombre: $('do-nombre').value, enlace: $('do-enlace').value });
  await cargarDocumentos();
  return 'Carta guardada.';
});

// Formulario para guardar la certificación del grupo.
// Al terminar, actualiza la lista para que aparezca el documento registrado.
conectarFormulario('form-certificacion', 'aviso-certificacion', async () => {
  await enviarJSON('/evidencias/grupo', { grupo_id: espacio.grupo_id, nombre: $('dg-nombre').value, enlace: $('dg-enlace').value });
  await cargarDocumentos();
  return 'Certificación guardada.';
});