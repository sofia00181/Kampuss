// app.js - el centro de la pagina: sesion, elegir espacio y cambiar de pestana.
// Los demas archivos (inicio.js, proyectos.js...) usan las funciones de este.

// Atajo: $('nombre') busca en la pagina el elemento con ese id
const $ = (id) => document.getElementById(id);

// Protege la pagina: si alguien escribe simbolos como < o >, se muestran como letras y no como codigo.
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Lo que se guarda mientras la pestana este abierta ----------
// guardar, leer y borrar: guardan datos en el navegador solo mientras la pestana este abierta.
// Si el navegador no deja guardar, no pasa nada: la pagina sigue funcionando.
const guardar = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const leer = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const borrar = (k) => { try { sessionStorage.removeItem(k); } catch { /* nada */ } };

// ---------- Llamar a la API ----------
// Le habla al servidor. Manda el token (quien soy) y, si ya elegi espacio, el numero del espacio donde estoy.
// El servidor revisa de nuevo que si sea miembro: el numero solo dice cual espacio quiero.
async function api(ruta, opciones = {}) {
  const cabeceras = { 'Content-Type': 'application/json' };
  const token = leer('token');
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  const espacioId = leer('espacio');
  if (espacioId) cabeceras['X-Espacio-Id'] = espacioId;
  const respuesta = await fetch(`/api${ruta}`, { ...opciones, headers: cabeceras });
  // Si la respuesta viene vacia, se usa un objeto vacio para que no falle
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    // Se muestra el mensaje de error del servidor; estado guarda el numero del error (irA lo usa para saber si me sacaron del espacio)
    const error = new Error(datos.error || 'Ocurrió un error.');
    error.estado = respuesta.status;
    throw error;
  }
  return datos;
}
// enviarJSON sirve para crear algo nuevo (POST) y ponerJSON para cambiar algo que ya existe (PUT)
const enviarJSON = (ruta, datos) => api(ruta, { method: 'POST', body: JSON.stringify(datos) });
const ponerJSON = (ruta, datos) => api(ruta, { method: 'PUT', body: JSON.stringify(datos) });

// ---------- Estado ----------
// Variables globales que comparten todos los archivos de la pagina
let sesion = null;      // { id, nombre, apellido, email, rol }
let espacio = null;     // el espacio activo: { id, tipo, nombre, mi_rol, grupo_id, semillero_id, ... }
let misEspacios = [];   // los espacios donde estoy
let roles = [];         // los roles con su nivel; se piden al servidor al iniciar sesion y los usa admin.js

// Dicen si la persona puede hacer algo segun su rol.
// Solo cambian lo que se ve en pantalla: el que decide de verdad es el servidor.
const esAdmin = () => sesion?.rol === 'administrador';
const esLider = () => espacio?.mi_rol === 'lider'; // el administrador cuenta como lider en cualquier espacio
const puedeCrearCuentas = () => ['monitor', 'docente', 'administrador'].includes(sesion?.rol);
const puedeCrearEspacios = () => ['docente', 'administrador'].includes(sesion?.rol);

// ---------- Utilidades de pantalla ----------
// Muestra una de las tres pantallas (entrar, elegir espacio o panel) y esconde las otras
function mostrar(vista) {
  $('vista-auth').hidden = vista !== 'auth';
  $('vista-espacios').hidden = vista !== 'espacios';
  $('vista-panel').hidden = vista !== 'panel';
  // Sube al inicio de la pagina para que la pantalla nueva no quede a la mitad
  window.scrollTo(0, 0);
}

// Escribe un mensaje bajo un formulario: en verde si salio bien, en rojo si hubo un error
function aviso(id, texto, bien = false) {
  $(id).textContent = texto;
  $(id).classList.toggle('bien', bien);
}

// Arma lo que va dentro de una celda. Si es un enlace, se puede abrir con clic en otra pestana.
// Se muestra solo el sitio (por ejemplo drive.google.com) para que un enlace largo no ensanche la tabla;
// el enlace completo sale al dejar el mouse encima.
// rel="noopener noreferrer" es por seguridad: la pagina que se abre no puede manejar esta.
// Todo pasa por esc() para que lo escrito no cause problemas en la pagina.
function celda(valor) {
  const texto = valor ?? '-';
  if (/^https?:\/\//.test(String(texto))) {
    let sitio = String(texto);
    try { sitio = new URL(String(texto)).hostname; } catch { /* si no se puede leer, se muestra completo */ }
    return `<a href="${esc(texto)}" target="_blank" rel="noopener noreferrer" title="${esc(texto)}">${esc(sitio)}</a>`;
  }
  return esc(texto);
}

