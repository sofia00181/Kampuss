// productos.js - productos del espacio activo: registrar, agregar autores, marcar CvLAC.
let productosCargados = [];

async function cargarProductos() {
  const [semilleros, tipologias, productos] = await Promise.all([api('/semilleros'), api('/productos/tipologias'), api('/productos')]);
  productosCargados = productos;
  opciones('pr-semillero', semilleros, 'id', 'nombre');
  opciones('pr-tipologia', tipologias, 'id', (t) => `${t.numeral} ${t.nombre}`, 'Elige el tipo de producto');
  opciones('au-producto', productos.filter((p) => p.lo_cree || esAdmin()), 'id', 'titulo');
  opciones('cv-producto', productos.filter((p) => p.soy_autor && !p.mi_cvlac), 'id', 'titulo');
  await cargarCandidatosAutor();
  const filas = productos.map((p) => ({ ...p, alerta_txt: p.alerta ? 'Falta CvLAC (más de 15 días)' : '-' }));
  tabla('tabla-productos', filas, [
    ['Producto', 'titulo'], ['Tipo', 'tipo'], ['Semillero', 'semillero'],
    ['Fecha', 'fecha_producto'], ['Autores', 'autores'], ['Alerta', 'alerta_txt'],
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
$('au-producto').addEventListener('change', () => cargarCandidatosAutor().catch((e) => alert(e.message)));

conectarFormulario('form-producto', 'aviso-producto', async () => {
  const p = await enviarJSON('/productos', {
    titulo: $('pr-titulo').value, semillero_id: Number($('pr-semillero').value),
    tipologia_id: Number($('pr-tipologia').value), fecha_producto: $('pr-fecha').value,
    enlace_producto: $('pr-enlace').value, doi: $('pr-doi').value, issn: $('pr-issn').value, resumen: $('pr-resumen').value,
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
  await ponerJSON(`/productos/${$('cv-producto').value}/cvlac`, {
    fecha_cvlac: $('cv-fecha').value, nombre_evidencia: $('cv-nombre').value, enlace_evidencia: $('cv-enlace').value,
  });
  await cargarProductos();
  return 'Listo: tu producto quedó marcado como cargado en el CvLAC.';
});