// db.js - conexion a PostgreSQL
import pg from 'pg';
import dotenv from 'dotenv';
// Lee el archivo .env y deja sus datos disponibles en process.env
dotenv.config({ quiet: true });

const { Pool } = pg;

// Un "pool" es un grupo de conexiones listas para usarse.
// DATABASE_URL viene del archivo .env (no se sube a GitHub).
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Si DB_SSL es 'true' (por ejemplo en un servidor en la nube) la conexion va cifrada
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Siempre se usan consultas parametrizadas ($1, $2...) para evitar inyeccion SQL.
// query(texto, lista) manda una consulta SQL a la base de datos y devuelve su resultado.
export async function query(text, params) {
  return pool.query(text, params);
}

// pool se exporta aparte para los archivos que necesitan varias consultas seguidas (transacciones)
export default pool;