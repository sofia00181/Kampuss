// admin.js - pestaña "Cuentas": permite crear cuentas a monitores, docentes y administradores.
// Cada persona solo puede crear cuentas de roles con un nivel inferior al suyo.
// También permite crear líneas de investigación, pero esta opción es exclusiva del administrador.

// Cuando se abre la pestaña, muestra el rol de la persona, los roles que puede crear y las cuentas registradas.
async function cargarCuentas() {
  // Busca el rol de la persona que inició sesión para mostrar su nombre y descripción.
  const actual = roles.find((r) => r.nombre === sesion.rol);
  $('descripcion-rol').textContent = actual ? `Tu rol: ${actual.nombre}. ${actual.descripcion}` : '';
  // Cada rol tiene un nivel. Para crear una cuenta, el nivel del nuevo usuario debe ser menor al propio.
  // El servidor también revisa esta condición cuando recibe la solicitud; aquí se usa para mostrar solo las opciones permitidas.
  // Si no se encuentra el rol de la persona, se toma el nivel 0 y no se muestran opciones para crear cuentas.
  const miNivel = roles.find((r) => r.nombre === sesion.rol)?.nivel ?? 0;
  // Muestra en el selector únicamente los roles que tienen un nivel inferior al de la persona que inició sesión.
  opciones('u-rol', roles.filter((r) => r.nivel < miNivel), 'nombre', 'nombre');
  // La opción para crear líneas de investigación aparece únicamente para el administrador.
  $('bloque-linea').hidden = !esAdmin();
  // Consulta al servidor las cuentas activas y muestra sus datos en la tabla, sin incluir las contraseñas.
  const usuarios = await api('/usuarios');
  tabla('tabla-usuarios', usuarios, [['Nombre', 'nombre'], ['Apellido', 'apellido'], ['Correo', 'email'], ['Rol', 'rol']]);
}
// Relaciona esta función con la sección de cuentas para que se ejecute cada vez que se abre esa pestaña.
secciones.admin = cargarCuentas;

// Formulario para crear cuentas. Envía la información al servidor y actualiza la tabla cuando termina.
// Mientras se procesa el formulario, se muestra un mensaje indicando si la operación salió bien o si ocurrió un error.
conectarFormulario('form-usuario', 'aviso-usuario', async () => {
  const u = await enviarJSON('/usuarios', {
    nombre: $('u-nombre').value, apellido: $('u-apellido').value, email: $('u-email').value,
    clave: $('u-clave').value, rol: $('u-rol').value,
  });
  // Consulta nuevamente las cuentas para que el nuevo usuario también aparezca en la tabla.
  await cargarCuentas();
  // Muestra el nombre, apellido y rol de la cuenta que se acaba de crear.
  return `Cuenta creada: ${u.nombre} ${u.apellido} (${u.rol}).`;
});

// Formulario para registrar una nueva línea de investigación. Esta opción solo está disponible para el administrador.
// Aunque el formulario esté oculto para los demás roles, el servidor también verifica que quien lo envía sea administrador.
conectarFormulario('form-linea', 'aviso-linea', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('l-nombre').value });
  // Las líneas creadas se consultan al momento de elegir un espacio para crear un grupo, por eso no es necesario actualizar una lista aquí.
  return `Línea creada: ${l.nombre}.`;
});