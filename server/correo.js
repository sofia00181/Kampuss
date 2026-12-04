
// correo.js - Se encarga de enviar correos desde Kampuss.

// Nodemailer permite conectar la plataforma con un servidor de correo.
import nodemailer from 'nodemailer';

// Guarda la conexion al servidor de correo para no tener que crearla cada vez.
let transporte = null;

// Prepara la conexion para enviar correos.
// Si no hay datos SMTP en el archivo .env, devuelve null.
function obtenerTransporte() {
  if (!process.env.SMTP_HOST) return null;

  // Si todavia no existe una conexion, la crea con los datos del .env.
  if (!transporte) {
    const puerto = Number(process.env.SMTP_PORT) || 587;

    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: puerto,
      secure: puerto === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      },
    });
  }

  return transporte;
}

// Envia un correo indicando el destinatario, el asunto y el contenido.
// Si no hay configuracion de correo, muestra el mensaje en la consola
// para poder probar esta funcion sin enviar un correo real.
export async function enviarCorreo({ para, asunto, texto }) {
  const t = obtenerTransporte();

  if (!t) {
    console.log(`\n[CORREO SIMULADO] Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return { simulado: true };
  }

  // Define quien envia el correo. Si no hay un remitente configurado,
  // utiliza la misma cuenta que se usa para conectarse al servidor.
  await t.sendMail({
    from: process.env.CORREO_DE || process.env.SMTP_USER,
    to: para,
    subject: asunto,
    text: texto
  });

  return { simulado: false };
}

