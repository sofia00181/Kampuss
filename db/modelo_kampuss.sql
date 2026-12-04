-- =====================================================================
-- Kampuss - modelo de la base de datos (PostgreSQL): tablas, indices, reglas, disparadores y datos iniciales.
-- Convenciones: las tablas de negocio no se borran, se inactivan (activo = false, guardando quien y cuando);
-- las llaves foraneas (REFERENCES) impiden apuntar a filas que no existen y las reglas CHECK validan el formato de los datos.
-- =====================================================================

-- 1. rol: Los cuatro roles con su nivel.
CREATE TABLE rol (
  id integer generated always as identity PRIMARY KEY,
  nombre varchar(20) NOT NULL unique,
  descripcion varchar(200) NOT NULL,
  nivel smallint NOT NULL unique,
  CONSTRAINT ck_rol_nivel CHECK (nivel BETWEEN 1 AND 4)
);

-- 2. permiso: Acciones que un rol puede hacer.
CREATE TABLE permiso (
  id integer generated always as identity PRIMARY KEY,
  codigo varchar(50) NOT NULL unique,
  descripcion varchar(200) NOT NULL
);

-- 3. rol_permiso: Que permisos tiene cada rol.
CREATE TABLE rol_permiso (
  rol_id integer NOT NULL REFERENCES rol(id),
  permiso_id integer NOT NULL REFERENCES permiso(id),
  PRIMARY KEY (rol_id, permiso_id)
);

