// admin.js - "Cuentas": crear cuentas (monitor, docente, administrador) y lineas (administrador).

// Al abrir la pestana: muestra mi rol, los roles que puedo crear y la lista de cuentas.
async function cargarCuentas() {
  const actual = roles.find((r) => r.nombre === sesion.rol);
  $('descripcion-rol').textContent = actual ? `Tu rol: ${actual.nombre}. ${actual.descripcion}` : '';
  // Solo se pueden crear cuentas de un rol MAS BAJO que el propio (el nivel es un numero: a mayor numero, mas poder)
  const miNivel = roles.find((r) => r.nombre === sesion.rol)?.nivel ?? 0;
  opciones('u-rol', roles.filter((r) => r.nivel < miNivel), 'nombre', 'nombre');
  // El bloque para crear lineas solo lo ve el administrador
  $('bloque-linea').hidden = !esAdmin();
  const usuarios = await api('/usuarios');
  tabla('tabla-usuarios', usuarios, [['Nombre', 'nombre'], ['Apellido', 'apellido'], ['Correo', 'email'], ['Rol', 'rol']]);
}
// Registra la funcion para que corra al abrir la pestana "Cuentas"
secciones.admin = cargarCuentas;

// Formulario "Crear una cuenta": manda los datos al servidor y recarga la lista
conectarFormulario('form-usuario', 'aviso-usuario', async () => {
  const u = await enviarJSON('/usuarios', {
    nombre: $('u-nombre').value, apellido: $('u-apellido').value, email: $('u-email').value,
    clave: $('u-clave').value, rol: $('u-rol').value,
  });
  await cargarCuentas();
  return `Cuenta creada: ${u.nombre} ${u.apellido} (${u.rol}).`;
});
// Formulario "Nueva linea de investigacion": solo el administrador puede enviarlo
conectarFormulario('form-linea', 'aviso-linea', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('l-nombre').value });
  return `Línea creada: ${l.nombre}.`;
});