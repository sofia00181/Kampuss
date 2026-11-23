// productos.js - pantalla "Productos": registrar productos de un semillero, agregar autores
// y marcar "ya lo cargue en mi CvLAC" (con fecha y evidencia).
// Reutiliza las funciones de app.js ($, api, enviarJSON, tabla, opciones, conectarFormulario,
// esAdmin, secciones, irA). Como perfil.js, crea su propia pestana y seccion desde JavaScript.

// 1. La pestana, al final de la barra, con su clic conectado.
document.querySelector('.pestanas').insertAdjacentHTML(
  'beforeend',
  '<button type="button" class="pestana" data-vista="productos">Productos</button>'
);
document.querySelector('[data-vista="productos"]').addEventListener('click', () => irA('productos'));

// 2. La seccion: tres formularios y una tabla.
document.querySelector('main.contenido').insertAdjacentHTML(
  'beforeend',
  `
  <section id="sec-productos" hidden>
    <h2>Productos de investigación</h2>
    <p class="subtitulo">Artículos, software, informes y otros resultados de tu semillero.</p>

    <!-- A. Registrar un producto (quien lo registra queda como primer autor) -->
    <form id="form-producto" class="formulario">
      <label for="pr-titulo">Título del producto</label>
      <input id="pr-titulo" required>
      <div class="fila">
        <div><label for="pr-semillero">Semillero</label><select id="pr-semillero" required></select></div>
        <div><label for="pr-tipologia">Tipo de producto</label><select id="pr-tipologia" required></select></div>
      </div>
      <div class="fila">
        <div><label for="pr-fecha">Fecha del producto</label><input id="pr-fecha" type="date" required></div>
        <div><label for="pr-enlace">Enlace (opcional)</label><input id="pr-enlace" type="url" placeholder="https://..."></div>
      </div>
      <div class="fila">
        <div><label for="pr-doi">DOI (opcional)</label><input id="pr-doi" placeholder="10.1000/abc123"></div>
        <div><label for="pr-issn">ISSN (opcional)</label><input id="pr-issn" placeholder="1234-5678" maxlength="9"></div>
      </div>
      <label for="pr-resumen">Resumen (opcional)</label>
      <textarea id="pr-resumen" rows="2" maxlength="500"></textarea>
      <button type="submit">Registrar producto</button>
      <p id="aviso-producto" class="aviso" role="alert"></p>
    </form>

    <!-- B. Agregar un autor (solo en los productos que tu creaste) -->
    <form id="form-autor" class="formulario">
      <label for="au-producto">Agregar un autor a un producto tuyo</label>
      <div class="fila">
        <select id="au-producto" required></select>
        <select id="au-usuario" required></select>
      </div>
      <button type="submit">Agregar autor</button>
      <p id="aviso-autor" class="aviso" role="alert"></p>
    </form>

    <!-- C. Marcar mi producto como cargado en mi CvLAC (con fecha y evidencia) -->
    <form id="form-cvlac" class="formulario">
      <label for="cv-producto">Ya cargué este producto en mi CvLAC</label>
      <select id="cv-producto" required></select>
      <div class="fila">
        <div><label for="cv-fecha">Fecha en que lo cargaste</label><input id="cv-fecha" type="date" required></div>
        <div><label for="cv-nombre">Nombre de la evidencia</label><input id="cv-nombre" required minlength="3" placeholder="Pantallazo del CvLAC"></div>
      </div>
      <label for="cv-enlace">Enlace a la evidencia</label>
      <input id="cv-enlace" type="url" required placeholder="https://...">
      <button type="submit">Marcar como cargado</button>
      <p id="aviso-cvlac" class="aviso" role="alert"></p>
    </form>

    <h3>Productos</h3>
    <div id="tabla-productos"></div>
  </section>`
);

// Guardamos los productos cargados para consultar su semillero al elegir uno.
let productosCargados = [];

// 3. Cargar los datos cada vez que se entra a la pestana.
async function cargarProductos() {
  // El administrador ve todos los semilleros; los demas, solo aquellos donde participan.
  const semillerosPosibles = esAdmin()
    ? await api('/semilleros')
    : (await api('/perfil/mis-cosas')).semilleros;
  const [tipologias, productos] = await Promise.all([api('/productos/tipologias'), api('/productos')]);
  productosCargados = productos;

  opciones('pr-semillero', semillerosPosibles, 'id', 'nombre');
  opciones('pr-tipologia', tipologias, 'id', (t) => `${t.numeral} ${t.nombre}`, 'Elige el tipo de producto');
  // Solo se ofrecen los productos donde la accion es posible.
  opciones('au-producto', productos.filter((p) => p.lo_cree || esAdmin()), 'id', 'titulo');
  opciones('cv-producto', productos.filter((p) => p.soy_autor && !p.mi_cvlac), 'id', 'titulo');
  await cargarCandidatosAutor();

  // La alerta se calcula en el servidor; aqui solo se convierte en texto.
  const filas = productos.map((p) => ({ ...p, alerta_txt: p.alerta ? 'Falta CvLAC (más de 15 días)' : '-' }));
  tabla('tabla-productos', filas, [
    ['Producto', 'titulo'],
    ['Tipo', 'tipo'],
    ['Semillero', 'semillero'],
    ['Fecha', 'fecha_producto'],
    ['Autores', 'autores'],
    ['Alerta', 'alerta_txt'],
  ]);
}
secciones.productos = cargarProductos;

// Los posibles autores son los integrantes del semillero del producto elegido.
async function cargarCandidatosAutor() {
  const producto = productosCargados.find((p) => String(p.id) === $('au-producto').value);
  if (!producto) return opciones('au-usuario', [], 'id', 'nombre');
  const integrantes = await api(`/semilleros/${producto.semillero_id}/integrantes`);
  opciones('au-usuario', integrantes, 'id', (u) => `${u.nombre} ${u.apellido}`);
}
$('au-producto').addEventListener('change', cargarCandidatosAutor);

// 4. Los tres formularios.
conectarFormulario('form-producto', 'aviso-producto', async () => {
  const p = await enviarJSON('/productos', {
    titulo: $('pr-titulo').value,
    semillero_id: Number($('pr-semillero').value),
    tipologia_id: Number($('pr-tipologia').value),
    fecha_producto: $('pr-fecha').value,
    enlace_producto: $('pr-enlace').value,
    doi: $('pr-doi').value,
    issn: $('pr-issn').value,
    resumen: $('pr-resumen').value,
  });
  await cargarProductos();
  return `Producto registrado: ${p.titulo}.`;
});

conectarFormulario('form-autor', 'aviso-autor', async () => {
  await enviarJSON(`/productos/${$('au-producto').value}/autores`, { usuario_id: Number($('au-usuario').value) });
  await cargarProductos();
  return 'Autor agregado.';
});

conectarFormulario('form-cvlac', 'aviso-cvlac', async () => {
  await api(`/productos/${$('cv-producto').value}/cvlac`, {
    method: 'PUT',
    body: JSON.stringify({
      fecha_cvlac: $('cv-fecha').value,
      nombre_evidencia: $('cv-nombre').value,
      enlace_evidencia: $('cv-enlace').value,
    }),
  });
  await cargarProductos();
  return 'Listo: tu producto quedó marcado como cargado en el CvLAC.';
});