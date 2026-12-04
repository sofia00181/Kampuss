
// db.js - Configura la conexion entre Kampuss y PostgreSQL.

// Importa las herramientas necesarias para trabajar con PostgreSQL.
import pg from 'pg';
import dotenv from 'dotenv';

// Carga las variables de configuracion guardadas en el archivo .env.
dotenv.config({ quiet: true });

// Extrae Pool de la libreria pg para administrar las conexiones.
const { Pool } = pg;

// Crea un grupo de conexiones para que el sistema pueda comunicarse
// con la base de datos sin tener que abrir una conexion nueva cada vez.
const pool = new Pool({
  // Toma la direccion de la base de datos desde el archivo .env.
  connectionString: process.env.DATABASE_URL,

  // Si DB_SSL esta configurado como 'true', utiliza una conexion cifrada.
  // Esto es util cuando la base de datos esta alojada en un servidor externo.
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Permite ejecutar consultas SQL desde otros archivos.
// Recibe la consulta y los valores que se necesitan para completarla.
export async function query(text, params) {
  return pool.query(text, params);
}

// Tambien exporta el pool para los archivos que necesitan
// administrar varias consultas, por ejemplo, mediante transacciones.
export default pool;
