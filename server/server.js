// server.js - arranque de Kampuss
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import rolesRouter from './routes/roles.js';
import authRouter from './routes/auth.js';
import usuariosRouter from './routes/usuarios.js';
import lineasRouter from './routes/lineas.js';
import gruposRouter from './routes/grupos.js';
import semillerosRouter from './routes/semilleros.js';
import proyectosRouter from './routes/proyectos.js';
import productosRouter from './routes/productos.js';

dotenv.config({ quiet: true });
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 4000;

// Permite leer JSON en las peticiones (lo usamos en el login)
app.use(express.json());

// La interfaz (HTML, CSS, JS) vive en la carpeta public y este mismo servidor la entrega
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/roles', rolesRouter);
app.use('/api/auth', authRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/lineas', lineasRouter);
app.use('/api/grupos', gruposRouter);
app.use('/api/semilleros', semillerosRouter);
app.use('/api/proyectos', proyectosRouter);
app.use('/api/productos', productosRouter);

// Prueba rapida de que el servidor esta vivo
app.get('/ping', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Kampuss corriendo en http://localhost:${PORT}`);
});