// server.js - arranque de Kampuss
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { query } from './db.js';
import rolesRouter from './routes/roles.js';
import authRouter from './routes/auth.js';
import usuariosRouter from './routes/usuarios.js';
import lineasRouter from './routes/lineas.js';
import gruposRouter from './routes/grupos.js';
import semillerosRouter from './routes/semilleros.js';
import espaciosRouter from './routes/espacios.js';
import proyectosRouter from './routes/proyectos.js';
import productosRouter from './routes/productos.js';
import perfilRouter from './routes/perfil.js';
import evidenciasRouter from './routes/evidencias.js';
import bitacoraRouter from './routes/bitacora.js';
import resumenRouter from './routes/resumen.js';

dotenv.config({ quiet: true });
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 4000;

// Permite leer JSON en las peticiones (lo usamos en el login)
app.use(express.json());

// La interfaz (HTML, CSS, JS) vive en la carpeta public y este mismo servidor la entrega
app.use(express.static(path.join(__dirname, '..', 'public')));

// Las librerias instaladas con npm (letras, iconos y graficas) se entregan desde este mismo servidor,
// asi la pagina funciona sin internet. Solo se publican las carpetas que hacen falta.
app.use('/vendor/fuentes', express.static(path.join(__dirname, 'node_modules', '@fontsource')));
app.use('/vendor/iconos', express.static(path.join(__dirname, 'node_modules', 'lucide-static', 'icons')));
app.use('/vendor/chartjs', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist')));

app.use('/api/roles', rolesRouter);
app.use('/api/auth', authRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/lineas', lineasRouter);
app.use('/api/espacios', espaciosRouter);
app.use('/api/grupos', gruposRouter);
app.use('/api/semilleros', semillerosRouter);
app.use('/api/proyectos', proyectosRouter);
app.use('/api/productos', productosRouter);
app.use('/api/perfil', perfilRouter);
app.use('/api/evidencias', evidenciasRouter);
app.use('/api/bitacora', bitacoraRouter);
app.use('/api/resumen', resumenRouter);

// Prueba rapida de que el servidor esta vivo
app.get('/ping', (req, res) => res.json({ ok: true }));

// Limpieza de tokens de recuperacion vencidos o usados (nota 3 del profe).
// limpiar_tokens() es una funcion de la base de datos: borra esos tokens y devuelve cuantos borro.
// Es la unica excepcion a "nada se borra": un token vencido no es informacion del negocio.
async function limpiarTokens() {
  try {
    const { rows } = await query('SELECT limpiar_tokens() AS borrados');
    if (rows[0].borrados > 0) console.log(`Tokens vencidos borrados: ${rows[0].borrados}`);
  } catch (e) {
    console.error('No se pudo limpiar los tokens:', e.message);
  }
}

app.listen(PORT, () => {
  console.log(`Kampuss corriendo en http://localhost:${PORT}`);
  limpiarTokens(); // una vez al encender
  setInterval(limpiarTokens, 6 * 60 * 60 * 1000); // y luego cada 6 horas
});