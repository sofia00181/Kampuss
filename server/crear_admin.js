// Crea el PRIMER administrador de Kampuss. Se corre una sola vez: node crear_admin.js
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcryptjs';
import pool from './db.js';

// 1. Si ya hay un administrador, no se crea otro por aqui.
const { rows: existentes } = await pool.query(
  `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'administrador' LIMIT 1`
);
if (existentes.length > 0) {
  console.log('Ya existe un administrador. No se crea otro.');
  await pool.end();
  process.exit(0);
}

// 2. Se piden los datos en el terminal.
const rl = readline.createInterface({ input, output });
const nombre = (await rl.question('Nombre: ')).trim();
const apellido = (await rl.question('Apellido: ')).trim();
const email = (await rl.question('Correo: ')).trim().toLowerCase();
const clave = await rl.question('Clave (minimo 8 caracteres): ');
rl.close();

if (clave.length < 8) {
  console.log('La clave es muy corta. Vuelve a correr el comando.');
  await pool.end();
  process.exit(1);
}

// 3. La clave se cifra (hash) antes de guardarla. Nunca se guarda tal cual.
const hash = await bcrypt.hash(clave, 10);

try {
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id)
     SELECT $1, $2, $3, $4, id FROM rol WHERE nombre = 'administrador'
     RETURNING id, email`,
    [nombre, apellido, email, hash]
  );
  console.log('Administrador creado:', rows[0]);
} catch (e) {
  console.log('No se pudo crear:', e.message);
}
await pool.end();