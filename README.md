# Kampuss

Kampuss es una plataforma web para organizar grupos y semilleros de investigación. Cada grupo o semillero tiene su propio espacio, donde se ve solo lo suyo: proyectos, productos de investigación y documentos.

Proyecto de la materia Desarrollo de Software II, Universidad del Valle, sede Caicedonia.

## Qué permite hacer

- Crear una cuenta y entrar a un grupo o semillero con un código de unión.
- Crear grupos, semilleros y líneas de investigación.
- Registrar proyectos y productos de investigación (artículos, software, informes).
- Guardar la carta del semillero y la certificación del grupo como enlaces.
- Ver quiénes están en cada espacio y cambiarles el papel (líder, dinamizador, integrante, apoyo).
- Llevar el seguimiento del perfil CvLAC y ORCID de cada persona.

## Equipo

- Sofía Moreno Salas
- Jessica Salgado

## Tecnologías

- Servidor: Node.js y Express
- Base de datos: PostgreSQL
- Pantallas: HTML, CSS y JavaScript

## Cómo correrlo en tu computador

1. Instala Node.js y PostgreSQL.
2. Crea una base de datos vacía llamada `kampuss`.
3. En ella ejecuta, en este orden, los dos archivos de la carpeta `db`:
   1. `estructura_sofia.sql` (crea las 21 tablas, las reglas y los triggers).
   2. `datos_iniciales.sql` (carga los roles, los permisos y los tipos de producto; sin esto no se puede ni registrar una cuenta).
4. Entra a la carpeta `server` y crea un archivo `.env` con estos datos (es privado y no se sube a GitHub):
   - `PORT=4000`
   - `DATABASE_URL=postgres://postgres:TU_CLAVE@localhost:5432/kampuss`
   - `JWT_SECRET=una_frase_larga_inventada`
   - `APP_URL=http://localhost:4000`
   - Opcional, para que lleguen correos reales: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` y `CORREO_DE`. Si no los pones, el correo solo se escribe en la consola.
5. En la carpeta `server`, instala lo necesario con `npm install`.
6. Crea la cuenta de administrador con `node crear_admin.js`.
7. Inicia el servidor con `node server.js` y abre `http://localhost:4000` en el navegador.

## Importante: cada computador tiene su propia base de datos

Los códigos de unión, las cuentas y los datos que creas viven solo en la base de datos de tu computador. Un código creado en el computador de una persona no existe en el de otra. Para probar la entrada con código, crea el grupo o semillero en tu propia base y usa ese código.