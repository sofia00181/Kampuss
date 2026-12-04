
// semilleros.js - muestra los semilleros que pertenecen al grupo donde estoy y permite entrar a ellos.

// Consulta los semilleros del grupo y la informacion del espacio activo.
async function cargarSemilleros() {
  const [semilleros, activo] = await Promise.all([api('/semilleros'), api('/espacios/activo')]);

  // Relaciona cada semillero con el espacio al que pertenece.
  const espacioDe = new Map(activo.semilleros_del_grupo.map((s) => [s.id, s.espacio_id]));

  // Guarda los identificadores de los espacios en los que ya estoy registrado.
  const miosIds = new Set(misEspacios.map((e) => e.id));

  // Muestra una tarjeta por cada semillero o un mensaje si el grupo todavia no tiene ninguno.
  $('rejilla-semilleros').innerHTML = semilleros.length
    ? semilleros.map((s) => {
        const eid = espacioDe.get(s.id);

        // Comprueba si puedo entrar al semillero porque soy integrante o administradora.
        const puedeEntrar = eid && (miosIds.has(eid) || esAdmin());

        // Cada tarjeta muestra el tipo de semillero, su nombre, lider y objetivo.
        return `<article class="espacio" style="cursor:default">
          <div class="etiquetas"><span class="etiqueta semillero">${s.tipo === 'exploracion' ? 'Exploración' : 'Profundización'}</span></div>
          <h3>${esc(s.nombre)}</h3>
          <small>Líder: ${esc(s.lider ?? '-')}</small>
          <p style="margin:4px 0 8px">${esc(s.objetivo ?? '')}</p>
          ${puedeEntrar ? `<button type="button" class="boton peq" data-entrar="${eid}">Entrar al semillero</button>` : '<small>Para entrar, únete con su código.</small>'}
        </article>`;
      }).join('')
    : '<p class="vacio">Este grupo todavía no tiene semilleros.</p>';

  // Agrega el evento a cada boton para poder entrar al semillero seleccionado.
  document.querySelectorAll('[data-entrar]').forEach((b) => b.addEventListener('click', () => entrarEspacio(Number(b.dataset.entrar))));

  // El formulario para crear semilleros solo aparece si soy lider del grupo y tengo permiso.
  $('bloque-crear-semillero').hidden = !(esLider() && puedeCrearEspacios());
}

// Carga los semilleros cuando entro a esa seccion.
secciones.semilleros = cargarSemilleros;

// Crea un nuevo semillero dentro del grupo donde estoy.
conectarFormulario('form-semillero', 'aviso-semillero', async () => {
  const s = await enviarJSON('/espacios', {
    tipo: 'semillero', nombre: $('s-nombre').value, tipo_semillero: $('s-tipo').value,
    objetivo: $('s-objetivo').value, grupo_espacio_id: espacio.id,
  });

  // Actualiza la lista de mis espacios para incluir el semillero que acabo de crear.
  misEspacios = await api('/espacios/mis');

  // Recarga las tarjetas para mostrar el nuevo semillero.
  await cargarSemilleros();

  return `Semillero creado: ${s.nombre}. Su código de unión: ${s.codigo_union}.`;
});
