
// crear_admin.js - Permite crear la primera cuenta de administrador de Kampuss.
// Se ejecuta desde la terminal con: node crear_admin.js

// Permite hacer preguntas en la terminal y recibir las respuestas.
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

// bcrypt permite proteger las contraseñas antes de guardarlas en la base de datos.
import bcrypt from 'bcryptjs';

// Importa la conexion con la base de datos.
import pool from './db.js';

// 1. Primero revisa si ya existe una cuenta con el rol de administrador.
const { rows: existentes } = await pool.query(
  `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'administrador' LIMIT 1`
);

if (existentes.length > 0) {
  console.log('Ya existe un administrador. No se crea otro.');

  // Cierra la conexion y termina el programa porque ya existe un administrador.
  await pool.end();
  process.exit(0);
}

// 2. Solicita los datos de la persona que sera administradora.
const rl = readline.createInterface({ input, output });

const nombre = (await rl.question('Nombre: ')).trim();
const apellido = (await rl.question('Apellido: ')).trim();
const email = (await rl.question('Correo: ')).trim().toLowerCase();
const clave = await rl.question('Clave (minimo 8 caracteres): ');

rl.close();

// Comprueba que la contraseña tenga al menos 8 caracteres.
if (clave.length < 8) {
  console.log('La clave es muy corta. Vuelve a correr el comando.');

  await pool.end();
  process.exit(1);
}

// 3. Convierte la contraseña en un hash antes de guardarla.
// El numero 10 indica el costo utilizado por bcrypt para generar el hash.
const hash = await bcrypt.hash(clave, 10);

try {
  // Crea la cuenta y le asigna el rol de administrador.
  // El rol se busca directamente en la tabla rol.
  const { rows } = await pool.query(
    `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id)
     SELECT $1, $2, $3, $4, id FROM rol WHERE nombre = 'administrador'
     RETURNING id, email`,
    [nombre, apellido, email, hash]
  );

  console.log('Administrador creado:', rows[0]);

} catch (e) {
  // Muestra el error si no se pudo crear la cuenta.
  // Puede ocurrir, por ejemplo, si el correo ya está registrado.
  console.log('No se pudo crear:', e.message);
}

// Cierra la conexion con la base de datos al terminar.
await pool.end();
