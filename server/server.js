// server.js - Archivo principal que inicia el servidor de Kampuss.

// Express permite crear el servidor y recibir las peticiones que llegan desde el navegador.
import express from 'express';

// dotenv permite cargar las variables de configuración del archivo .env.
import dotenv from 'dotenv';

import path from 'path';
import { fileURLToPath } from 'url';

// Importa la función que permite ejecutar consultas en PostgreSQL.
import { query } from './db.js';

// Importa los routers que organizan las rutas de cada módulo de Kampuss.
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

// Importa la función encargada de enviar los avisos de CvLAC por correo.
import { enviarAvisosCvlac } from './avisos.js';

// Carga las variables de configuración del archivo .env.
// quiet: true evita mostrar mensajes de aviso en la consola.
dotenv.config({ quiet: true });

// Obtiene la ubicación de la carpeta donde se encuentra este archivo.
// Se calcula porque estamos trabajando con módulos de JavaScript.
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Crea la aplicación de Express y define el puerto donde funcionará el servidor.
// Si no hay un puerto configurado en .env, utiliza el 4000.
const app = express();
const PORT = process.env.PORT || 4000;

// Permite que el servidor reciba y procese información enviada en formato JSON.
app.use(express.json());

// Permite entregar los archivos de la interfaz, como HTML, CSS y JavaScript,
// que se encuentran en la carpeta public.
app.use(express.static(path.join(__dirname, '..', 'public')));

// Publica las librerías instaladas con npm que necesita la interfaz.
// De esta manera, el navegador puede acceder a ellas desde el mismo servidor.
app.use('/vendor/fuentes', express.static(path.join(__dirname, 'node_modules', '@fontsource')));
app.use('/vendor/iconos', express.static(path.join(__dirname, 'node_modules', 'lucide-static', 'icons')));
app.use('/vendor/chartjs', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist')));

// Conecta cada grupo de rutas con su dirección dentro de la API.
// Cada router se encarga de atender las solicitudes de su respectivo módulo.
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

// Crea una ruta sencilla para comprobar que el servidor está funcionando.
app.get('/ping', (req, res) => res.json({ ok: true }));

// Limpia los tokens de recuperación que ya vencieron o fueron utilizados.
// Esta tarea se realiza mediante una función definida en PostgreSQL.
async function limpiarTokens() {
  try {
    // Ejecuta la función de limpieza en la base de datos
    // y obtiene la cantidad de tokens que fueron eliminados.
    const { rows } = await query('SELECT limpiar_tokens() AS borrados');

    // Muestra un mensaje en la consola únicamente si se eliminó algún token.
    if (rows[0].borrados > 0) console.log(`Tokens vencidos borrados: ${rows[0].borrados}`);
  } catch (e) {
    // Si ocurre un problema durante la limpieza, lo registra en la consola.
    // El servidor continúa funcionando.
    console.error('No se pudo limpiar los tokens:', e.message);
  }
}

// Ejecuta el proceso de envío de avisos por correo sobre productos pendientes de CvLAC.
async function correrAvisos() {
  try {
    // Ejecuta el envío de avisos y obtiene la cantidad de correos enviados.
    const n = await enviarAvisosCvlac();

    // Informa en la consola si se enviaron correos.
    if (n > 0) console.log(`Avisos de CvLAC enviados: ${n}`);
  } catch (e) {
    // Si ocurre un problema con el envío, lo registra en la consola.
    // Esto evita que el error interrumpa el funcionamiento del servidor.
    console.error('No se pudieron enviar los avisos:', e.message);
  }
}

// Inicia el servidor y lo deja disponible para recibir solicitudes.
app.listen(PORT, () => {
  console.log(`Kampuss corriendo en http://localhost:${PORT}`);

  // Ejecuta la limpieza de tokens una vez cuando inicia el servidor.
  limpiarTokens();

  // Programa nuevas limpiezas cada 6 horas.
  setInterval(limpiarTokens, 6 * 60 * 60 * 1000);

  // Ejecuta el envío de avisos de CvLAC una vez cuando inicia el servidor.
  correrAvisos();

  // Programa el envío de nuevos avisos cada 24 horas.
  setInterval(correrAvisos, 24 * 60 * 60 * 1000);
});