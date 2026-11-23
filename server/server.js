// server.js - arranque de Kampuss
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import rolesRouter from './routes/roles.js';
import authRouter from './routes/auth.js';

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

// Prueba rapida de que el servidor esta vivo
app.get('/ping', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Kampuss corriendo en http://localhost:${PORT}`);
});