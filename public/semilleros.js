// semilleros.js - dentro de un GRUPO: los semilleros que lo forman. Se puede entrar a cada uno.
async function cargarSemilleros() {
  const [semilleros, activo] = await Promise.all([api('/semilleros'), api('/espacios/activo')]);
  // Para cada semillero: su espacio (si yo estoy en el, puedo entrar)
  const espacioDe = new Map(activo.semilleros_del_grupo.map((s) => [s.id, s.espacio_id]));
  const miosIds = new Set(misEspacios.map((e) => e.id));
  $('rejilla-semilleros').innerHTML = semilleros.length
    ? semilleros.map((s) => {
        const eid = espacioDe.get(s.id);
        const puedeEntrar = eid && (miosIds.has(eid) || esAdmin());
        return `<article class="espacio" style="cursor:default">
          <div class="etiquetas"><span class="etiqueta semillero">${s.tipo === 'exploracion' ? 'Exploración' : 'Profundización'}</span></div>
          <h3>${esc(s.nombre)}</h3>
          <small>Líder: ${esc(s.lider ?? '-')}</small>
          <p style="margin:4px 0 8px">${esc(s.objetivo ?? '')}</p>
          ${puedeEntrar ? `<button type="button" class="boton peq" data-entrar="${eid}">Entrar al semillero</button>` : '<small>Para entrar, únete con su código.</small>'}
        </article>`;
      }).join('')
    : '<p class="vacio">Este grupo todavía no tiene semilleros.</p>';
  document.querySelectorAll('[data-entrar]').forEach((b) => b.addEventListener('click', () => entrarEspacio(Number(b.dataset.entrar))));
  $('bloque-crear-semillero').hidden = !(esLider() && puedeCrearEspacios());
}
secciones.semilleros = cargarSemilleros;

conectarFormulario('form-semillero', 'aviso-semillero', async () => {
  const s = await enviarJSON('/espacios', {
    tipo: 'semillero', nombre: $('s-nombre').value, tipo_semillero: $('s-tipo').value,
    objetivo: $('s-objetivo').value, grupo_espacio_id: espacio.id,
  });
  misEspacios = await api('/espacios/mis');
  await cargarSemilleros();
  return `Semillero creado: ${s.nombre}. Su código de unión: ${s.codigo_union}.`;
});