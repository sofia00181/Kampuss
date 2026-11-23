// db.js - conexion a PostgreSQL
import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });

const { Pool } = pg;

// Un "pool" es un grupo de conexiones listas para usarse.
// DATABASE_URL viene del archivo .env (no se sube a GitHub).
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Siempre se usan consultas parametrizadas ($1, $2...) para evitar inyeccion SQL.
export async function query(text, params) {
  return pool.query(text, params);
}

export default pool;