-- 4. usuario: Cuentas de personas, con su ORCID y enlace al CvLAC.
CREATE TABLE usuario (
  id integer generated always as identity PRIMARY KEY,
  nombre varchar(50) NOT NULL,
  apellido varchar(50) NOT NULL,
  email varchar(100) NOT NULL unique,
  password_hash varchar(255) NOT NULL,
  rol_id integer NOT NULL REFERENCES rol(id),
  orcid varchar(19) unique,  -- ORCID: 4 grupos de 4 digitos; el ultimo caracter puede ser X. Opcional.
  enlace_cvlac varchar(500),  -- Enlace al CvLAC de la persona. Opcional.
  registrado_por integer REFERENCES usuario(id),
  fecha_registro timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  -- El correo se guarda en minusculas y sin espacios, y debe tener la forma algo@algo.algo.
  CONSTRAINT ck_usuario_email CHECK (email = lower(btrim(email)) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  CONSTRAINT ck_usuario_orcid CHECK (orcid IS NULL OR orcid ~ '^[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$'),
  CONSTRAINT ck_usuario_enlace_cvlac CHECK (enlace_cvlac IS NULL OR enlace_cvlac ~ '^https?://'),
  CONSTRAINT ck_usuario_nombre CHECK (btrim(nombre) <> '' AND btrim(apellido) <> ''),
  CONSTRAINT ck_usuario_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 5. token_recuperacion: Enlaces temporales para recuperar o crear la contrasena.
CREATE TABLE token_recuperacion (
  id integer generated always as identity PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuario(id),
  token_hash char(64) NOT NULL unique,
  expira_en timestamptz NOT NULL,
  usado boolean NOT NULL default false,
  fecha_creacion timestamptz NOT NULL default now(),
  -- La fecha de vencimiento debe ser posterior a la de creacion.
  CONSTRAINT ck_token_vigencia CHECK (expira_en > fecha_creacion)
);

-- 6. linea_investigacion: Linea de investigacion (tema general).
CREATE TABLE linea_investigacion (
  id integer generated always as identity PRIMARY KEY,
  nombre varchar(100) NOT NULL,
  creado_por integer NOT NULL REFERENCES usuario(id),
  fecha_creacion timestamptz NOT NULL default now(),
  CONSTRAINT ck_linea_nombre CHECK (nombre = btrim(nombre) AND length(nombre) >= 3)
);

-- 7. grupo_investigacion: Grupo de investigacion, dentro de una linea.
CREATE TABLE grupo_investigacion (
  id integer generated always as identity PRIMARY KEY,
  nombre varchar(100) NOT NULL,
  linea_id integer NOT NULL REFERENCES linea_investigacion(id),
  creado_por integer NOT NULL REFERENCES usuario(id),
  fecha_creacion timestamptz NOT NULL default now(),
  CONSTRAINT ck_grupo_nombre CHECK (nombre = btrim(nombre) AND length(nombre) >= 3)
);

-- 8. semillero: Semillero; su grupo es opcional.
CREATE TABLE semillero (
  id integer generated always as identity PRIMARY KEY,
  nombre varchar(100) NOT NULL,
  tipo varchar(15) NOT NULL,
  grupo_id integer REFERENCES grupo_investigacion(id),
  objetivo varchar(500) NOT NULL,
  creado_por integer NOT NULL REFERENCES usuario(id),
  fecha_creacion timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT ck_semillero_nombre CHECK (nombre = btrim(nombre) AND length(nombre) >= 3),
  CONSTRAINT ck_semillero_tipo CHECK (tipo IN ('exploracion','profundizacion')),
  CONSTRAINT ck_semillero_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 9. semillero_integrante: Personas del semillero y su papel.
CREATE TABLE semillero_integrante (
  id integer generated always as identity PRIMARY KEY,
  semillero_id integer NOT NULL REFERENCES semillero(id),
  usuario_id integer NOT NULL REFERENCES usuario(id),
  rol_semillero varchar(15) NOT NULL,
  agregado_por integer NOT NULL REFERENCES usuario(id),
  fecha_union timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT uq_sem_integrante UNIQUE (semillero_id, usuario_id),
  CONSTRAINT ck_sem_integrante_rol CHECK (rol_semillero IN ('lider','dinamizador','integrante','apoyo')),
  -- Quien tiene el papel de lider debe estar activo.
  CONSTRAINT ck_sem_integrante_lider_activo CHECK (rol_semillero <> 'lider' OR activo),
  CONSTRAINT ck_sem_integrante_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 10. proyecto_investigacion: El proyecto: su grupo, fecha de inicio y fase.
CREATE TABLE proyecto_investigacion (
  id integer generated always as identity PRIMARY KEY,
  nombre varchar(150) NOT NULL,
  descripcion varchar(500),
  grupo_id integer NOT NULL REFERENCES grupo_investigacion(id),
  usuario_id integer NOT NULL REFERENCES usuario(id),
  fecha_inicio date NOT NULL,
  fase varchar(15) NOT NULL default 'formulacion',
  fecha_registro timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT ck_proyecto_fase CHECK (fase IN ('formulacion','en_ejecucion','resultados','cerrado')),
  CONSTRAINT ck_proyecto_nombre CHECK (btrim(nombre) <> ''),
  CONSTRAINT ck_proyecto_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 11. proyecto_integrante: Equipo del proyecto: responsable y coinvestigadores.
CREATE TABLE proyecto_integrante (
  id integer generated always as identity PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyecto_investigacion(id),
  usuario_id integer NOT NULL REFERENCES usuario(id),
  rol varchar(15) NOT NULL,
  agregado_por integer NOT NULL REFERENCES usuario(id),
  fecha_union timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT uq_integrante_proyecto_usuario UNIQUE (proyecto_id, usuario_id),
  CONSTRAINT ck_integrante_rol CHECK (rol IN ('responsable','coinvestigador')),
  -- El responsable del proyecto debe estar activo.
  CONSTRAINT ck_integrante_responsable_activo CHECK (rol <> 'responsable' OR activo),
  CONSTRAINT ck_integrante_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 12. proyecto_semillero: tabla puente: que proyecto esta asignado a que semillero (un proyecto puede estar en varios semilleros y un semillero puede tener varios proyectos).
CREATE TABLE proyecto_semillero (
  id integer generated always as identity PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyecto_investigacion(id),
  semillero_id integer NOT NULL REFERENCES semillero(id),
  asignado_por integer NOT NULL REFERENCES usuario(id),
  fecha_asignacion timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT ck_proy_sem_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 13. perfil_cvlac: Control del CvLAC de cada persona (fecha, certificado, aval).
CREATE TABLE perfil_cvlac (
  id integer generated always as identity PRIMARY KEY,
  usuario_id integer NOT NULL unique REFERENCES usuario(id),
  fecha_ultima_actualizacion date NOT NULL,
  certificado boolean NOT NULL default false,
  fecha_certificacion date,
  avalado_institucion boolean NOT NULL default false,
  fecha_aval date,
  fecha_declaracion_veracidad date,
  fecha_creacion timestamptz NOT NULL default now(),
  fecha_modificacion timestamptz NOT NULL default now(),
  CONSTRAINT ck_cvlac_certificado CHECK (NOT certificado OR fecha_certificacion IS NOT NULL),
  CONSTRAINT ck_cvlac_aval CHECK (NOT avalado_institucion OR fecha_aval IS NOT NULL)
);

-- 14. vinculacion_gruplac: Personas vinculadas al GrupLAC de un grupo.
CREATE TABLE vinculacion_gruplac (
  id integer generated always as identity PRIMARY KEY,
  grupo_id integer NOT NULL REFERENCES grupo_investigacion(id),
  usuario_id integer NOT NULL REFERENCES usuario(id),
  fecha_vinculacion date NOT NULL,
  vinculado_por integer NOT NULL REFERENCES usuario(id),
  fecha_registro timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT uq_vinculacion_grupo_usuario UNIQUE (grupo_id, usuario_id),
  CONSTRAINT ck_vinculacion_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 15. tipologia_producto: Catalogo de tipologias de producto (MinCiencias).
CREATE TABLE tipologia_producto (
  id integer generated always as identity PRIMARY KEY,
  categoria varchar(30) NOT NULL,
  numeral varchar(20),  -- Numeral del producto en el Anexo 1 del modelo de MinCiencias 2024 (ej. 2.2.1.1).
  nombre varchar(120) NOT NULL,
  creado_por integer REFERENCES usuario(id),
  fecha_creacion timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT ck_tipologia_categoria CHECK (categoria IN ('nuevo_conocimiento','desarrollo_tecnologico','apropiacion_social','divulgacion_publica','formacion_recurso_humano')),
  CONSTRAINT ck_tipologia_nombre CHECK (nombre = btrim(nombre) AND length(nombre) >= 3),
  CONSTRAINT ck_tipologia_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 16. producto_investigacion: Producto del semillero, con su estado.
CREATE TABLE producto_investigacion (
  id integer generated always as identity PRIMARY KEY,
  semillero_id integer NOT NULL REFERENCES semillero(id),
  proyecto_id integer REFERENCES proyecto_investigacion(id),
  tipologia_id integer NOT NULL REFERENCES tipologia_producto(id),
  titulo varchar(200) NOT NULL,
  resumen varchar(500),
  fecha_producto date NOT NULL,
  enlace_producto varchar(500),
  doi varchar(150),
  issn char(9),
  creado_por integer NOT NULL REFERENCES usuario(id),
  estado varchar(15) NOT NULL default 'borrador',
  ronda_validacion smallint NOT NULL default 0,
  enviado_por integer REFERENCES usuario(id),
  fecha_envio_validacion timestamptz,
  validado_por integer REFERENCES usuario(id),
  fecha_validacion timestamptz,
  registrado_gruplac boolean NOT NULL default false,
  fecha_gruplac date,
  registrado_gruplac_por integer REFERENCES usuario(id),
  fecha_creacion timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT ck_producto_titulo CHECK (btrim(titulo) <> ''),
  CONSTRAINT ck_producto_enlace CHECK (enlace_producto IS NULL OR enlace_producto ~ '^https?://'),
  -- El DOI empieza por 10. seguido de 4 a 9 digitos, una barra y texto sin espacios.
  CONSTRAINT ck_producto_doi CHECK (doi IS NULL OR doi ~ '^10\.[0-9]{4,9}/[^[:space:]]+$'),
  -- El ISSN son 4 digitos, un guion, 3 digitos y un ultimo digito o X.
  CONSTRAINT ck_producto_issn CHECK (issn IS NULL OR issn ~ '^[0-9]{4}-[0-9]{3}[0-9X]$'),
  CONSTRAINT ck_producto_estado CHECK (estado IN ('borrador','en_validacion','devuelto','validado')),
  -- Si el producto ya salio de borrador, debe tener la ronda de validacion (1 o mas), quien lo envio y cuando.
  CONSTRAINT ck_producto_envio CHECK (estado = 'borrador' OR (ronda_validacion >= 1 AND enviado_por IS NOT NULL AND fecha_envio_validacion IS NOT NULL)),
  -- Un producto validado exige quien lo valido y cuando; en cualquier otro estado esos dos datos deben estar vacios.
  CONSTRAINT ck_producto_validacion CHECK ((estado = 'validado' AND validado_por IS NOT NULL AND fecha_validacion IS NOT NULL) OR (estado <> 'validado' AND validado_por IS NULL AND fecha_validacion IS NULL)),
  -- Solo un producto validado puede marcarse como registrado en GrupLAC, con su fecha y quien lo registro.
  CONSTRAINT ck_producto_gruplac CHECK (NOT registrado_gruplac OR (estado = 'validado' AND fecha_gruplac IS NOT NULL AND registrado_gruplac_por IS NOT NULL)),
  CONSTRAINT ck_producto_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 17. producto_autor: Autores de un producto y si ya lo cargaron al CvLAC.
CREATE TABLE producto_autor (
  id integer generated always as identity PRIMARY KEY,
  producto_id integer NOT NULL REFERENCES producto_investigacion(id),
  usuario_id integer NOT NULL REFERENCES usuario(id),
  registrado_cvlac boolean NOT NULL default false,
  fecha_cvlac date,
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  CONSTRAINT uq_autor_producto_usuario UNIQUE (producto_id, usuario_id),
  -- Si el autor ya cargo el producto al CvLAC (registrado_cvlac), debe tener la fecha en que lo cargo.
  CONSTRAINT ck_autor_cvlac CHECK (NOT registrado_cvlac OR fecha_cvlac IS NOT NULL),
  CONSTRAINT ck_autor_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 18. evidencia: Soporte (archivo o enlace) de un producto, un semillero (carta) o un grupo (certificacion).
CREATE TABLE evidencia (
  id integer generated always as identity PRIMARY KEY,
  producto_id integer REFERENCES producto_investigacion(id),
  semillero_id integer REFERENCES semillero(id),  -- Carta de aprobacion del semillero.
  grupo_id integer REFERENCES grupo_investigacion(id),  -- Certificacion del grupo.
  nombre varchar(100) NOT NULL,
  archivo varchar(255),
  enlace_externo varchar(500),
  usuario_id integer NOT NULL REFERENCES usuario(id),
  fecha_subida timestamptz NOT NULL default now(),
  activo boolean NOT NULL default true,
  inactivado_por integer REFERENCES usuario(id),
  fecha_inactivacion timestamptz,
  -- num_nonnulls cuenta cuantas de las tres columnas tienen valor: debe ser exactamente una (la evidencia es de un producto, de un semillero o de un grupo).
  CONSTRAINT ck_evidencia_un_destino CHECK (num_nonnulls(producto_id, semillero_id, grupo_id) = 1),
  CONSTRAINT ck_evidencia_nombre CHECK (length(btrim(nombre)) >= 3),
  CONSTRAINT ck_evidencia_archivo_o_enlace CHECK (archivo IS NOT NULL OR enlace_externo IS NOT NULL),
  CONSTRAINT ck_evidencia_enlace CHECK (enlace_externo IS NULL OR enlace_externo ~ '^https?://'),
  CONSTRAINT ck_evidencia_inactivacion CHECK (activo OR (inactivado_por IS NOT NULL AND fecha_inactivacion IS NOT NULL))
);

-- 19. bitacora: Registro de solo lectura de quien hizo que.
CREATE TABLE bitacora (
  id bigint generated always as identity PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuario(id),
  rol_usuario varchar(20) NOT NULL,
  accion varchar(30) NOT NULL,
  entidad varchar(50) NOT NULL,
  entidad_id integer,
  detalle varchar(500),
  fecha timestamptz NOT NULL default now()
);

-- ---------------------------------------------------------------------
-- INDICES
-- ---------------------------------------------------------------------

-- Un indice acelera las consultas que buscan, unen u ordenan por esa columna. Los indices UNIQUE ademas impiden valores repetidos.
CREATE INDEX idx_usuario_rol ON usuario (rol_id);
CREATE INDEX idx_token_usuario ON token_recuperacion (usuario_id);
-- lower(nombre) hace que el nombre sea unico sin importar mayusculas: en toda la tabla para las lineas, dentro de la linea para los grupos y dentro del grupo para los semilleros.
-- Un semillero sin grupo (grupo_id vacio) no se compara con otros: PostgreSQL trata cada valor vacio (NULL) como distinto.
CREATE UNIQUE INDEX uq_linea_nombre ON linea_investigacion (lower(nombre));
CREATE UNIQUE INDEX uq_grupo_nombre_linea ON grupo_investigacion (linea_id, lower(nombre));
CREATE UNIQUE INDEX uq_semillero_nombre_grupo ON semillero (grupo_id, lower(nombre));
-- Indices unicos parciales (WHERE): solo cuentan las filas que cumplen la condicion. Un semillero tiene un solo lider activo.
CREATE UNIQUE INDEX uq_un_lider_activo ON semillero_integrante (semillero_id) WHERE rol_semillero = 'lider' AND activo;
CREATE INDEX idx_sem_integrante_usuario ON semillero_integrante (usuario_id);
CREATE INDEX idx_proyecto_grupo ON proyecto_investigacion (grupo_id);
CREATE INDEX idx_proyecto_responsable ON proyecto_investigacion (usuario_id);
-- Un proyecto tiene un solo responsable activo.
CREATE UNIQUE INDEX uq_un_responsable_activo ON proyecto_integrante (proyecto_id) WHERE rol = 'responsable' AND activo;
CREATE INDEX idx_integrante_usuario ON proyecto_integrante (usuario_id);
-- Un proyecto no se puede asignar dos veces al mismo semillero mientras la asignacion este activa.
CREATE UNIQUE INDEX uq_proyecto_semillero_activo ON proyecto_semillero (proyecto_id, semillero_id) WHERE activo;
CREATE INDEX idx_proy_sem_semillero ON proyecto_semillero (semillero_id);
CREATE INDEX idx_vinculacion_usuario ON vinculacion_gruplac (usuario_id);
CREATE UNIQUE INDEX uq_tipologia_nombre ON tipologia_producto (lower(nombre));
CREATE INDEX idx_producto_semillero ON producto_investigacion (semillero_id, estado);
CREATE INDEX idx_producto_proyecto ON producto_investigacion (proyecto_id);
CREATE INDEX idx_producto_tipologia ON producto_investigacion (tipologia_id);
CREATE INDEX idx_autor_usuario ON producto_autor (usuario_id);
-- Indices parciales: solo guardan las filas donde la columna tiene valor, porque cada evidencia pertenece a una sola de las tres cosas (producto, semillero o grupo).
CREATE INDEX idx_evidencia_producto ON evidencia (producto_id) WHERE producto_id IS NOT NULL;
CREATE INDEX idx_evidencia_semillero ON evidencia (semillero_id) WHERE semillero_id IS NOT NULL;
CREATE INDEX idx_evidencia_grupo ON evidencia (grupo_id) WHERE grupo_id IS NOT NULL;
-- fecha DESC deja las fechas ordenadas de la mas reciente a la mas antigua.
CREATE INDEX idx_bitacora_fecha ON bitacora (fecha DESC);
CREATE INDEX idx_bitacora_usuario ON bitacora (usuario_id);
CREATE INDEX idx_bitacora_accion ON bitacora (accion);

-- ---------------------------------------------------------------------
-- BITACORA DE SOLO LECTURA: no se puede modificar ni borrar.
-- Un disparador (trigger) corre antes de cada UPDATE o DELETE sobre bitacora y lanza un error, asi que solo se pueden agregar filas (INSERT).
-- TG_OP dice cual operacion se intento.
-- ---------------------------------------------------------------------
CREATE FUNCTION bitacora_solo_insercion() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La bitacora es de solo lectura: no se permite % de registros.', TG_OP;
END;
$$;

CREATE TRIGGER trg_bitacora_solo_insercion
  BEFORE UPDATE OR DELETE ON bitacora
  FOR EACH ROW EXECUTE FUNCTION bitacora_solo_insercion();

-- ---------------------------------------------------------------------
-- NADA SE BORRA, SE INACTIVA
-- Un solo disparador general (impedir_borrado) para las tablas de negocio: si alguien intenta un DELETE,
-- la base lo bloquea con un error en vez de borrar la fila; para quitar algo se pone activo = false.
-- TG_TABLE_NAME es el nombre de la tabla donde se intento borrar.
-- token_recuperacion y bitacora quedan fuera: los tokens se limpian con limpiar_tokens() y la bitacora tiene su propio disparador.
-- ---------------------------------------------------------------------
CREATE FUNCTION impedir_borrado() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'En % no se borra: se inactiva.', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_rol_no_borrar BEFORE DELETE ON rol
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_permiso_no_borrar BEFORE DELETE ON permiso
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_rol_permiso_no_borrar BEFORE DELETE ON rol_permiso
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_usuario_no_borrar BEFORE DELETE ON usuario
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_linea_investigacion_no_borrar BEFORE DELETE ON linea_investigacion
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_grupo_investigacion_no_borrar BEFORE DELETE ON grupo_investigacion
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_semillero_no_borrar BEFORE DELETE ON semillero
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_semillero_integrante_no_borrar BEFORE DELETE ON semillero_integrante
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_proyecto_investigacion_no_borrar BEFORE DELETE ON proyecto_investigacion
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_proyecto_integrante_no_borrar BEFORE DELETE ON proyecto_integrante
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_proyecto_semillero_no_borrar BEFORE DELETE ON proyecto_semillero
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_perfil_cvlac_no_borrar BEFORE DELETE ON perfil_cvlac
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_vinculacion_gruplac_no_borrar BEFORE DELETE ON vinculacion_gruplac
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_tipologia_producto_no_borrar BEFORE DELETE ON tipologia_producto
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_producto_investigacion_no_borrar BEFORE DELETE ON producto_investigacion
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_producto_autor_no_borrar BEFORE DELETE ON producto_autor
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
CREATE TRIGGER trg_evidencia_no_borrar BEFORE DELETE ON evidencia
  FOR EACH ROW EXECUTE FUNCTION impedir_borrado();

-- ---------------------------------------------------------------------
-- LIMPIEZA DE TOKENS
-- Unica excepcion a "nada se borra": los tokens no son datos del negocio.
-- Borra los tokens vencidos o ya usados y devuelve cuantos borro.
-- server.js la llama cuando se enciende el servidor y despues cada 6 horas.
-- ---------------------------------------------------------------------
CREATE FUNCTION limpiar_tokens() RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE borrados integer;
BEGIN
  DELETE FROM token_recuperacion WHERE usado OR expira_en < now();
  GET DIAGNOSTICS borrados = ROW_COUNT;
  RETURN borrados;
END;
$$;

-- ---------------------------------------------------------------------
-- SEGURIDAD: RLS (Row Level Security, seguridad por fila) activado sin politicas.
-- Con RLS activo y sin politicas, un rol comun no puede leer ni cambiar filas; el dueno de la tabla y el superusuario si pasan.
-- ---------------------------------------------------------------------
ALTER TABLE rol ENABLE ROW LEVEL SECURITY;
ALTER TABLE permiso ENABLE ROW LEVEL SECURITY;
ALTER TABLE rol_permiso ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE token_recuperacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE linea_investigacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupo_investigacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE semillero ENABLE ROW LEVEL SECURITY;
ALTER TABLE semillero_integrante ENABLE ROW LEVEL SECURITY;
ALTER TABLE proyecto_investigacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE proyecto_integrante ENABLE ROW LEVEL SECURITY;
ALTER TABLE proyecto_semillero ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfil_cvlac ENABLE ROW LEVEL SECURITY;
ALTER TABLE vinculacion_gruplac ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipologia_producto ENABLE ROW LEVEL SECURITY;
ALTER TABLE producto_investigacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE producto_autor ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE bitacora ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- DATOS INICIALES: roles, permisos y tipologias que Kampuss necesita desde el primer dia.
-- db/datos_iniciales.sql carga los mismos datos y ademas agrega el permiso crear_grupos.
-- ---------------------------------------------------------------------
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

-- Tipologias del Anexo 1 del modelo de MinCiencias 2024 (Convocatoria 957).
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
