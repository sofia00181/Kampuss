// probar_avisos.js - corre los avisos una vez, a mano: node probar_avisos.js
// Sirve para probar sin esperar al reloj del servidor.
import dotenv from 'dotenv';
import pool from './db.js';
import { enviarAvisosCvlac } from './avisos.js';

// Carga el .env (SMTP y base de datos)
dotenv.config({ quiet: true });
const n = await enviarAvisosCvlac();
console.log(`Correos enviados: ${n}`);
// Cierra la conexion para que el programa termine
await pool.end();