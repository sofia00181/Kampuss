// avisos.js - avisa por correo a quien tiene productos pendientes de cargar a su CvLAC.
// query habla con la base de datos; enviarCorreo manda el correo (o lo escribe en la consola si no hay SMTP)
import { query } from './db.js';
import { enviarCorreo } from './correo.js';

// Cada cuantos dias se le repite el aviso a la misma persona por el mismo producto
const DIAS_ENTRE_AVISOS = 7;

// Busca los pendientes, manda un correo por persona y anota la fecha del aviso. Devuelve cuantos correos envio.
export async function enviarAvisosCvlac() {
  // Misma regla de la alerta de la pantalla Productos: autor activo, sin CvLAC y con mas de 15 dias.
  // Ademas se excluyen los avisados hace menos de 7 dias.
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
  // Agrupa los productos por persona: cada persona recibe UN solo correo con su lista
  const porPersona = new Map();
  for (const f of rows) {
    if (!porPersona.has(f.usuario_id)) porPersona.set(f.usuario_id, { nombre: f.nombre, email: f.email, items: [] });
    porPersona.get(f.usuario_id).items.push(f);
  }
  let enviados = 0;
  for (const persona of porPersona.values()) {
    // Una linea por producto: "- Titulo (hace 20 dias)"
    const lista = persona.items.map((i) => `- ${i.titulo} (hace ${i.dias} dias)`).join('\n');
    try {
      await enviarCorreo({
        para: persona.email,
        asunto: 'Kampuss: tienes productos pendientes en tu CvLAC',
        texto: `Hola ${persona.nombre},\n\nEstos productos aun no los marcas como cargados en tu CvLAC:\n${lista}\n\nEntra a Kampuss, abre Productos y marca el CvLAC con su evidencia.`,
      });
      // Solo si el correo salio bien se anota la fecha: si falla, se reintenta en la proxima ronda
      const ids = persona.items.map((i) => i.autor_id);
      await query('UPDATE producto_autor SET ultimo_aviso = now() WHERE id = ANY($1::int[])', [ids]);
      enviados++;
    } catch (e) {
      // Un correo que falla no detiene a los demas
      console.error(`No se pudo avisar a ${persona.email}:`, e.message);
    }
  }
  return enviados;
}