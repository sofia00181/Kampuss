// server.js - arranque de Kampuss
// express es el programa que recibe las peticiones del navegador y las responde
import express from 'express';
// dotenv lee el archivo .env (clave secreta, datos de la base) y los deja disponibles en process.env
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
// query habla con la base de datos
import { query } from './db.js';
// Cada router agrupa las rutas de un tema (roles, login, usuarios, etc.); cada archivo esta en la carpeta routes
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
// enviarAvisosCvlac manda los correos de productos pendientes en el CvLAC
import { enviarAvisosCvlac } from './avisos.js';

// Carga el .env (quiet: true evita mensajes de aviso en la consola)
dotenv.config({ quiet: true });
// __dirname es la carpeta donde esta este archivo (en este tipo de modulos hay que calcularla)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// app es el servidor; PORT es el puerto: el del .env o, si no hay, el 4000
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

// Aqui se conecta cada router con su direccion: todo lo que empiece por /api/auth lo atiende authRouter, y asi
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
    // Pide a la base que haga la limpieza; borrados es el numero de tokens eliminados
    const { rows } = await query('SELECT limpiar_tokens() AS borrados');
    // Solo avisa en la consola si realmente borro alguno
    if (rows[0].borrados > 0) console.log(`Tokens vencidos borrados: ${rows[0].borrados}`);
  } catch (e) {
    // Si falla, solo se anota en la consola: el servidor sigue funcionando
    console.error('No se pudo limpiar los tokens:', e.message);
  }
}

// Avisos por correo de productos pendientes en el CvLAC (se calculan en avisos.js).
async function correrAvisos() {
  try {
    // n es el numero de correos enviados
    const n = await enviarAvisosCvlac();
    if (n > 0) console.log(`Avisos de CvLAC enviados: ${n}`);
  } catch (e) {
    // Si falla, solo se anota en la consola: el servidor sigue funcionando
    console.error('No se pudieron enviar los avisos:', e.message);
  }
}

// Enciende el servidor y se queda esperando peticiones en el puerto elegido
app.listen(PORT, () => {
  console.log(`Kampuss corriendo en http://localhost:${PORT}`);
  limpiarTokens(); // una vez al encender
  setInterval(limpiarTokens, 6 * 60 * 60 * 1000); // y luego cada 6 horas
  correrAvisos(); // una vez al encender
  setInterval(correrAvisos, 24 * 60 * 60 * 1000); // y luego cada 24 horas
});