// Dibuja una tabla dentro de un recuadro. columnas = [['Titulo', 'campo'], ...]
// Cada valor pasa por celda(): protege el texto, deja los enlaces con clic y pone '-' si no hay nada.
function tabla(id, filas, columnas) {
  if (filas.length === 0) {
    $(id).innerHTML = '<p class="vacio">Todavía no hay registros.</p>';
    return;
  }
  const cabeza = columnas.map(([titulo]) => `<th>${esc(titulo)}</th>`).join('');
  const cuerpo = filas
    .map((f) => `<tr>${columnas.map(([, campo]) => `<td>${celda(f[campo])}</td>`).join('')}</tr>`)
    .join('');
  $(id).innerHTML = `<div class="envoltura"><table class="tabla"><thead><tr>${cabeza}</tr></thead><tbody>${cuerpo}</tbody></table></div>`;
}

// Llena un <select> con las opciones. Si le pasamos "vacio", pone primero una opcion en blanco con ese texto.
// valor es el campo que se guarda; texto es el campo (o una funcion) que arma lo que se ve.
function opciones(id, items, valor, texto, vacio = null) {
  const primera = vacio ? `<option value="">${esc(vacio)}</option>` : '';
  $(id).innerHTML =
    primera + items.map((i) => `<option value="${esc(i[valor])}">${esc(typeof texto === 'function' ? texto(i) : i[texto])}</option>`).join('');
}

// Hace funcionar un formulario: evita que la pagina se recargue, apaga el boton mientras trabaja y muestra el resultado.
// accion es lo que hace cada formulario: si devuelve un texto sale en verde y se limpia; si falla, sale el error en rojo.
// finally vuelve a prender el boton pase lo que pase.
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

// ---------- Pestanas ----------
const secciones = {}; // cada archivo agrega la suya: secciones.proyectos = cargarProyectos
const TITULOS = {
  inicio: 'Inicio', semilleros: 'Semilleros', proyectos: 'Proyectos', productos: 'Productos',
  documentos: 'Documentos', miembros: 'Miembros', perfil: 'Mi perfil', bitacora: 'Bitácora', admin: 'Cuentas',
};

// Cambia de pestana: muestra su seccion, marca el boton activo y ejecuta la funcion que carga sus datos
async function irA(vista) {
  document.querySelectorAll('.seccion').forEach((s) => (s.hidden = s.id !== `sec-${vista}`));
  document.querySelectorAll('.pestana').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  $('titulo-seccion').textContent = TITULOS[vista] ?? '';
  try {
    if (secciones[vista]) await secciones[vista]();
  } catch (error) {
    // Si me sacaron del espacio mientras trabajaba, vuelvo a elegir espacio: 403 es "ya no perteneces" y 404 es "el espacio ya no existe o esta inactivo"
    if (error.estado === 403 || error.estado === 404) return abrirEspacios();
    alert(error.message);
  }
}
// Cada boton del menu llama a irA() con el nombre de su pestana
document.querySelectorAll('.pestana').forEach((b) => b.addEventListener('click', () => irA(b.dataset.vista)));

// ---------- Elegir espacio ----------
// Pasa el papel como esta en la base (en minusculas) al texto que se ve en pantalla.
const ETIQUETA_PAPEL = { lider: 'Líder', dinamizador: 'Dinamizador', integrante: 'Integrante', apoyo: 'Apoyo', administrador: 'Administrador' };

// Pantalla "Elige tu espacio": lista mis grupos y semilleros y prepara los formularios de unirme y crear
async function abrirEspacios() {
  // Al volver a esta pantalla se olvida el espacio activo
  espacio = null;
  borrar('espacio');
  mostrar('espacios');
  $('saludo-espacios').textContent = `Hola, ${sesion.nombre}. Cada grupo o semillero es un espacio aparte: lo que pasa en uno no se ve en el otro.`;
  $('bloque-crear-espacio').hidden = !puedeCrearEspacios();
  $('bloque-linea-espacios').hidden = !esAdmin();
  try {
    misEspacios = await api('/espacios/mis');
  } catch (error) {
    $('rejilla-espacios').innerHTML = `<p class="vacio">${esc(error.message)}</p>`;
    return;
  }
  // Dibuja una tarjeta por espacio (data-id guarda su numero para saber a cual le dieron clic); si no hay ninguno, sale un mensaje
  $('rejilla-espacios').innerHTML = misEspacios.length
    ? misEspacios
        .map(
          (e) => `<button type="button" class="espacio" data-id="${e.id}">
            <div class="etiquetas"><span class="etiqueta ${e.tipo}">${e.tipo === 'grupo' ? 'Grupo' : 'Semillero'}</span>
              <span class="etiqueta">${esc(ETIQUETA_PAPEL[e.mi_rol] ?? e.mi_rol)}</span></div>
            <h3>${esc(e.nombre)}</h3>
            <small>${e.miembros} ${e.miembros === 1 ? 'persona' : 'personas'}${e.tipo === 'grupo' ? ` - ${e.semilleros} semilleros` : e.grupo_padre ? ` - del grupo ${esc(e.grupo_padre)}` : ''}</small>
          </button>`
        )
        .join('')
    : '<p class="vacio">Todavía no estás en ningún espacio. Únete con un código o crea uno.</p>';
  document.querySelectorAll('.espacio').forEach((b) => b.addEventListener('click', () => entrarEspacio(Number(b.dataset.id))));

  // Para crear: las lineas y los grupos que yo lidero (para colgar un semillero de un grupo)
  try {
    if (puedeCrearEspacios()) {
      opciones('e-linea', await api('/lineas'), 'id', 'nombre');
      const mios = misEspacios.filter((e) => e.tipo === 'grupo' && ['lider', 'administrador'].includes(e.mi_rol));
      opciones('e-grupo', mios, 'id', 'nombre', 'Sin grupo');
    }
  } catch { /* si falla, el formulario muestra el error al enviar */ }
}

