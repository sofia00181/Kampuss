// app.js - la parte que se ve y se mueve en el navegador

const $ = (id) => document.getElementById(id);

// ---------- Sesion: el token se guarda mientras la pestana este abierta ----------
const guardarToken = (token) => sessionStorage.setItem('token', token);
const leerToken = () => sessionStorage.getItem('token');
const borrarToken = () => sessionStorage.removeItem('token');

// Llama a la API. Si hay token, lo manda en la cabecera Authorization.
async function api(ruta, opciones = {}) {
  const cabeceras = { 'Content-Type': 'application/json' };
  const token = leerToken();
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  const respuesta = await fetch(`/api${ruta}`, { ...opciones, headers: cabeceras });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || 'Ocurrio un error.');
  return datos;
}

// ---------- Cambiar entre las dos vistas ----------
function mostrar(vista) {
  $('vista-login').hidden = vista !== 'login';
  $('vista-panel').hidden = vista !== 'panel';
}

// ---------- Panel ----------
async function mostrarPanel(usuario) {
  $('saludo').textContent = `Hola, ${usuario.nombre}`;
  $('quien').textContent = `${usuario.nombre} ${usuario.apellido} - ${usuario.rol}`;
  mostrar('panel');

  try {
    const roles = await api('/roles');
    const actual = roles.find((r) => r.nombre === usuario.rol);
    $('descripcion-rol').textContent = actual ? actual.descripcion : '';
    $('lista-roles').innerHTML = roles
      .map((r) => `<li class="${r.nombre === usuario.rol ? 'actual' : ''}"><strong>${r.nombre}</strong>: ${r.descripcion}</li>`)
      .join('');
  } catch {
    $('lista-roles').innerHTML = '<li>No se pudo conectar con el servidor.</li>';
  }
}

// ---------- Ingresar ----------
$('form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault(); // evita que la pagina se recargue
  $('mensaje').textContent = '';
  $('btn-ingresar').disabled = true;
  try {
    const { token, usuario } = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('email').value, clave: $('clave').value }),
    });
    guardarToken(token);
    $('clave').value = '';
    await mostrarPanel(usuario);
  } catch (error) {
    $('mensaje').textContent = error.message;
  } finally {
    $('btn-ingresar').disabled = false;
  }
});

// ---------- Salir ----------
$('btn-salir').addEventListener('click', () => {
  borrarToken();
  mostrar('login');
});

// ---------- Al abrir la pagina: si ya hay sesion, entrar directo ----------
async function iniciar() {
  if (!leerToken()) return mostrar('login');
  try {
    await mostrarPanel(await api('/auth/yo'));
  } catch {
    borrarToken();
    mostrar('login');
  }
}
iniciar();