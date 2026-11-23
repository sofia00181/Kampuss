// app.js - la parte que se ve y se mueve en el navegador

const $ = (id) => document.getElementById(id);

// Convierte texto en texto seguro para meterlo dentro de HTML.
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
const enviarJSON = (ruta, datos) => api(ruta, { method: 'POST', body: JSON.stringify(datos) });

// ---------- Estado de la sesion ----------
let sesion = null; // { nombre, apellido, rol, ... }
let roles = [];
const nivelDe = (nombreRol) => roles.find((r) => r.nombre === nombreRol)?.nivel ?? 0;
const esAdmin = () => sesion?.rol === 'administrador';
const puedeCrearCuentas = () => ['monitor', 'docente', 'administrador'].includes(sesion?.rol);
const puedeCrearSemilleros = () => ['docente', 'administrador'].includes(sesion?.rol);

// ---------- Utilidades de pantalla ----------
function mostrar(vista) {
  $('vista-login').hidden = vista !== 'login';
  $('vista-panel').hidden = vista !== 'panel';
}

function aviso(id, texto, bien = false) {
  $(id).textContent = texto;
  $(id).classList.toggle('bien', bien);
}

// Dibuja una tabla. columnas = [['Titulo', 'campo'], ...]
function tabla(id, filas, columnas) {
  if (filas.length === 0) {
    $(id).innerHTML = '<p class="vacio">Todavia no hay registros.</p>';
    return;
  }
  const cabeza = columnas.map(([titulo]) => `<th>${esc(titulo)}</th>`).join('');
  const cuerpo = filas
    .map((f) => `<tr>${columnas.map(([, campo]) => `<td>${esc(f[campo] ?? '-')}</td>`).join('')}</tr>`)
    .join('');
  $(id).innerHTML = `<table class="tabla"><thead><tr>${cabeza}</tr></thead><tbody>${cuerpo}</tbody></table>`;
}

// Llena un <select>. Si hay "vacio", agrega una primera opcion sin valor.
function opciones(id, items, valor, texto, vacio = null) {
  const primera = vacio ? `<option value="">${esc(vacio)}</option>` : '';
  $(id).innerHTML =
    primera + items.map((i) => `<option value="${esc(i[valor])}">${esc(typeof texto === 'function' ? texto(i) : i[texto])}</option>`).join('');
}

// Conecta un formulario: evita la recarga, desactiva el boton y muestra el resultado.
function conectarFormulario(idForm, idAviso, accion) {
  $(idForm).addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const boton = $(idForm).querySelector('button[type="submit"]');
    aviso(idAviso, '');
    boton.disabled = true;
    try {
      const mensaje = await accion();
      aviso(idAviso, mensaje, true);
      $(idForm).reset();
    } catch (error) {
      aviso(idAviso, error.message);
    } finally {
      boton.disabled = false;
    }
  });
}

// ---------- Cargar datos de cada seccion ----------
async function cargarUsuarios() {
  const usuarios = await api('/usuarios');
  tabla('tabla-usuarios', usuarios, [['Nombre', 'nombre'], ['Apellido', 'apellido'], ['Correo', 'email'], ['Rol', 'rol']]);
  return usuarios;
}

async function cargarGrupos() {
  const [lineas, grupos] = await Promise.all([api('/lineas'), api('/grupos')]);
  tabla('tabla-lineas', lineas, [['Linea', 'nombre']]);
  tabla('tabla-grupos', grupos, [['Grupo', 'nombre'], ['Linea', 'linea']]);
  opciones('g-linea', lineas, 'id', 'nombre');
  return grupos;
}

async function cargarSemilleros() {
  const [grupos, semilleros] = await Promise.all([api('/grupos'), api('/semilleros')]);
  opciones('s-grupo', grupos, 'id', 'nombre', 'Sin grupo');
  if (esAdmin()) {
    const docentes = (await api('/usuarios')).filter((u) => u.rol === 'docente');
    opciones('s-lider', docentes, 'id', (u) => `${u.nombre} ${u.apellido}`, 'Elige un docente');
  }
  tabla('tabla-semilleros', semilleros, [['Semillero', 'nombre'], ['Tipo', 'tipo'], ['Grupo', 'grupo'], ['Lider', 'lider']]);
}

