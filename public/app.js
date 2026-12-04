// app.js - Es el archivo principal de la página. Maneja la sesión, la elección de espacios y las pestañas.
// Los demás archivos (inicio.js, proyectos.js, etc.) utilizan las funciones que se encuentran aquí.

// Busca en la página el elemento que tenga el ID que le indiquemos.
const $ = (id) => document.getElementById(id);

// Evita que los símbolos escritos por una persona se interpreten como código HTML.
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Datos que se guardan mientras la pestaña está abierta ----------
// Estas tres funciones permiten guardar, consultar y borrar información del navegador.
// Los datos se mantienen mientras la sesión de la pestaña esté activa.
// Si el navegador no permite guardar información, la página puede seguir funcionando.
const guardar = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const leer = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const borrar = (k) => { try { sessionStorage.removeItem(k); } catch { /* nada */ } };

// ---------- Comunicación con el servidor ----------
// Esta función envía las solicitudes al servidor.
// También envía el token de la persona y el espacio que tiene seleccionado.
// El servidor vuelve a comprobar si la persona pertenece al espacio indicado.
async function api(ruta, opciones = {}) {
  const cabeceras = { 'Content-Type': 'application/json' };
  const token = leer('token');
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  const espacioId = leer('espacio');
  if (espacioId) cabeceras['X-Espacio-Id'] = espacioId;
  const respuesta = await fetch(`/api${ruta}`, { ...opciones, headers: cabeceras });
  // Si el servidor no devuelve información en formato JSON, se utiliza un objeto vacío.
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    // Si ocurre un error, se toma el mensaje enviado por el servidor.
    // También se guarda el código de respuesta para identificar ciertos problemas con el espacio.
    const error = new Error(datos.error || 'Ocurrió un error.');
    error.estado = respuesta.status;
    throw error;
  }
  return datos;
}

// Estas funciones permiten enviar información para crear un registro (POST)
// o actualizar uno que ya existe (PUT).
const enviarJSON = (ruta, datos) => api(ruta, { method: 'POST', body: JSON.stringify(datos) });
const ponerJSON = (ruta, datos) => api(ruta, { method: 'PUT', body: JSON.stringify(datos) });

// ---------- Estado ----------
// Estas variables comparten información entre los diferentes archivos de la página.
let sesion = null;      // Guarda los datos de la persona que inició sesión.
let espacio = null;     // Guarda el espacio que está seleccionado en ese momento.
let misEspacios = [];   // Contiene los grupos y semilleros a los que pertenece la persona.
let roles = [];         // Guarda los roles disponibles y sus niveles para utilizarlos en admin.js.

// Estas funciones revisan qué acciones puede realizar la persona según su rol.
// Sirven para mostrar u ocultar opciones en pantalla; el servidor también verifica los permisos.
const esAdmin = () => sesion?.rol === 'administrador';
const esLider = () => espacio?.mi_rol === 'lider'; // El administrador también tiene permisos de líder en cualquier espacio.
const puedeCrearCuentas = () => ['monitor', 'docente', 'administrador'].includes(sesion?.rol);
const puedeCrearEspacios = () => ['docente', 'administrador'].includes(sesion?.rol);

// ---------- Elementos de pantalla ----------
// Muestra la pantalla que se necesita y oculta las otras.
// Las opciones disponibles son: entrar, elegir espacio y panel principal.
function mostrar(vista) {
  $('vista-auth').hidden = vista !== 'auth';
  $('vista-espacios').hidden = vista !== 'espacios';
  $('vista-panel').hidden = vista !== 'panel';
  // Lleva la página al inicio para que la nueva pantalla se muestre desde arriba.
  window.scrollTo(0, 0);
}

// Muestra mensajes debajo de los formularios.
// Si la operación sale bien, el mensaje aparece con el estilo correspondiente; si falla, muestra el error.
function aviso(id, texto, bien = false) {
  $(id).textContent = texto;
  $(id).classList.toggle('bien', bien);
}

