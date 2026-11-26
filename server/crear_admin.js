// Crea el PRIMER administrador de Kampuss. Se corre una sola vez: node crear_admin.js
// readline permite hacer preguntas en la terminal y leer lo que la persona escribe
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
// bcrypt convierte la clave en un texto cifrado (hash): la clave real nunca se guarda
import bcrypt from 'bcryptjs';
// pool es la conexion a la base de datos
import pool from './db.js';

// 1. Si ya hay un administrador, no se crea otro por aqui.
const { rows: existentes } = await pool.query(
  `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'administrador' LIMIT 1`
);
if (existentes.length > 0) {
  console.log('Ya existe un administrador. No se crea otro.');
  // Cierra la conexion a la base y termina el programa (0 = sin errores)
  await pool.end();
  process.exit(0);
}

// 2. Se piden los datos en el terminal.
// trim quita espacios sobrantes; el correo se guarda en minusculas
const rl = readline.createInterface({ input, output });
const nombre = (await rl.question('Nombre: ')).trim();
const apellido = (await rl.question('Apellido: ')).trim();
const email = (await rl.question('Correo: ')).trim().toLowerCase();
const clave = await rl.question('Clave (minimo 8 caracteres): ');
rl.close();

// La clave debe tener minimo 8 caracteres
if (clave.length < 8) {
  console.log('La clave es muy corta. Vuelve a correr el comando.');
  await pool.end();
  // 1 = termino con error
  process.exit(1);
}

// 3. La clave se cifra (hash) antes de guardarla. Nunca se guarda tal cual.
// El 10 es que tan fuerte es el cifrado
const hash = await bcrypt.hash(clave, 10);

try {
  // Guarda la cuenta; el rol "administrador" se busca por su nombre en la tabla rol
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id)
     SELECT $1, $2, $3, $4, id FROM rol WHERE nombre = 'administrador'
     RETURNING id, email`,
    [nombre, apellido, email, hash]
  );
  console.log('Administrador creado:', rows[0]);
} catch (e) {
  // Por ejemplo, si el correo ya existe
  console.log('No se pudo crear:', e.message);
}
// Cierra la conexion para que el programa termine
await pool.end();