// ---------- Pestanas ----------
const secciones = {
  inicio: () => {},
  usuarios: async () => {
    const miNivel = nivelDe(sesion.rol);
    opciones('u-rol', roles.filter((r) => r.nivel < miNivel), 'nombre', 'nombre');
    await cargarUsuarios();
  },
  grupos: cargarGrupos,
  semilleros: cargarSemilleros,
};

async function irA(vista) {
  document.querySelectorAll('[id^="sec-"]').forEach((s) => (s.hidden = s.id !== `sec-${vista}`));
  document.querySelectorAll('.pestana').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  try {
    await secciones[vista]();
  } catch (error) {
    alert(error.message);
  }
}
document.querySelectorAll('.pestana').forEach((b) => b.addEventListener('click', () => irA(b.dataset.vista)));

// ---------- Panel ----------
async function mostrarPanel(usuario) {
  sesion = usuario;
  $('saludo').textContent = `Hola, ${usuario.nombre}`;
  $('quien').textContent = `${usuario.nombre} ${usuario.apellido} - ${usuario.rol}`;
  mostrar('panel');

  try {
    roles = await api('/roles');
    const actual = roles.find((r) => r.nombre === usuario.rol);
    $('descripcion-rol').textContent = actual ? actual.descripcion : '';
    $('lista-roles').innerHTML = roles
      .map((r) => `<li class="${r.nombre === usuario.rol ? 'actual' : ''}"><strong>${esc(r.nombre)}</strong>: ${esc(r.descripcion)}</li>`)
      .join('');
  } catch {
    $('lista-roles').innerHTML = '<li>No se pudo conectar con el servidor.</li>';
  }

  // Cada rol ve solo lo que le corresponde
  $('tab-usuarios').hidden = !puedeCrearCuentas();
  $('bloque-admin-grupos').hidden = !esAdmin();
  $('bloque-crear-semillero').hidden = !puedeCrearSemilleros();
  $('fila-lider').hidden = !esAdmin();
  $('nota-semillero').textContent = esAdmin()
    ? 'Elige el docente que sera el lider del semillero.'
    : 'Tu seras el lider del semillero que crees.';
  irA('inicio');
}

// ---------- Formularios de creacion ----------
conectarFormulario('form-usuario', 'aviso-usuario', async () => {
  const u = await enviarJSON('/usuarios', {
    nombre: $('u-nombre').value,
    apellido: $('u-apellido').value,
    email: $('u-email').value,
    clave: $('u-clave').value,
    rol: $('u-rol').value,
  });
  await cargarUsuarios();
  return `Cuenta creada: ${u.nombre} ${u.apellido} (${u.rol}).`;
});

conectarFormulario('form-linea', 'aviso-linea', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('l-nombre').value });
  await cargarGrupos();
  return `Linea creada: ${l.nombre}.`;
});

conectarFormulario('form-grupo', 'aviso-grupo', async () => {
  const g = await enviarJSON('/grupos', { nombre: $('g-nombre').value, linea_id: Number($('g-linea').value) });
  await cargarGrupos();
  return `Grupo creado: ${g.nombre}.`;
});

conectarFormulario('form-semillero', 'aviso-semillero', async () => {
  const datos = {
    nombre: $('s-nombre').value,
    tipo: $('s-tipo').value,
    objetivo: $('s-objetivo').value,
    grupo_id: $('s-grupo').value ? Number($('s-grupo').value) : null,
  };
  if (esAdmin()) datos.lider_id = Number($('s-lider').value);
  const s = await enviarJSON('/semilleros', datos);
  await cargarSemilleros();
  return `Semillero creado: ${s.nombre}.`;
});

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
  sesion = null;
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