// Prepara el contenido que se va a mostrar dentro de una celda de la tabla.
// Si el contenido es un enlace, permite abrirlo en otra pestaña.
function celda(valor) {
  const texto = valor ?? '-';
  if (/^https?:\/\//.test(String(texto))) {
    let sitio = String(texto);
    try { sitio = new URL(String(texto)).hostname; } catch { /* si no se puede leer, se muestra completo */ }
    return `<a href="${esc(texto)}" target="_blank" rel="noopener noreferrer" title="${esc(texto)}">${esc(sitio)}</a>`;
  }
  return esc(texto);
}

// Construye una tabla con los registros que recibe.
// Cada columna indica el título que se verá y el campo del que se toma la información.
// Si no hay registros, muestra un mensaje indicando que la tabla está vacía.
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

// Carga las opciones dentro de una lista desplegable.
// Permite indicar qué dato se guarda y cuál se muestra como texto.
// También puede agregar una primera opción en blanco con el mensaje que se indique.
function opciones(id, items, valor, texto, vacio = null) {
  const primera = vacio ? `<option value="">${esc(vacio)}</option>` : '';
  $(id).innerHTML =
    primera + items.map((i) => `<option value="${esc(i[valor])}">${esc(typeof texto === 'function' ? texto(i) : i[texto])}</option>`).join('');
}

// Conecta un formulario con la acción que debe realizar.
// Evita que la página se recargue, desactiva el botón mientras se procesa y muestra el resultado.
// Si ocurre un error, muestra el mensaje correspondiente y vuelve a activar el botón.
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

// ---------- Pestañas ----------
// Aquí se registran las funciones que carga cada pestaña.
// Los demás archivos agregan su propia sección a este objeto.
const secciones = {}; // cada archivo agrega la suya: secciones.proyectos = cargarProyectos
const TITULOS = {
  inicio: 'Inicio', semilleros: 'Semilleros', proyectos: 'Proyectos', productos: 'Productos',
  documentos: 'Documentos', miembros: 'Miembros', perfil: 'Mi perfil', bitacora: 'Bitácora', admin: 'Cuentas',
};

// Cambia a la pestaña seleccionada, actualiza el título y carga la información correspondiente.
async function irA(vista) {
  document.querySelectorAll('.seccion').forEach((s) => (s.hidden = s.id !== `sec-${vista}`));
  document.querySelectorAll('.pestana').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  $('titulo-seccion').textContent = TITULOS[vista] ?? '';
  try {
    if (secciones[vista]) await secciones[vista]();
  } catch (error) {
    // Si la persona ya no tiene acceso al espacio o este dejó de estar disponible,
    // se regresa a la pantalla para elegir otro espacio.
    if (error.estado === 403 || error.estado === 404) return abrirEspacios();
    alert(error.message);
  }
}

// Al hacer clic en una pestaña, se llama a irA() para mostrar la sección correspondiente.
document.querySelectorAll('.pestana').forEach((b) => b.addEventListener('click', () => irA(b.dataset.vista)));

// ---------- Elegir espacio ----------
// Convierte los nombres de los roles guardados en la base de datos en textos para mostrar en pantalla.
const ETIQUETA_PAPEL = { lider: 'Líder', dinamizador: 'Dinamizador', integrante: 'Integrante', apoyo: 'Apoyo', administrador: 'Administrador' };

// Muestra los grupos y semilleros a los que pertenece la persona.
// También prepara las opciones para unirse a un espacio o crear uno nuevo.
async function abrirEspacios() {
  // Cuando se vuelve a esta pantalla, se limpia el espacio que estaba seleccionado.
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
  // Crea una tarjeta para cada espacio y guarda su identificador para saber cuál se seleccionó.
  // Si la persona todavía no pertenece a ninguno, muestra un mensaje.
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

  // Prepara las listas de líneas y grupos que se pueden seleccionar al crear un espacio.
  // Para los semilleros, muestra los grupos en los que la persona tiene el rol correspondiente.
  try {
    if (puedeCrearEspacios()) {
      opciones('e-linea', await api('/lineas'), 'id', 'nombre');
      const mios = misEspacios.filter((e) => e.tipo === 'grupo' && ['lider', 'administrador'].includes(e.mi_rol));
      opciones('e-grupo', mios, 'id', 'nombre', 'Sin grupo');
    }
  } catch { /* si falla, el formulario muestra el error al enviar */ }
}