// Entra a un espacio: lo guarda como activo, pone mis datos arriba y abre la pestana Inicio
async function entrarEspacio(id) {
  // Primero se guarda el espacio elegido porque api() lo manda en las peticiones que siguen
  guardar('espacio', String(id));
  try {
    // Pide los datos del espacio; el servidor revisa que si soy miembro
    espacio = await api('/espacios/activo');
  } catch (error) {
    borrar('espacio');
    alert(error.message);
    return abrirEspacios();
  }
  // Los datos de la persona, arriba a la derecha; el avatar lleva la inicial del nombre y la del apellido
  $('avatar').textContent = (sesion.nombre[0] + sesion.apellido[0]).toUpperCase();
  $('quien-nombre').textContent = `${sesion.nombre} ${sesion.apellido}`;
  $('quien-rol').textContent = sesion.rol;
  $('chip-icono').textContent = espacio.tipo === 'grupo' ? 'G' : 'S';
  $('chip-tipo').textContent = `${espacio.tipo === 'grupo' ? 'Grupo' : 'Semillero'} - ${ETIQUETA_PAPEL[espacio.mi_rol] ?? espacio.mi_rol} (cambiar)`;
  $('chip-nombre').textContent = espacio.nombre;
  // Cada pestana se ve solo si es para mi rol (data-solo en el HTML) y para este tipo de espacio (data-espacio)
  document.querySelectorAll('[data-solo]').forEach((b) => (b.hidden = !b.dataset.solo.split(',').includes(sesion.rol)));
  document.querySelectorAll('[data-espacio]').forEach((b) => (b.hidden = b.dataset.espacio !== espacio.tipo));
  mostrar('panel');
  irA('inicio');
}
// El chip de arriba a la izquierda permite volver a elegir otro espacio
$('chip-espacio').addEventListener('click', abrirEspacios);

// Formulario "Unirme con codigo": busca el espacio con ese codigo y entra
conectarFormulario('form-unirse', 'aviso-unirse', async () => {
  const r = await enviarJSON('/espacios/unirse', { codigo: $('codigo').value.trim().toUpperCase() });
  await entrarEspacio(r.id);
  return '';
});

// Si elijo crear un grupo se ven los campos del grupo; si elijo semillero, los del semillero.
// El objetivo solo es obligatorio (required) para los semilleros.
$('e-tipo').addEventListener('change', () => {
  const grupo = $('e-tipo').value === 'grupo';
  $('campos-grupo').hidden = !grupo;
  $('campos-semillero').hidden = grupo;
  $('e-objetivo').required = !grupo;
});
// Formulario "Crear un espacio": crea el grupo o semillero y entra a el
conectarFormulario('form-espacio', 'aviso-espacio', async () => {
  const tipo = $('e-tipo').value;
  const datos = { tipo, nombre: $('e-nombre').value };
  if (tipo === 'grupo') datos.linea_id = Number($('e-linea').value);
  else {
    datos.tipo_semillero = $('e-tipo-sem').value;
    datos.objetivo = $('e-objetivo').value;
    if ($('e-grupo').value) datos.grupo_espacio_id = Number($('e-grupo').value);
  }
  const nuevo = await enviarJSON('/espacios', datos);
  await entrarEspacio(nuevo.id);
  return '';
});

// La administradora puede crear una linea aqui mismo (antes de tener un espacio)
conectarFormulario('form-linea-espacios', 'aviso-linea-espacios', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('le-nombre').value });
  await abrirEspacios(); // vuelve a cargar la lista de lineas del formulario de crear
  return `Línea creada: ${l.nombre}. Ya puedes elegirla al crear un grupo.`;
});

