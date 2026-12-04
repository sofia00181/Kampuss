// auth.js - maneja el inicio de sesion, el registro y la recuperacion de claves.
// Router organiza las rutas, bcrypt trabaja con las claves y jwt maneja los tokens de sesion.

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
// crypto permite generar tokens aleatorios y crear una huella para guardarlos de forma segura.
import crypto from 'node:crypto';
// pool permite trabajar con una conexion propia y query sirve para hacer consultas a la base de datos.
import pool, { query } from '../db.js';
import { requiereLogin } from '../middleware/auth.js';
import { registrar } from '../bitacora.js';
// Envia los correos de recuperacion de clave.
import { enviarCorreo } from '../correo.js';

const router = Router();

// Crea el token de sesion de la persona. Su duracion es de 8 horas.
function emitirToken(u) {
  // Guarda el id, el rol y el nivel de la persona, y firma el token con la clave del archivo .env.
  return jwt.sign({ id: u.id, rol: u.rol, nivel: u.nivel }, process.env.JWT_SECRET, { expiresIn: '8h' });
}

// POST /api/auth/login  { "email": "...", "clave": "..." }
router.post('/login', async (req, res) => {
  // Obtiene el correo y la clave que envio la persona.
  const { email, clave } = req.body ?? {};

  // Comprueba que los dos datos esten completos.
  if (!email || !clave) {
    return res.status(400).json({ error: 'Falta el correo o la clave.' });
  }

  try {
    // Busca la cuenta activa con ese correo y obtiene tambien su rol y nivel.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, u.password_hash, r.nombre AS rol, r.nivel
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.email = $1 AND u.activo`,
      [String(email).trim().toLowerCase()]
    );

    // Guarda los datos de la cuenta encontrada.
    const u = rows[0];

    // Compara la clave escrita con la que esta guardada en la base de datos.
    // Se usa el mismo mensaje si el correo no existe o si la clave es incorrecta.
    const ok = u && (await bcrypt.compare(String(clave), u.password_hash));

    // Si los datos no coinciden, no permite iniciar sesion.
    if (!ok) return res.status(401).json({ error: 'Correo o clave incorrectos.' });

    // Si todo esta correcto, crea el token y devuelve los datos basicos de la persona.
    const token = emitirToken(u);
    res.json({
      token,
      usuario: { id: u.id, nombre: u.nombre, apellido: u.apellido, email: u.email, rol: u.rol },
    });
  } catch (e) {
    // Muestra el error en la consola si ocurre algun problema durante el inicio de sesion.
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});


// POST /api/auth/registro  { nombre, apellido, email, clave }
// Permite que una persona cree su cuenta con el rol de estudiante.
// Despues puede crear un grupo o semillero, o unirse a uno existente mediante un codigo.
router.post('/registro', async (req, res) => {
  // Obtiene los datos que se enviaron para crear la cuenta.
  const { nombre, apellido, email, clave } = req.body ?? {};

  // Organiza el correo para guardarlo sin espacios y en minusculas.
  const correo = String(email ?? '').trim().toLowerCase();

  // Comprueba que el nombre, el apellido y el correo tengan datos validos.
  if (!String(nombre ?? '').trim() || !String(apellido ?? '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    return res.status(400).json({ error: 'Escribe tu nombre, apellido y un correo valido.' });
  }

  // Verifica que la clave tenga al menos 8 caracteres.
  if (String(clave ?? '').length < 8) {
    return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });
  }

  try {
    // Cifra la clave antes de guardarla en la base de datos.
    const hash = await bcrypt.hash(String(clave), 10);

    // Registra la nueva cuenta y le asigna el rol de estudiante.
    const { rows } = await query(
      `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id)
       SELECT $1, $2, $3, $4, id FROM rol WHERE nombre = 'estudiante'
       RETURNING id, nombre, apellido, email`,
      [String(nombre).trim(), String(apellido).trim(), correo, hash]
    );

    // Organiza los datos de la persona que acaba de registrarse.
    const u = rows[0];
    const usuario = { ...u, rol: 'estudiante', nivel: 1 };

    // Guarda en la bitacora el registro de la nueva cuenta.
    await registrar({ query }, usuario, 'registrarse', 'usuario', u.id, 'rol estudiante');

    // Confirma que la cuenta fue creada y entrega el token para iniciar sesion.
    res.status(201).json({ token: emitirToken(usuario), usuario });
  } catch (e) {
    // Si el correo ya esta registrado, informa que no se puede crear otra cuenta con el mismo.
    if (e.code === '23505') return res.status(409).json({ error: 'Ese correo ya tiene una cuenta.' });

    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// GET /api/auth/yo  -> obtiene los datos de la persona que inicio sesion.
// requiereLogin comprueba el token antes de permitir el acceso a esta ruta.
router.get('/yo', requiereLogin, async (req, res) => {
  try {
    // Busca los datos de la persona usando el id que viene en su token.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND u.activo`,
      [req.usuario.id]
    );

    // Si la cuenta no existe o esta inactiva, informa que no se encontro el usuario.
    if (!rows[0]) return res.status(401).json({ error: 'Usuario no encontrado.' });

    // Devuelve los datos de la persona que tiene la sesion iniciada.
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// ---------- Recuperar la clave ----------
// El enlace de recuperacion contiene un token, pero en la base de datos solo se guarda su huella.
// Asi, el token original no queda almacenado directamente.
const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');

// POST /api/auth/olvide  { email }  -> envia un enlace para cambiar la clave.
// El enlace se puede usar una sola vez y tiene una duracion de 1 hora.
router.post('/olvide', async (req, res) => {
  // Obtiene el correo y lo organiza sin espacios y en minusculas.
  const correo = String(req.body?.email ?? '').trim().toLowerCase();

  if (!correo) return res.status(400).json({ error: 'Escribe tu correo.' });

  // Siempre devuelve el mismo mensaje, exista o no la cuenta, para no revelar que correos estan registrados.
  const respuesta = { mensaje: 'Si ese correo tiene una cuenta, te enviamos un enlace para cambiar la clave. Dura 1 hora.' };

  try {
    // Busca si existe una cuenta activa con ese correo.
    const { rows } = await query('SELECT id, nombre FROM usuario WHERE email = $1 AND activo', [correo]);

    // Si no encuentra una cuenta, responde con el mismo mensaje y no realiza mas acciones.
    if (rows.length === 0) return res.json(respuesta);

    const u = rows[0];

    // Genera un token aleatorio que se utilizara en el enlace de recuperacion.
    const token = crypto.randomBytes(32).toString('hex');

    // Marca como usados los enlaces anteriores de esta persona.
    await query('UPDATE token_recuperacion SET usado = true WHERE usuario_id = $1 AND NOT usado', [u.id]);

    // Guarda la huella del nuevo token y establece que vence despues de una hora.
    await query(
      `INSERT INTO token_recuperacion (usuario_id, token_hash, expira_en)
       VALUES ($1, $2, now() + interval '1 hour')`,
      [u.id, huella(token)]
    );

    // Obtiene la direccion de la plataforma desde el archivo .env o desde la solicitud.
    const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;

    // Forma el enlace que la persona recibira para cambiar su clave.
    const enlace = `${base}/?restablecer=${token}`;

    // Envia el correo con el enlace y las indicaciones para recuperar la clave.
    await enviarCorreo({
      para: correo,
      asunto: 'Kampuss: cambia tu clave',
      texto: `Hola ${u.nombre},\n\nPara cambiar tu clave de Kampuss abre este enlace (dura 1 hora y sirve una sola vez):\n${enlace}\n\nSi no fuiste tu, ignora este mensaje: tu clave sigue igual.`,
    });

    res.json(respuesta);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  }
});

// POST /api/auth/restablecer  { token, clave }  -> permite cambiar la clave usando el enlace recibido.
router.post('/restablecer', async (req, res) => {
  const token = String(req.body?.token ?? '');
  const clave = String(req.body?.clave ?? '');

  // Comprueba que la nueva clave tenga al menos 8 caracteres.
  if (clave.length < 8) return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });

  // Abre una conexion propia para realizar todos los cambios dentro de una misma transaccion.
  const cliente = await pool.connect();

  try {
    // Inicia la transaccion para que los cambios se realicen juntos.
    await cliente.query('BEGIN');

    // Busca un enlace que exista, no se haya usado y todavia este vigente.
    // FOR UPDATE evita que el mismo enlace se utilice al mismo tiempo en otra solicitud.
    const { rows } = await cliente.query(
      `SELECT id, usuario_id FROM token_recuperacion
        WHERE token_hash = $1 AND NOT usado AND expira_en > now() FOR UPDATE`,
      [huella(token)]
    );

    // Si no encuentra un enlace valido, cancela la operacion.
    if (rows.length === 0) {
      await cliente.query('ROLLBACK');
      return res.status(400).json({ error: 'El enlace no es valido o ya vencio. Pide uno nuevo.' });
    }

    // Cifra la nueva clave antes de guardarla en la cuenta.
    const hash = await bcrypt.hash(clave, 10);
    await cliente.query('UPDATE usuario SET password_hash = $1 WHERE id = $2', [hash, rows[0].usuario_id]);

    // Marca el enlace como usado para que no se pueda volver a utilizar.
    await cliente.query('UPDATE token_recuperacion SET usado = true WHERE id = $1', [rows[0].id]);

    // Consulta el rol de la persona para registrar correctamente la accion en la bitacora.
    const { rows: roles } = await cliente.query(
      'SELECT r.nombre FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1', [rows[0].usuario_id]
    );

    // Registra en la bitacora que la persona cambio su clave.
    await registrar(cliente, { id: rows[0].usuario_id, rol: roles[0].nombre }, 'restablecer_clave', 'usuario', rows[0].usuario_id, null);

    // Confirma los cambios realizados en la base de datos.
    await cliente.query('COMMIT');

    res.json({ ok: true });
  } catch (e) {
    // Si ocurre algun error, deshace los cambios de la transaccion.
    await cliente.query('ROLLBACK');
    console.error(e);
    res.status(500).json({ error: 'Error del servidor.' });
  } finally {
    // Devuelve la conexion para que pueda ser utilizada nuevamente.
    cliente.release();
  }
});

// Exporta las rutas para que puedan utilizarse desde server.js.
export default router;