// Guarda el espacio que se seleccionó y carga sus datos para entrar al panel principal.
async function entrarEspacio(id) {
  // Se guarda primero el identificador porque las siguientes solicitudes lo necesitan.
  guardar('espacio', String(id));
  try {
    // Solicita los datos del espacio y el servidor comprueba que la persona pertenezca a él.
    espacio = await api('/espacios/activo');
  } catch (error) {
    borrar('espacio');
    alert(error.message);
    return abrirEspacios();
  }
  // Muestra los datos de la persona en la parte superior de la página.
  // El avatar se forma con la primera letra del nombre y del apellido.
  $('avatar').textContent = (sesion.nombre[0] + sesion.apellido[0]).toUpperCase();
  $('quien-nombre').textContent = `${sesion.nombre} ${sesion.apellido}`;
  $('quien-rol').textContent = sesion.rol;
  $('chip-icono').textContent = espacio.tipo === 'grupo' ? 'G' : 'S';
  $('chip-tipo').textContent = `${espacio.tipo === 'grupo' ? 'Grupo' : 'Semillero'} - ${ETIQUETA_PAPEL[espacio.mi_rol] ?? espacio.mi_rol} (cambiar)`;
  $('chip-nombre').textContent = espacio.nombre;
  // Muestra u oculta las pestañas según el rol de la persona y el tipo de espacio seleccionado.
  document.querySelectorAll('[data-solo]').forEach((b) => (b.hidden = !b.dataset.solo.split(',').includes(sesion.rol)));
  document.querySelectorAll('[data-espacio]').forEach((b) => (b.hidden = b.dataset.espacio !== espacio.tipo));
  mostrar('panel');
  irA('inicio');
}

// Al hacer clic en el espacio que aparece en la parte superior, se puede volver a elegir otro.
$('chip-espacio').addEventListener('click', abrirEspacios);

// Formulario para unirse a un grupo o semillero mediante un código.
// Busca el espacio correspondiente y, si lo encuentra, permite entrar.
conectarFormulario('form-unirse', 'aviso-unirse', async () => {
  const r = await enviarJSON('/espacios/unirse', { codigo: $('codigo').value.trim().toUpperCase() });
  await entrarEspacio(r.id);
  return '';
});

// Cambia los campos del formulario dependiendo de si se va a crear un grupo o un semillero.
// El campo del objetivo se solicita únicamente cuando se crea un semillero.
$('e-tipo').addEventListener('change', () => {
  const grupo = $('e-tipo').value === 'grupo';
  $('campos-grupo').hidden = !grupo;
  $('campos-semillero').hidden = grupo;
  $('e-objetivo').required = !grupo;
});

// Formulario para crear un grupo o semillero.
// Al terminar de crearlo, entra directamente al nuevo espacio.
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

// Permite que la administradora cree una línea desde esta misma pantalla.
conectarFormulario('form-linea-espacios', 'aviso-linea-espacios', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('le-nombre').value });
  await abrirEspacios(); // vuelve a cargar la lista de lineas del formulario de crear
  return `Línea creada: ${l.nombre}. Ya puedes elegirla al crear un grupo.`;
});

// ---------- Iniciar sesión y registrarse ----------
// Cambia entre el formulario para entrar y el formulario para crear una cuenta.
function pestanaAuth(entrar) {
  $('form-login').hidden = !entrar;
  $('form-registro').hidden = entrar;
  // Los formularios para recuperar la clave se ocultan al cambiar de pestaña.
  $('form-olvide').hidden = true;
  $('form-restablecer').hidden = true;
  $('tab-entrar').classList.toggle('activa', entrar);
  $('tab-registro').classList.toggle('activa', !entrar);
}
$('tab-entrar').addEventListener('click', () => pestanaAuth(true));
$('tab-registro').addEventListener('click', () => pestanaAuth(false));

