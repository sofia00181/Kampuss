// espacio.js - controla quien puede entrar a un espacio de trabajo (grupo o semillero).
// El navegador envia el numero del espacio en la cabecera X-Espacio-Id.
// Ese numero se comprueba en la base de datos para verificar que la persona tenga acceso.

import { query } from '../db.js';

// Permite entrar si la persona pertenece al espacio o es administradora.
// Tambien guarda la informacion del espacio en req.espacio para usarla en las rutas.
export async function requiereEspacio(req, res, next) {
  // Obtiene el numero del espacio que se envio desde el navegador.
  const espacioId = Number.parseInt(req.get('X-Espacio-Id'), 10);

  // Si no recibe un numero valido, solicita elegir un espacio de trabajo.
  if (!Number.isInteger(espacioId)) {
    return res.status(400).json({ error: 'Falta elegir el espacio de trabajo.' });
  }

  try {
    // Busca el espacio y revisa si la persona pertenece a el como miembro activo.
    // Si no pertenece, su papel queda vacio gracias al LEFT JOIN.
    const { rows } = await query(
      `SELECT v.id, v.tipo, v.nombre, v.grupo_id, v.semillero_id, m.rol_espacio
         FROM vista_espacio v
         LEFT JOIN membresia m ON m.espacio_id = v.id AND m.usuario_id = $2 AND m.activo
        WHERE v.id = $1 AND v.activo`,
      [espacioId, req.usuario.id]
    );

    // Guarda el espacio encontrado para revisar sus datos.
    const e = rows[0];
    if (!e) return res.status(404).json({ error: 'Ese espacio no existe o esta inactivo.' });

    // Revisa si la persona tiene el rol de administradora de la plataforma.
    const esAdmin = req.usuario.rol === 'administrador';

    // Si no pertenece al espacio y tampoco es administradora, no permite el acceso.
    if (!e.rol_espacio && !esAdmin) {
      return res.status(403).json({ error: 'No perteneces a este espacio.' });
    }

    // Obtiene los semilleros que hacen parte del espacio de trabajo.
    let semilleros = [];

    if (e.tipo === 'semillero') {
      // Si es un semillero, guarda solamente su propio numero.
      semilleros = [e.semillero_id];
    } else {
      // Si es un grupo, busca todos los semilleros activos que pertenecen a el.
      const r = await query('SELECT id FROM semillero WHERE grupo_id = $1 AND activo', [e.grupo_id]);
      semilleros = r.rows.map((x) => x.id);
    }

    // Guarda la informacion del espacio para que las rutas puedan utilizarla.
    req.espacio = {
      id: e.id,
      tipo: e.tipo,
      nombre: e.nombre,
      grupo_id: e.grupo_id,
      semillero_id: e.semillero_id,
      // La administradora de la plataforma siempre tiene el papel de lider.
      rol: esAdmin ? 'lider' : e.rol_espacio,
      semilleros,
    };

    next();
  } catch (err) {
    // Si ocurre algun problema durante la consulta, muestra el error en la consola.
    console.error(err);
    res.status(500).json({ error: 'Error del servidor.' });
  }
}

// Permite continuar solamente a los papeles indicados dentro del espacio.
// Por ejemplo: requiereRolEspacio('lider', 'dinamizador').
// Se utiliza despues de requiereEspacio.
export function requiereRolEspacio(...papeles) {
  return (req, res, next) => {
    // Comprueba si el papel de la persona esta entre los permitidos.
    if (!papeles.includes(req.espacio?.rol)) {
      return res.status(403).json({ error: 'Tu papel en este espacio no permite esta accion.' });
    }
    next();
  };
}