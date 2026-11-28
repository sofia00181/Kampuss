// correo.js - envia correos desde Kampuss (recuperar clave y avisos de CvLAC).
// nodemailer es la libreria que habla con el servidor de correo (SMTP)
import nodemailer from 'nodemailer';

// El transporte es la "conexion" al correo; se crea una sola vez, la primera que se necesita
let transporte = null;

// Devuelve el transporte, o null si en el .env no hay datos de correo (modo prueba).
// Las variables se leen aqui adentro (y no arriba) para que dotenv ya haya cargado el .env
function obtenerTransporte() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporte) {
    const puerto = Number(process.env.SMTP_PORT) || 587;
    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: puerto,
      secure: puerto === 465, // el puerto 465 usa conexion segura directa; el 587 la activa solo
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporte;
}

// Envia un correo de texto. Uso: await enviarCorreo({ para, asunto, texto })
// Si no hay datos de correo, NO envia nada: lo escribe en la consola del servidor (correo simulado)
export async function enviarCorreo({ para, asunto, texto }) {
  const t = obtenerTransporte();
  if (!t) {
    console.log(`\n[CORREO SIMULADO] Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return { simulado: true };
  }
  // from es quien aparece como remitente; si no se define CORREO_DE, se usa el mismo usuario del correo
  await t.sendMail({ from: process.env.CORREO_DE || process.env.SMTP_USER, to: para, subject: asunto, text: texto });
  return { simulado: false };
}