-- datos_iniciales.sql - datos que Kampuss necesita desde el primer dia (roles, permisos y tipos de producto).
-- Se corre UNA vez, DESPUES de estructura_sofia.sql, sobre una base vacia.

BEGIN;
INSERT INTO rol (nombre, descripcion, nivel) VALUES
  ('estudiante',    'Estudiante semillerista. Es el rol por defecto de quien se registra solo.', 1),
  ('monitor',       'Estudiante dinamizador o monitor de investigacion. Puede registrar cuentas de estudiantes.', 2),
  ('docente',       'Docente lider o de apoyo del semillero. Puede registrar cuentas de monitores y estudiantes.', 3),
  ('administrador', 'Equipo que administra la plataforma. Puede todo lo anterior y administrar usuarios.', 4);
INSERT INTO permiso (codigo, descripcion) VALUES
  ('crear_cuentas',       'Abrir "Nueva cuenta" y registrar cuentas de un rol inferior al propio.'),
  ('gestionar_usuarios',  'Cambiar roles, inactivar y reactivar cuentas.'),
  ('ver_bitacora',        'Consultar la bitacora de quien hizo que.'),
  ('crear_semilleros',    'Crear semilleros.'),
  ('gestionar_tipologias','Administrar el catalogo de tipologias de productos.');
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p ON
     (p.codigo = 'crear_cuentas' AND r.nombre IN ('monitor', 'docente', 'administrador'))
  OR (p.codigo = 'crear_semilleros' AND r.nombre IN ('docente', 'administrador'))
  OR (p.codigo IN ('gestionar_usuarios', 'ver_bitacora', 'gestionar_tipologias') AND r.nombre = 'administrador');
INSERT INTO tipologia_producto (categoria, numeral, nombre) VALUES
  ('nuevo_conocimiento',       '2.2.1.1',    'Artículos de investigación'),
  ('nuevo_conocimiento',       '2.2.1.2',    'Notas científicas'),
  ('nuevo_conocimiento',       '2.2.1.3',    'Libros resultado de investigación'),
  ('nuevo_conocimiento',       '2.2.1.4',    'Capítulos en libro resultado de investigación'),
  ('desarrollo_tecnologico',   '2.2.2.1.3',  'Software'),
  ('apropiacion_social',       '2.2.3.3.1.1','Proceso de apropiación social para el fortalecimiento o solución de asuntos de interés social'),
  ('apropiacion_social',       '2.2.3.3.1.2','Proceso de apropiación social para insumos de política pública y normatividad'),
  ('divulgacion_publica',      '2.2.3.4.1.1','Eventos científicos con componente de apropiación'),
  ('divulgacion_publica',      '2.2.3.4.1.2','Participaciones en redes de conocimiento'),
  ('divulgacion_publica',      '2.2.3.4.1.5','Documentos de trabajo (working papers)'),
  ('divulgacion_publica',      '2.2.3.4.1.9','Informes técnicos'),
  ('formacion_recurso_humano', '2.2.4.3',    'Direcciones de trabajo de grado de pregrado'),
  ('formacion_recurso_humano', '2.2.4.4',    'Proyectos de investigación y desarrollo'),
  ('formacion_recurso_humano', '2.2.4.5',    'Proyectos de extensión y de responsabilidad social en CTeI'),
  ('formacion_recurso_humano', '2.2.4.7',    'Acompañamientos y asesorías de línea Ondas');

-- Permiso para crear grupos (lo pueden usar docente y administrador)
INSERT INTO permiso (codigo, descripcion)
VALUES ('crear_grupos', 'Crear un grupo de investigacion y su espacio de trabajo.');
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT r.id, p.id FROM rol r JOIN permiso p ON p.codigo = 'crear_grupos' WHERE r.nombre IN ('docente', 'administrador');

COMMIT;