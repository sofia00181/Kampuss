// productos.js - productos del espacio activo: registrar, agregar autores, marcar CvLAC.

// Guarda los productos que llegaron del servidor para usarlos al elegir autores
let productosCargados = [];
// Guarda los proyectos del espacio para ofrecer solo los del semillero elegido
let proyectosCargados = [];

// Carga la tabla de productos y llena las listas de los tres formularios.
async function cargarProductos() {
  const [semilleros, tipologias, productos, proyectos] = await Promise.all([api('/semilleros'), api('/productos/tipologias'), api('/productos'), api('/proyectos')]);
  productosCargados = productos;
  proyectosCargados = proyectos;
  // Lista de semilleros y de tipos de producto para el formulario "Registrar un producto"
  opciones('pr-semillero', semilleros, 'id', 'nombre');
  opciones('pr-tipologia', tipologias, 'id', (t) => `${t.numeral} ${t.nombre}`, 'Elige el tipo de producto');
  cargarProyectosDelSemillero();
  // Solo se puede agregar autores a un producto que yo cree (o si soy administradora)
  opciones('au-producto', productos.filter((p) => p.lo_cree || esAdmin()), 'id', 'titulo');
  // Solo puedo marcar como cargado en mi CvLAC un producto donde soy autora y que aun no he marcado
  opciones('cv-producto', productos.filter((p) => p.soy_autor && !p.mi_cvlac), 'id', 'titulo');
  await cargarCandidatosAutor();
  // Agrega una columna de texto con la alerta (mas de 15 dias sin cargar en el CvLAC)
  const filas = productos.map((p) => ({ ...p, alerta_txt: p.alerta ? 'Falta CvLAC (más de 15 días)' : '-' }));
  tabla('tabla-productos', filas, [
    ['Producto', 'titulo'], ['Tipo', 'tipo'], ['Semillero', 'semillero'], ['Proyecto', 'proyecto'],
    ['Fecha', 'fecha_producto'], ['Enlace', 'enlace_producto'], ['Autores', 'autores'], ['Alerta', 'alerta_txt'],
  ]);
}
// Registra la funcion para que corra al abrir la pestana "Productos"
secciones.productos = cargarProductos;

// Llena la lista de proyectos con los que estan asignados al semillero elegido en el formulario.
function cargarProyectosDelSemillero() {
  const semilleroId = Number($('pr-semillero').value);
  const delSemillero = proyectosCargados.filter((p) => (p.semillero_ids ?? []).includes(semilleroId));
  opciones('pr-proyecto', delSemillero, 'id', 'nombre', 'Sin proyecto');
}
// Cuando cambio el semillero, cambian los proyectos que se ofrecen
$('pr-semillero').addEventListener('change', cargarProyectosDelSemillero);

// Los posibles autores son los integrantes del semillero del producto elegido.
async function cargarCandidatosAutor() {
  const producto = productosCargados.find((p) => String(p.id) === $('au-producto').value);
  // Si no hay producto elegido, la lista de autores queda vacia
  if (!producto) return opciones('au-usuario', [], 'id', 'nombre');
  const integrantes = await api(`/semilleros/${producto.semillero_id}/integrantes`);
  opciones('au-usuario', integrantes, 'id', (u) => `${u.nombre} ${u.apellido}`);
}
// Cuando cambio el producto elegido, se actualiza la lista de posibles autores
$('au-producto').addEventListener('change', () => cargarCandidatosAutor().catch((e) => alert(e.message)));

// Formulario "Registrar un producto": manda todos los datos al servidor
conectarFormulario('form-producto', 'aviso-producto', async () => {
  const p = await enviarJSON('/productos', {
    titulo: $('pr-titulo').value, semillero_id: Number($('pr-semillero').value),
    tipologia_id: Number($('pr-tipologia').value), fecha_producto: $('pr-fecha').value,
    proyecto_id: $('pr-proyecto').value ? Number($('pr-proyecto').value) : null,
    enlace_producto: $('pr-enlace').value, doi: $('pr-doi').value, issn: $('pr-issn').value, resumen: $('pr-resumen').value,
  });
  await cargarProductos();
  return `Producto registrado: ${p.titulo}.`;
});
// Formulario "Agregar un autor": suma una persona como autora de un producto
conectarFormulario('form-autor', 'aviso-autor', async () => {
  await enviarJSON(`/productos/${$('au-producto').value}/autores`, { usuario_id: Number($('au-usuario').value) });
  await cargarProductos();
  return 'Autor agregado.';
});
// Formulario "Ya lo cargué en mi CvLAC": guarda la fecha y la evidencia de que lo subi
conectarFormulario('form-cvlac', 'aviso-cvlac', async () => {
  await ponerJSON(`/productos/${$('cv-producto').value}/cvlac`, {
    fecha_cvlac: $('cv-fecha').value, nombre_evidencia: $('cv-nombre').value, enlace_evidencia: $('cv-enlace').value,
  });
  await cargarProductos();
  return 'Listo: tu producto quedó marcado como cargado en el CvLAC.';
});