// Después de iniciar sesión o registrarse, guarda los datos y muestra los espacios disponibles.
async function tras(token, usuario) {
  guardar('token', token);
  sesion = usuario;
  try { roles = await api('/roles'); } catch { roles = []; }
  await abrirEspacios();
}

// Formulario para iniciar sesión.
// Envía el correo y la clave al servidor y, si los datos son correctos, continúa a la plataforma.
$('form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  aviso('mensaje', '');
  $('btn-ingresar').disabled = true;
  try {
    const { token, usuario } = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('email').value, clave: $('clave').value }),
    });
    // Limpia el campo de la clave después de enviarla.
    $('clave').value = '';
    await tras(token, usuario);
  } catch (error) {
    aviso('mensaje', error.message);
  } finally {
    // Vuelve a habilitar el botón cuando termina el proceso, incluso si ocurre un error.
    $('btn-ingresar').disabled = false;
  }
});

// Formulario para registrarse.
// Envía los datos de la nueva cuenta y permite entrar directamente después del registro.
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
// Cuando la persona selecciona "Olvidaste tu clave", se oculta el inicio de sesión
// y aparece el formulario para escribir el correo electrónico.
$('ir-olvide').addEventListener('click', () => {
  $('form-login').hidden = true;
  $('form-olvide').hidden = false;
});

// Permite regresar al formulario de inicio de sesión.
$('volver-login').addEventListener('click', () => pestanaAuth(true));

// Envía el correo al servidor para iniciar el proceso de recuperación de la clave.
// Muestra el mensaje que devuelve el servidor.
conectarFormulario('form-olvide', 'aviso-olvide', async () => {
  const r = await enviarJSON('/auth/olvide', { email: $('o-email').value });
  return r.mensaje;
});

// Revisa si la dirección de la página trae un token de recuperación enviado por correo.
const tokenRecuperacion = new URLSearchParams(location.search).get('restablecer');
if (tokenRecuperacion) {
  // Si existe el token, muestra el formulario para escribir una clave nueva.
  $('form-login').hidden = true;
  $('form-restablecer').hidden = false;
}

// Envía la nueva clave junto con el token para completar el proceso de recuperación.
conectarFormulario('form-restablecer', 'aviso-restablecer', async () => {
  await enviarJSON('/auth/restablecer', { token: tokenRecuperacion, clave: $('n-clave').value });
  // Quita el token de la dirección y regresa al formulario para iniciar sesión.
  history.replaceState(null, '', location.pathname);
  pestanaAuth(true);
  aviso('mensaje', 'Clave cambiada. Ya puedes entrar con la nueva.', true);
  return '';
});

// ---------- Cerrar sesión ----------
// Borra los datos de la sesión y del espacio seleccionado.
// Después vuelve a mostrar la pantalla de inicio de sesión.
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

// ---------- Al abrir la página ----------
// Comprueba si existe una sesión guardada para decidir qué pantalla debe mostrarse.
async function iniciar() {
  if (!leer('token')) return mostrar('auth');
  try {
    sesion = await api('/auth/yo');
    try { roles = await api('/roles'); } catch { roles = []; }
    // Si había un espacio seleccionado anteriormente, intenta abrirlo directamente.
    const anterior = leer('espacio');
    if (anterior) return await entrarEspacio(Number(anterior));
    await abrirEspacios();
  } catch {
    // Si la sesión ya no es válida, se cierran los datos guardados y se vuelve al inicio.
    cerrarSesion();
  }
}

// Cuando la página termina de cargar, ejecuta iniciar() para mostrar la pantalla correspondiente.
window.addEventListener('load', iniciar);