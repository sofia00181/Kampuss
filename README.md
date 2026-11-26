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
2. Crea una base de datos llamada `kampuss` y ejecuta el archivo `db/modelo_kampuss.sql`.
3. Entra a la carpeta `server` y crea un archivo `.env` con los datos de tu base de datos (este archivo es privado y no se sube a GitHub).
4. En la carpeta `server`, instala lo necesario con `npm install`.
5. Crea la cuenta de administrador con `node crear_admin.js`.
6. Inicia el servidor con `node server.js` y abre `http://localhost:4000` en el navegador.