
// avisos.js - envia recordatorios a los investigadores que tienen productos pendientes en su CvLAC.
// Utiliza la base de datos para buscar los pendientes y el servicio de correo para enviar los avisos.

import { query } from './db.js';
import { enviarCorreo } from './correo.js';

// Define cada cuantos dias se puede volver a enviar un aviso por el mismo producto.
const DIAS_ENTRE_AVISOS = 7;

// Busca los productos pendientes y envia un correo a cada persona.
export async function enviarAvisosCvlac() {
  // Consulta los productos que llevan mas de 15 dias sin registrarse en el CvLAC.
  // Solo tiene en cuenta autores, productos y usuarios que siguen activos.
  // Tambien evita enviar otro aviso si la persona recibio uno hace menos de 7 dias.
  const { rows } = await query(
    `SELECT pa.id AS autor_id, u.id AS usuario_id, u.nombre, u.email,
            p.titulo, (CURRENT_DATE - p.fecha_producto)::int AS dias
       FROM producto_autor pa
       JOIN producto_investigacion p ON p.id = pa.producto_id
       JOIN usuario u ON u.id = pa.usuario_id
      WHERE pa.activo AND p.activo AND u.activo
        AND NOT pa.registrado_cvlac
        AND (CURRENT_DATE - p.fecha_producto) > 15
        AND (pa.ultimo_aviso IS NULL OR pa.ultimo_aviso < now() - make_interval(days => $1))
      ORDER BY u.id, p.fecha_producto`,
    [DIAS_ENTRE_AVISOS]
  );

  // Agrupa los productos pendientes para que cada persona reciba un solo correo.
  const porPersona = new Map();

  for (const f of rows) {
    // Si la persona todavia no esta en la lista, la agrega con sus datos.
    if (!porPersona.has(f.usuario_id)) {
      porPersona.set(f.usuario_id, {
        nombre: f.nombre,
        email: f.email,
        items: []
      });
    }

    // Agrega el producto pendiente a la lista de esa persona.
    porPersona.get(f.usuario_id).items.push(f);
  }

  // Lleva la cuenta de los correos que se enviaron correctamente.
  let enviados = 0;

  // Recorre las personas que tienen productos pendientes.
  for (const persona of porPersona.values()) {
    // Prepara una lista con el titulo de cada producto y los dias que lleva pendiente.
    const lista = persona.items
      .map((i) => `- ${i.titulo} (hace ${i.dias} dias)`)
      .join('\n');

    try {
      // Envia un correo con el recordatorio y los productos pendientes de esa persona.
      await enviarCorreo({
        para: persona.email,
        asunto: 'Kampuss: tienes productos pendientes en tu CvLAC',
        texto: `Hola ${persona.nombre},\n\nEstos productos aun no los marcas como cargados en tu CvLAC:\n${lista}\n\nEntra a Kampuss, abre Productos y marca el CvLAC con su evidencia.`,
      });

      // Actualiza la fecha del ultimo aviso de los productos incluidos en el correo.
      // Esto evita repetir el mismo recordatorio antes de que pasen 7 dias.
      const ids = persona.items.map((i) => i.autor_id);

      await query(
        'UPDATE producto_autor SET ultimo_aviso = now() WHERE id = ANY($1::int[])',
        [ids]
      );

      // Cuenta el correo cuando el envio y la actualizacion terminan correctamente.
      enviados++;
    } catch (e) {
      // Si falla el envio o la actualizacion, muestra el error y continua con las demas personas.
      console.error(`No se pudo avisar a ${persona.email}:`, e.message);
    }
  }

  // Devuelve la cantidad de correos procesados correctamente.
  return enviados;
}
