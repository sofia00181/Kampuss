
// usuarios.js - permite consultar las cuentas y registrar nuevos usuarios.
// Para realizar estas acciones se necesita el permiso de crear cuentas.

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { requiereLogin, requierePermiso } from '../middleware/auth.js';
import { responderError } from '../errores.js';
import { registrar } from '../bitacora.js';

const router = Router();

// Todas las rutas necesitan que el usuario haya iniciado sesion.
router.use(requiereLogin);

// GET /api/usuarios -> consulta las cuentas de usuario que estan activas.
router.get('/', requierePermiso('crear_cuentas'), async (req, res) => {
  try {
    // Busca las cuentas activas y consulta tambien el rol de cada persona.
    // Las organiza por nivel del rol y despues por apellido y nombre.
    // Por seguridad, no incluye las contrasenas en el resultado.
    const { rows } = await query(
      `SELECT u.id, u.nombre, u.apellido, u.email, r.nombre AS rol
         FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE u.activo ORDER BY r.nivel DESC, u.apellido, u.nombre`
    );

    // Devuelve la lista de usuarios en formato JSON.
    res.json(rows);
  } catch (e) {
    // Si ocurre un error durante la consulta, lo maneja esta funcion.
    responderError(e, res);
  }
});

// POST /api/usuarios -> registra una cuenta nueva.
// Solo permite crear cuentas con un rol de nivel inferior al del usuario actual.
router.post('/', requierePermiso('crear_cuentas'), async (req, res) => {
  // Recibe los datos enviados desde el formulario de creacion de cuentas.
  const { nombre, apellido, email, clave, rol } = req.body ?? {};

  // Comprueba que se hayan enviado todos los datos necesarios.
  if (!nombre || !apellido || !email || !clave || !rol) {
    return res.status(400).json({ error: 'Faltan datos: nombre, apellido, email, clave y rol.' });
  }

  // La clave debe tener como minimo 8 caracteres.
  if (String(clave).length < 8) {
    return res.status(400).json({ error: 'La clave debe tener minimo 8 caracteres.' });
  }

  try {
    // Busca el rol seleccionado y consulta su nivel dentro del sistema.
    const { rows: roles } = await query(
      'SELECT id, nivel FROM rol WHERE nombre = $1',
      [rol]
    );

    // Si el rol no esta registrado, no permite continuar.
    if (roles.length === 0) {
      return res.status(400).json({ error: 'Ese rol no existe.' });
    }

    // Comprueba que el nuevo usuario tenga un nivel inferior al de quien crea la cuenta.
    if (roles[0].nivel >= req.usuario.nivel) {
      return res.status(403).json({ error: 'Solo puedes crear cuentas de un rol inferior al tuyo.' });
    }

    // Protege la clave convirtiendola en un hash antes de guardarla.
    const hash = await bcrypt.hash(String(clave), 10);

    // Guarda la nueva cuenta en la base de datos.
    // Tambien quita espacios sobrantes y convierte el correo a minusculas.
    const { rows } = await query(
      `INSERT INTO usuario (nombre, apellido, email, password_hash, rol_id, registrado_por)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, nombre, apellido, email`,
      [
        String(nombre).trim(),
        String(apellido).trim(),
        String(email).trim().toLowerCase(),
        hash,
        roles[0].id,
        req.usuario.id
      ]
    );

    // Registra en la bitacora quien creo la cuenta y el rol asignado.
    await registrar({ query }, req.usuario, 'crear', 'usuario', rows[0].id, `rol ${rol}`);

    // Devuelve los datos de la cuenta creada.
    // El codigo 201 indica que el registro se creo correctamente.
    res.status(201).json({ ...rows[0], rol });
  } catch (e) {
    // Si ocurre algun error, lo convierte en una respuesta para el usuario.
    responderError(e, res);
  }
});

// Exporta las rutas para que server.js pueda utilizarlas.
export default router;
