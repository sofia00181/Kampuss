// admin.js - pestana "Cuentas": crear cuentas (lo pueden hacer monitor, docente y administrador, cada uno solo de un rol mas bajo que el suyo)
// y crear lineas de investigacion (solo el administrador).

// Al abrir la pestana: muestra mi rol, los roles que puedo crear y la lista de cuentas.
async function cargarCuentas() {
  // roles es la lista de roles que app.js pidio al servidor al iniciar sesion; aqui se busca el de la persona para mostrar su descripcion
  const actual = roles.find((r) => r.nombre === sesion.rol);
  $('descripcion-rol').textContent = actual ? `Tu rol: ${actual.nombre}. ${actual.descripcion}` : '';
  // Solo se pueden crear cuentas de un rol MAS BAJO que el propio (el nivel es un numero: a mayor numero, mas poder).
  // El servidor vuelve a comprobarlo en POST /api/usuarios: esto solo evita mostrar opciones que no sirven.
  // ?? 0: si no se encuentra el rol, el nivel es 0 y la lista de roles queda vacia.
  const miNivel = roles.find((r) => r.nombre === sesion.rol)?.nivel ?? 0;
  // Llena el selector con los roles de nivel menor al mio; el valor y el texto de cada opcion es el nombre del rol
  opciones('u-rol', roles.filter((r) => r.nivel < miNivel), 'nombre', 'nombre');
  // El bloque para crear lineas solo lo ve el administrador
  $('bloque-linea').hidden = !esAdmin();
  // Pide las cuentas activas al servidor (nunca incluye las claves) y las dibuja en la tabla
  const usuarios = await api('/usuarios');
  tabla('tabla-usuarios', usuarios, [['Nombre', 'nombre'], ['Apellido', 'apellido'], ['Correo', 'email'], ['Rol', 'rol']]);
}
// Registra la funcion en secciones (app.js): irA('admin') la ejecuta cada vez que se abre la pestana "Cuentas"
secciones.admin = cargarCuentas;

// Formulario "Crear una cuenta": manda los datos a POST /api/usuarios y recarga la lista.
// conectarFormulario (app.js) bloquea el boton mientras se envia y muestra el texto que devuelve la funcion en verde, o el error del servidor en rojo.
conectarFormulario('form-usuario', 'aviso-usuario', async () => {
  const u = await enviarJSON('/usuarios', {
    nombre: $('u-nombre').value, apellido: $('u-apellido').value, email: $('u-email').value,
    clave: $('u-clave').value, rol: $('u-rol').value,
  });
  // Vuelve a pedir la lista para que la cuenta nueva aparezca en la tabla
  await cargarCuentas();
  // El servidor devuelve la cuenta creada junto con su rol
  return `Cuenta creada: ${u.nombre} ${u.apellido} (${u.rol}).`;
});
// Formulario "Nueva linea de investigacion": solo el administrador puede enviarlo.
// No basta con esconder el bloque: el servidor tambien lo exige con requiereRol('administrador').
conectarFormulario('form-linea', 'aviso-linea', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('l-nombre').value });
  // Las lineas se leen al abrir "Elige tu espacio" (para crear un grupo), por eso aqui no hay ninguna lista que recargar
  return `Línea creada: ${l.nombre}.`;
});