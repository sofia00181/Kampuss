// admin.js - "Cuentas": crear cuentas (monitor, docente, administrador) y lineas (administrador).
async function cargarCuentas() {
  const actual = roles.find((r) => r.nombre === sesion.rol);
  $('descripcion-rol').textContent = actual ? `Tu rol: ${actual.nombre}. ${actual.descripcion}` : '';
  const miNivel = roles.find((r) => r.nombre === sesion.rol)?.nivel ?? 0;
  opciones('u-rol', roles.filter((r) => r.nivel < miNivel), 'nombre', 'nombre');
  $('bloque-linea').hidden = !esAdmin();
  const usuarios = await api('/usuarios');
  tabla('tabla-usuarios', usuarios, [['Nombre', 'nombre'], ['Apellido', 'apellido'], ['Correo', 'email'], ['Rol', 'rol']]);
}
secciones.admin = cargarCuentas;

conectarFormulario('form-usuario', 'aviso-usuario', async () => {
  const u = await enviarJSON('/usuarios', {
    nombre: $('u-nombre').value, apellido: $('u-apellido').value, email: $('u-email').value,
    clave: $('u-clave').value, rol: $('u-rol').value,
  });
  await cargarCuentas();
  return `Cuenta creada: ${u.nombre} ${u.apellido} (${u.rol}).`;
});
conectarFormulario('form-linea', 'aviso-linea', async () => {
  const l = await enviarJSON('/lineas', { nombre: $('l-nombre').value });
  return `Línea creada: ${l.nombre}.`;
});