// middleware/espacio.js - el "portero" de los espacios (grupos y semilleros).
// En cada peticion el navegador manda la cabecera  X-Espacio-Id: <numero>  (el espacio donde esta trabajando).
// Ese numero NUNCA se cree: aqui se comprueba en la base de datos que la persona de verdad pertenezca a ese espacio.
import { query } from '../db.js';

// Deja pasar si la persona es miembro activo del espacio (o es administradora de la plataforma).
// Si pasa, deja los datos del espacio en req.espacio:
//   { id, tipo, nombre, grupo_id, semillero_id, rol, semilleros }
//   rol        = su papel en este espacio (la administradora cuenta siempre como 'lider')
//   semilleros = lista de los numeros (id) de los semilleros que abarca el espacio (el propio semillero, o los del grupo)
export async function requiereEspacio(req, res, next) {
  // Lee el numero de espacio que mando el navegador en la cabecera X-Espacio-Id
  const espacioId = Number.parseInt(req.get('X-Espacio-Id'), 10);
  // Si no mando un numero valido, 400 quiere decir "peticion incompleta"
  if (!Number.isInteger(espacioId)) {
    return res.status(400).json({ error: 'Falta elegir el espacio de trabajo.' });
  }
  try {
    // Busca el espacio y, si la persona es miembro activo, su papel en el (el LEFT JOIN hace que, si no es miembro, el papel quede vacio)
    const { rows } = await query(
      `SELECT v.id, v.tipo, v.nombre, v.grupo_id, v.semillero_id, m.rol_espacio
         FROM vista_espacio v
         LEFT JOIN membresia m ON m.espacio_id = v.id AND m.usuario_id = $2 AND m.activo
        WHERE v.id = $1 AND v.activo`,
      [espacioId, req.usuario.id]
    );
    // e es el espacio encontrado (o nada si no existe)
    const e = rows[0];
    if (!e) return res.status(404).json({ error: 'Ese espacio no existe o esta inactivo.' });

    // La administradora de la plataforma puede entrar a cualquier espacio
    const esAdmin = req.usuario.rol === 'administrador';
    // Si no es miembro y no es administradora, 403 quiere decir "no tienes permiso"
    if (!e.rol_espacio && !esAdmin) {
      return res.status(403).json({ error: 'No perteneces a este espacio.' });
    }

    // Los semilleros que abarca este espacio: el propio, o todos los activos del grupo.
    let semilleros = [];
    if (e.tipo === 'semillero') {
      semilleros = [e.semillero_id];
    } else {
      const r = await query('SELECT id FROM semillero WHERE grupo_id = $1 AND activo', [e.grupo_id]);
      semilleros = r.rows.map((x) => x.id);
    }

    // Deja los datos del espacio en req.espacio para que las rutas los usen
    req.espacio = {
      id: e.id,
      tipo: e.tipo,
      nombre: e.nombre,
      grupo_id: e.grupo_id,
      semillero_id: e.semillero_id,
      // La administradora cuenta siempre como lider del espacio
      rol: esAdmin ? 'lider' : e.rol_espacio,
      semilleros,
    };
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor.' });
  }
}

// Deja pasar solo a ciertos papeles dentro del espacio: requiereRolEspacio('lider', 'dinamizador')
// Va DESPUES de requiereEspacio.
// Solo deja pasar a los papeles indicados
export function requiereRolEspacio(...papeles) {
  return (req, res, next) => {
    // Si su papel en el espacio no esta en la lista, 403 (no tiene permiso)
    if (!papeles.includes(req.espacio?.rol)) {
      return res.status(403).json({ error: 'Tu papel en este espacio no permite esta accion.' });
    }
    next();
  };
}