// ---------- Entrar y registrarme ----------
// Alterna entre el formulario de "Entrar" y el de "Registrarme"
function pestanaAuth(entrar) {
  $('form-login').hidden = !entrar;
  $('form-registro').hidden = entrar;
  // Los formularios de recuperar clave siempre se esconden al cambiar de pestana
  $('form-olvide').hidden = true;
  $('form-restablecer').hidden = true;
  $('tab-entrar').classList.toggle('activa', entrar);
  $('tab-registro').classList.toggle('activa', !entrar);
}
$('tab-entrar').addEventListener('click', () => pestanaAuth(true));
$('tab-registro').addEventListener('click', () => pestanaAuth(false));

// Despues de entrar o registrarme: guarda el token, carga los roles y pasa a elegir espacio
async function tras(token, usuario) {
  guardar('token', token);
  sesion = usuario;
  try { roles = await api('/roles'); } catch { roles = []; }
  await abrirEspacios();
}

// Formulario de "Entrar": envia correo y clave; si son correctos, abre la plataforma
$('form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  aviso('mensaje', '');
  $('btn-ingresar').disabled = true;
  try {
    const { token, usuario } = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('email').value, clave: $('clave').value }),
    });
    // Borra la clave del campo en cuanto se envia
    $('clave').value = '';
    await tras(token, usuario);
  } catch (error) {
    aviso('mensaje', error.message);
  } finally {
    // Pase lo que pase, el boton vuelve a activarse
    $('btn-ingresar').disabled = false;
  }
});

// Formulario de "Registrarme": crea la cuenta nueva y entra directamente
$('form-registro').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  aviso('aviso-registro', '');
  const boton = $('form-registro').querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const { token, usuario } = await enviarJSON('/auth/registro', {
      nombre: $('r-nombre').value, apellido: $('r-apellido').value,
      email: $('r-email').value, clave: $('r-clave').value,
    });
    $('form-registro').reset();
    await tras(token, usuario);
  } catch (error) {
    aviso('aviso-registro', error.message);
  } finally {
    boton.disabled = false;
  }
});

// ---------- Recuperar la clave ----------
// "Olvidaste tu clave": esconde el login y muestra el formulario que pide el correo
$('ir-olvide').addEventListener('click', () => {
  $('form-login').hidden = true;
  $('form-olvide').hidden = false;
});
// "Volver a entrar": regresa al login
$('volver-login').addEventListener('click', () => pestanaAuth(true));

// Manda el correo al servidor; la respuesta es la misma exista o no la cuenta
conectarFormulario('form-olvide', 'aviso-olvide', async () => {
  const r = await enviarJSON('/auth/olvide', { email: $('o-email').value });
  return r.mensaje;
});

// Si la persona llego desde el enlace del correo (la direccion trae ?restablecer=TOKEN), se saca ese token de la direccion
const tokenRecuperacion = new URLSearchParams(location.search).get('restablecer');
if (tokenRecuperacion) {
  // Muestra el formulario de clave nueva y esconde el de entrar (el de registro y el de pedir enlace ya empiezan ocultos en el HTML)
  $('form-login').hidden = true;
  $('form-restablecer').hidden = false;
}
// Guarda la clave nueva con el token del enlace
conectarFormulario('form-restablecer', 'aviso-restablecer', async () => {
  await enviarJSON('/auth/restablecer', { token: tokenRecuperacion, clave: $('n-clave').value });
  // Quita el token de la direccion para que no quede a la vista, y vuelve a entrar
  history.replaceState(null, '', location.pathname);
  pestanaAuth(true);
  aviso('mensaje', 'Clave cambiada. Ya puedes entrar con la nueva.', true);
  return '';
});

// ---------- Salir ----------
// Cierra la sesion: borra el token y el espacio guardados y vuelve a la pantalla de entrada
function cerrarSesion() {
  borrar('token');
  borrar('espacio');
  sesion = null;
  espacio = null;
  pestanaAuth(true);
  mostrar('auth');
}
$('btn-salir').addEventListener('click', cerrarSesion);
$('btn-salir-espacios').addEventListener('click', cerrarSesion);

// ---------- Al abrir la pagina ----------
// Al abrir la pagina: si ya habia una sesion guardada, la retoma; si no, muestra la pantalla de entrada
async function iniciar() {
  if (!leer('token')) return mostrar('auth');
  try {
    sesion = await api('/auth/yo');
    try { roles = await api('/roles'); } catch { roles = []; }
    // Si ya habia un espacio elegido, entra directo a el (con await para que, si falla, pase al catch)
    const anterior = leer('espacio');
    if (anterior) return await entrarEspacio(Number(anterior));
    await abrirEspacios();
  } catch {
    // Si el token ya no sirve (vencio o la cuenta se inactivo), api() falla y se cierra la sesion
    cerrarSesion();
  }
}

// load se dispara cuando la pagina termino de cargar: ahi se decide que pantalla mostrar
window.addEventListener('load', iniciar);