// probar_avisos.js - Permite ejecutar manualmente el envío de avisos de CvLAC.
// Se puede ejecutar desde la terminal con: node probar_avisos.js.

// Se importan las herramientas necesarias para cargar la configuración,
// conectarse a la base de datos y ejecutar el envío de avisos.
import dotenv from 'dotenv';
import pool from './db.js';
import { enviarAvisosCvlac } from './avisos.js';

// Carga las variables de configuración del archivo .env,
// necesarias para el correo y la conexión con la base de datos.
dotenv.config({ quiet: true });

// Ejecuta el proceso de envío de avisos y guarda
// la cantidad de correos que se enviaron.
const n = await enviarAvisosCvlac();

// Muestra en la terminal el total de correos enviados.
console.log(`Correos enviados: ${n}`);

// Cierra el grupo de conexiones con PostgreSQL
// para que el programa pueda finalizar correctamente.
await pool.end();