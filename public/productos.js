
// productos.js - permite registrar productos, agregar autores y marcar los que ya cargue en mi CvLAC.

// Guarda los productos que llegan del servidor para consultar sus datos cuando se necesiten.
let productosCargados = [];

// Guarda los proyectos del espacio para mostrar los que pertenecen al semillero seleccionado.
let proyectosCargados = [];

// Consulta la informacion y llena la tabla de productos y las listas de los formularios.
async function cargarProductos() {
  const [semilleros, tipologias, productos, proyectos] = await Promise.all([api('/semilleros'), api('/productos/tipologias'), api('/productos'), api('/proyectos')]);

  productosCargados = productos;
  proyectosCargados = proyectos;

  // Llena las listas de semilleros y tipos de productos del formulario de registro.
  opciones('pr-semillero', semilleros, 'id', 'nombre');
  opciones('pr-tipologia', tipologias, 'id', (t) => `${t.numeral} ${t.nombre}`, 'Elige el tipo de producto');

  // Muestra los proyectos que corresponden al semillero seleccionado.
  cargarProyectosDelSemillero();

  // Permite agregar autores solamente a los productos que cree o si tengo permisos de administradora.
  opciones('au-producto', productos.filter((p) => p.lo_cree || esAdmin()), 'id', 'titulo');

  // Muestra los productos que soy autora y que todavia no he marcado como cargados en mi CvLAC.
  opciones('cv-producto', productos.filter((p) => p.soy_autor && !p.mi_cvlac), 'id', 'titulo');

  await cargarCandidatosAutor();

  // Agrega un aviso cuando un producto lleva mas de 15 dias sin registrarse en el CvLAC.
  const filas = productos.map((p) => ({ ...p, alerta_txt: p.alerta ? 'Falta CvLAC (más de 15 días)' : '-' }));

  // Organiza la informacion de los productos en la tabla.
  tabla('tabla-productos', filas, [
    ['Producto', 'titulo'], ['Tipo', 'tipo'], ['Semillero', 'semillero'], ['Proyecto', 'proyecto'],
    ['Fecha', 'fecha_producto'], ['Enlace', 'enlace_producto'], ['Autores', 'autores'], ['Alerta', 'alerta_txt'],
  ]);
}

// Carga la informacion de los productos cuando entro a la seccion.
secciones.productos = cargarProductos;

// Actualiza la lista de proyectos segun el semillero que se haya seleccionado.
function cargarProyectosDelSemillero() {
  const semilleroId = Number($('pr-semillero').value);
  const delSemillero = proyectosCargados.filter((p) => (p.semillero_ids ?? []).includes(semilleroId));

  opciones('pr-proyecto', delSemillero, 'id', 'nombre', 'Sin proyecto');
}

// Cuando selecciono otro semillero, actualiza la lista de proyectos disponibles.
$('pr-semillero').addEventListener('change', cargarProyectosDelSemillero);

// Busca las personas que pueden agregarse como autores del producto seleccionado.
async function cargarCandidatosAutor() {
  const producto = productosCargados.find((p) => String(p.id) === $('au-producto').value);

  // Si todavia no se ha seleccionado un producto, deja vacia la lista de posibles autores.
  if (!producto) return opciones('au-usuario', [], 'id', 'nombre');

  const integrantes = await api(`/semilleros/${producto.semillero_id}/integrantes`);

  // Muestra los integrantes del semillero al que pertenece el producto.
  opciones('au-usuario', integrantes, 'id', (u) => `${u.nombre} ${u.apellido}`);
}

// Al cambiar el producto, actualiza las personas que se pueden agregar como autores.
$('au-producto').addEventListener('change', () => cargarCandidatosAutor().catch((e) => alert(e.message)));

// Guarda los datos del nuevo producto en el sistema.
conectarFormulario('form-producto', 'aviso-producto', async () => {
  const p = await enviarJSON('/productos', {
    titulo: $('pr-titulo').value, semillero_id: Number($('pr-semillero').value),
    tipologia_id: Number($('pr-tipologia').value), fecha_producto: $('pr-fecha').value,
    proyecto_id: $('pr-proyecto').value ? Number($('pr-proyecto').value) : null,
    enlace_producto: $('pr-enlace').value, doi: $('pr-doi').value, issn: $('pr-issn').value, resumen: $('pr-resumen').value,
  });

  // Actualiza la tabla y las listas para mostrar el producto que se acaba de registrar.
  await cargarProductos();

  return `Producto registrado: ${p.titulo}.`;
});

// Agrega una persona como autora del producto seleccionado.
conectarFormulario('form-autor', 'aviso-autor', async () => {
  await enviarJSON(`/productos/${$('au-producto').value}/autores`, { usuario_id: Number($('au-usuario').value) });

  // Recarga la informacion para mostrar el autor agregado.
  await cargarProductos();

  return 'Autor agregado.';
});

// Guarda la fecha y la evidencia del producto que ya cargue en mi CvLAC.
conectarFormulario('form-cvlac', 'aviso-cvlac', async () => {
  await ponerJSON(`/productos/${$('cv-producto').value}/cvlac`, {
    fecha_cvlac: $('cv-fecha').value, nombre_evidencia: $('cv-nombre').value, enlace_evidencia: $('cv-enlace').value,
  });

  // Actualiza la informacion para que el producto ya no aparezca como pendiente.
  await cargarProductos();

  return 'Listo: tu producto quedó marcado como cargado en el CvLAC.';
});
