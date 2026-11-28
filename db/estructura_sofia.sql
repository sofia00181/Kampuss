--
-- PostgreSQL database dump
--

\restrict jy6FbxTDehCy3KCV4o3SXHvUf8ZXKdgs5rczlB5htdneUGtBa4LWciOOpEDGIVR

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: bitacora_solo_insercion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bitacora_solo_insercion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'La bitacora es de solo lectura: no se permite % de registros.', TG_OP;
END;
$$;


--
-- Name: impedir_borrado(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.impedir_borrado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'En % no se borra: se inactiva.', TG_TABLE_NAME;
END;
$$;


--
-- Name: limpiar_tokens(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.limpiar_tokens() RETURNS integer
    LANGUAGE plpgsql
    AS $$
DECLARE borrados integer;
BEGIN
  DELETE FROM token_recuperacion WHERE usado OR expira_en < now();
  GET DIAGNOSTICS borrados = ROW_COUNT;
  RETURN borrados;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: bitacora; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bitacora (
    id bigint NOT NULL,
    usuario_id integer NOT NULL,
    rol_usuario character varying(20) NOT NULL,
    accion character varying(30) NOT NULL,
    entidad character varying(50) NOT NULL,
    entidad_id integer,
    detalle character varying(500),
    fecha timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: bitacora_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.bitacora ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.bitacora_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: espacio; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.espacio (
    id integer NOT NULL,
    tipo character varying NOT NULL,
    grupo_id integer,
    semillero_id integer,
    codigo_union character varying NOT NULL,
    creado_por integer NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_espacio_destino CHECK (((((tipo)::text = 'grupo'::text) AND (grupo_id IS NOT NULL) AND (semillero_id IS NULL)) OR (((tipo)::text = 'semillero'::text) AND (semillero_id IS NOT NULL) AND (grupo_id IS NULL)))),
    CONSTRAINT ck_espacio_inactivado CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_espacio_tipo CHECK (((tipo)::text = ANY ((ARRAY['grupo'::character varying, 'semillero'::character varying])::text[])))
);


--
-- Name: espacio_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.espacio ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.espacio_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evidencia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evidencia (
    id integer NOT NULL,
    producto_id integer,
    semillero_id integer,
    grupo_id integer,
    nombre character varying(100) NOT NULL,
    archivo character varying(255),
    enlace_externo character varying(500),
    usuario_id integer NOT NULL,
    fecha_subida timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_evidencia_archivo_o_enlace CHECK (((archivo IS NOT NULL) OR (enlace_externo IS NOT NULL))),
    CONSTRAINT ck_evidencia_enlace CHECK (((enlace_externo IS NULL) OR ((enlace_externo)::text ~ '^https?://'::text))),
    CONSTRAINT ck_evidencia_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_evidencia_nombre CHECK ((length(btrim((nombre)::text)) >= 3)),
    CONSTRAINT ck_evidencia_un_destino CHECK ((num_nonnulls(producto_id, semillero_id, grupo_id) = 1))
);


--
-- Name: evidencia_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.evidencia ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.evidencia_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: grupo_investigacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.grupo_investigacion (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    linea_id integer NOT NULL,
    creado_por integer NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_grupo_nombre CHECK ((((nombre)::text = btrim((nombre)::text)) AND (length((nombre)::text) >= 3)))
);


--
-- Name: grupo_investigacion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.grupo_investigacion ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.grupo_investigacion_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: linea_investigacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.linea_investigacion (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    creado_por integer NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_linea_nombre CHECK ((((nombre)::text = btrim((nombre)::text)) AND (length((nombre)::text) >= 3)))
);


--
-- Name: linea_investigacion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.linea_investigacion ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.linea_investigacion_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: membresia; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.membresia (
    id integer NOT NULL,
    espacio_id integer NOT NULL,
    usuario_id integer NOT NULL,
    rol_espacio character varying NOT NULL,
    agregado_por integer NOT NULL,
    fecha_union timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_membresia_inactivada CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_membresia_lider_activo CHECK ((((rol_espacio)::text <> 'lider'::text) OR activo)),
    CONSTRAINT ck_membresia_rol CHECK (((rol_espacio)::text = ANY ((ARRAY['lider'::character varying, 'dinamizador'::character varying, 'integrante'::character varying, 'apoyo'::character varying])::text[])))
);


--
-- Name: membresia_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.membresia ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.membresia_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: perfil_cvlac; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.perfil_cvlac (
    id integer NOT NULL,
    usuario_id integer NOT NULL,
    fecha_ultima_actualizacion date NOT NULL,
    certificado boolean DEFAULT false NOT NULL,
    fecha_certificacion date,
    avalado_institucion boolean DEFAULT false NOT NULL,
    fecha_aval date,
    fecha_declaracion_veracidad date,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    fecha_modificacion timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_cvlac_aval CHECK (((NOT avalado_institucion) OR (fecha_aval IS NOT NULL))),
    CONSTRAINT ck_cvlac_certificado CHECK (((NOT certificado) OR (fecha_certificacion IS NOT NULL)))
);


--
-- Name: perfil_cvlac_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.perfil_cvlac ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.perfil_cvlac_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: permiso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permiso (
    id integer NOT NULL,
    codigo character varying(50) NOT NULL,
    descripcion character varying(200) NOT NULL
);


--
-- Name: permiso_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.permiso ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.permiso_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: producto_autor; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.producto_autor (
    id integer NOT NULL,
    producto_id integer NOT NULL,
    usuario_id integer NOT NULL,
    registrado_cvlac boolean DEFAULT false NOT NULL,
    fecha_cvlac date,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    ultimo_aviso timestamp with time zone,
    CONSTRAINT ck_autor_cvlac CHECK (((NOT registrado_cvlac) OR (fecha_cvlac IS NOT NULL))),
    CONSTRAINT ck_autor_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL))))
);


--
-- Name: producto_autor_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.producto_autor ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.producto_autor_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: producto_investigacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.producto_investigacion (
    id integer NOT NULL,
    semillero_id integer NOT NULL,
    proyecto_id integer,
    tipologia_id integer NOT NULL,
    titulo character varying(200) NOT NULL,
    resumen character varying(500),
    fecha_producto date NOT NULL,
    enlace_producto character varying(500),
    doi character varying(150),
    issn character(9),
    creado_por integer NOT NULL,
    estado character varying(15) DEFAULT 'borrador'::character varying NOT NULL,
    ronda_validacion smallint DEFAULT 0 NOT NULL,
    enviado_por integer,
    fecha_envio_validacion timestamp with time zone,
    validado_por integer,
    fecha_validacion timestamp with time zone,
    registrado_gruplac boolean DEFAULT false NOT NULL,
    fecha_gruplac date,
    registrado_gruplac_por integer,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_producto_doi CHECK (((doi IS NULL) OR ((doi)::text ~ '^10\.[0-9]{4,9}/[^[:space:]]+$'::text))),
    CONSTRAINT ck_producto_enlace CHECK (((enlace_producto IS NULL) OR ((enlace_producto)::text ~ '^https?://'::text))),
    CONSTRAINT ck_producto_envio CHECK ((((estado)::text = 'borrador'::text) OR ((ronda_validacion >= 1) AND (enviado_por IS NOT NULL) AND (fecha_envio_validacion IS NOT NULL)))),
    CONSTRAINT ck_producto_estado CHECK (((estado)::text = ANY ((ARRAY['borrador'::character varying, 'en_validacion'::character varying, 'devuelto'::character varying, 'validado'::character varying])::text[]))),
    CONSTRAINT ck_producto_gruplac CHECK (((NOT registrado_gruplac) OR (((estado)::text = 'validado'::text) AND (fecha_gruplac IS NOT NULL) AND (registrado_gruplac_por IS NOT NULL)))),
    CONSTRAINT ck_producto_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_producto_issn CHECK (((issn IS NULL) OR (issn ~ '^[0-9]{4}-[0-9]{3}[0-9X]$'::text))),
    CONSTRAINT ck_producto_titulo CHECK ((btrim((titulo)::text) <> ''::text)),
    CONSTRAINT ck_producto_validacion CHECK (((((estado)::text = 'validado'::text) AND (validado_por IS NOT NULL) AND (fecha_validacion IS NOT NULL)) OR (((estado)::text <> 'validado'::text) AND (validado_por IS NULL) AND (fecha_validacion IS NULL))))
);


--
-- Name: producto_investigacion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.producto_investigacion ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.producto_investigacion_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: proyecto_integrante; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proyecto_integrante (
    id integer NOT NULL,
    proyecto_id integer NOT NULL,
    usuario_id integer NOT NULL,
    rol character varying(15) NOT NULL,
    agregado_por integer NOT NULL,
    fecha_union timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_integrante_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_integrante_responsable_activo CHECK ((((rol)::text <> 'responsable'::text) OR activo)),
    CONSTRAINT ck_integrante_rol CHECK (((rol)::text = ANY ((ARRAY['responsable'::character varying, 'coinvestigador'::character varying])::text[])))
);


--
-- Name: proyecto_integrante_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.proyecto_integrante ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.proyecto_integrante_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: proyecto_investigacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proyecto_investigacion (
    id integer NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion character varying(500),
    grupo_id integer NOT NULL,
    usuario_id integer NOT NULL,
    fecha_inicio date NOT NULL,
    fase character varying(15) DEFAULT 'formulacion'::character varying NOT NULL,
    fecha_registro timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_proyecto_fase CHECK (((fase)::text = ANY ((ARRAY['formulacion'::character varying, 'en_ejecucion'::character varying, 'resultados'::character varying, 'cerrado'::character varying])::text[]))),
    CONSTRAINT ck_proyecto_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_proyecto_nombre CHECK ((btrim((nombre)::text) <> ''::text))
);


--
-- Name: proyecto_investigacion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.proyecto_investigacion ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.proyecto_investigacion_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: proyecto_semillero; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.proyecto_semillero (
    id integer NOT NULL,
    proyecto_id integer NOT NULL,
    semillero_id integer NOT NULL,
    asignado_por integer NOT NULL,
    fecha_asignacion timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_proy_sem_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL))))
);


--
-- Name: proyecto_semillero_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.proyecto_semillero ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.proyecto_semillero_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rol; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rol (
    id integer NOT NULL,
    nombre character varying(20) NOT NULL,
    descripcion character varying(200) NOT NULL,
    nivel smallint NOT NULL,
    CONSTRAINT ck_rol_nivel CHECK (((nivel >= 1) AND (nivel <= 4)))
);


--
-- Name: rol_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.rol ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.rol_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rol_permiso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rol_permiso (
    rol_id integer NOT NULL,
    permiso_id integer NOT NULL
);


--
-- Name: semillero; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.semillero (
    id integer NOT NULL,
    nombre character varying(100) NOT NULL,
    tipo character varying(15) NOT NULL,
    grupo_id integer,
    objetivo character varying(500) NOT NULL,
    creado_por integer NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_semillero_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_semillero_nombre CHECK ((((nombre)::text = btrim((nombre)::text)) AND (length((nombre)::text) >= 3))),
    CONSTRAINT ck_semillero_tipo CHECK (((tipo)::text = ANY ((ARRAY['exploracion'::character varying, 'profundizacion'::character varying])::text[])))
);


--
-- Name: semillero_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.semillero ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.semillero_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: semillero_integrante; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.semillero_integrante (
    id integer NOT NULL,
    semillero_id integer NOT NULL,
    usuario_id integer NOT NULL,
    rol_semillero character varying(15) NOT NULL,
    agregado_por integer NOT NULL,
    fecha_union timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_sem_integrante_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_sem_integrante_lider_activo CHECK ((((rol_semillero)::text <> 'lider'::text) OR activo)),
    CONSTRAINT ck_sem_integrante_rol CHECK (((rol_semillero)::text = ANY ((ARRAY['lider'::character varying, 'dinamizador'::character varying, 'integrante'::character varying, 'apoyo'::character varying])::text[])))
);


--
-- Name: semillero_integrante_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.semillero_integrante ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.semillero_integrante_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: tipologia_producto; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tipologia_producto (
    id integer NOT NULL,
    categoria character varying(30) NOT NULL,
    numeral character varying(20),
    nombre character varying(120) NOT NULL,
    creado_por integer,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_tipologia_categoria CHECK (((categoria)::text = ANY ((ARRAY['nuevo_conocimiento'::character varying, 'desarrollo_tecnologico'::character varying, 'apropiacion_social'::character varying, 'divulgacion_publica'::character varying, 'formacion_recurso_humano'::character varying])::text[]))),
    CONSTRAINT ck_tipologia_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_tipologia_nombre CHECK ((((nombre)::text = btrim((nombre)::text)) AND (length((nombre)::text) >= 3)))
);


--
-- Name: tipologia_producto_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.tipologia_producto ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tipologia_producto_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: token_recuperacion; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.token_recuperacion (
    id integer NOT NULL,
    usuario_id integer NOT NULL,
    token_hash character(64) NOT NULL,
    expira_en timestamp with time zone NOT NULL,
    usado boolean DEFAULT false NOT NULL,
    fecha_creacion timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_token_vigencia CHECK ((expira_en > fecha_creacion))
);


--
-- Name: token_recuperacion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.token_recuperacion ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.token_recuperacion_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: usuario; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuario (
    id integer NOT NULL,
    nombre character varying(50) NOT NULL,
    apellido character varying(50) NOT NULL,
    email character varying(100) NOT NULL,
    password_hash character varying(255) NOT NULL,
    rol_id integer NOT NULL,
    orcid character varying(19),
    enlace_cvlac character varying(500),
    registrado_por integer,
    fecha_registro timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_usuario_email CHECK ((((email)::text = lower(btrim((email)::text))) AND ((email)::text ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::text))),
    CONSTRAINT ck_usuario_enlace_cvlac CHECK (((enlace_cvlac IS NULL) OR ((enlace_cvlac)::text ~ '^https?://'::text))),
    CONSTRAINT ck_usuario_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL)))),
    CONSTRAINT ck_usuario_nombre CHECK (((btrim((nombre)::text) <> ''::text) AND (btrim((apellido)::text) <> ''::text))),
    CONSTRAINT ck_usuario_orcid CHECK (((orcid IS NULL) OR ((orcid)::text ~ '^[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$'::text)))
);


--
-- Name: usuario_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.usuario ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.usuario_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: vinculacion_gruplac; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vinculacion_gruplac (
    id integer NOT NULL,
    grupo_id integer NOT NULL,
    usuario_id integer NOT NULL,
    fecha_vinculacion date NOT NULL,
    vinculado_por integer NOT NULL,
    fecha_registro timestamp with time zone DEFAULT now() NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    inactivado_por integer,
    fecha_inactivacion timestamp with time zone,
    CONSTRAINT ck_vinculacion_inactivacion CHECK ((activo OR ((inactivado_por IS NOT NULL) AND (fecha_inactivacion IS NOT NULL))))
);


--
-- Name: vinculacion_gruplac_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.vinculacion_gruplac ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.vinculacion_gruplac_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: vista_espacio; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.vista_espacio AS
 SELECT e.id,
    e.tipo,
    COALESCE(g.nombre, s.nombre) AS nombre,
    e.grupo_id,
    e.semillero_id,
    e.codigo_union,
    e.activo,
    pe.id AS espacio_padre_id
   FROM (((public.espacio e
     LEFT JOIN public.grupo_investigacion g ON ((g.id = e.grupo_id)))
     LEFT JOIN public.semillero s ON ((s.id = e.semillero_id)))
     LEFT JOIN public.espacio pe ON ((pe.grupo_id = s.grupo_id)));


--
-- Name: bitacora bitacora_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bitacora
    ADD CONSTRAINT bitacora_pkey PRIMARY KEY (id);


--
-- Name: espacio espacio_codigo_union_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_codigo_union_key UNIQUE (codigo_union);


--
-- Name: espacio espacio_grupo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_grupo_id_key UNIQUE (grupo_id);


--
-- Name: espacio espacio_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_pkey PRIMARY KEY (id);


--
-- Name: espacio espacio_semillero_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_semillero_id_key UNIQUE (semillero_id);


--
-- Name: evidencia evidencia_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia
    ADD CONSTRAINT evidencia_pkey PRIMARY KEY (id);


--
-- Name: grupo_investigacion grupo_investigacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grupo_investigacion
    ADD CONSTRAINT grupo_investigacion_pkey PRIMARY KEY (id);


--
-- Name: linea_investigacion linea_investigacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.linea_investigacion
    ADD CONSTRAINT linea_investigacion_pkey PRIMARY KEY (id);


--
-- Name: membresia membresia_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membresia
    ADD CONSTRAINT membresia_pkey PRIMARY KEY (id);


--
-- Name: perfil_cvlac perfil_cvlac_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.perfil_cvlac
    ADD CONSTRAINT perfil_cvlac_pkey PRIMARY KEY (id);


--
-- Name: perfil_cvlac perfil_cvlac_usuario_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.perfil_cvlac
    ADD CONSTRAINT perfil_cvlac_usuario_id_key UNIQUE (usuario_id);


--
-- Name: permiso permiso_codigo_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permiso
    ADD CONSTRAINT permiso_codigo_key UNIQUE (codigo);


--
-- Name: permiso permiso_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permiso
    ADD CONSTRAINT permiso_pkey PRIMARY KEY (id);


--
-- Name: producto_autor producto_autor_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_autor
    ADD CONSTRAINT producto_autor_pkey PRIMARY KEY (id);


--
-- Name: producto_investigacion producto_investigacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_pkey PRIMARY KEY (id);


--
-- Name: proyecto_integrante proyecto_integrante_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_integrante
    ADD CONSTRAINT proyecto_integrante_pkey PRIMARY KEY (id);


--
-- Name: proyecto_investigacion proyecto_investigacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_investigacion
    ADD CONSTRAINT proyecto_investigacion_pkey PRIMARY KEY (id);


--
-- Name: proyecto_semillero proyecto_semillero_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_semillero
    ADD CONSTRAINT proyecto_semillero_pkey PRIMARY KEY (id);


--
-- Name: rol rol_nivel_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT rol_nivel_key UNIQUE (nivel);


--
-- Name: rol rol_nombre_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT rol_nombre_key UNIQUE (nombre);


--
-- Name: rol_permiso rol_permiso_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT rol_permiso_pkey PRIMARY KEY (rol_id, permiso_id);


--
-- Name: rol rol_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol
    ADD CONSTRAINT rol_pkey PRIMARY KEY (id);


--
-- Name: semillero_integrante semillero_integrante_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero_integrante
    ADD CONSTRAINT semillero_integrante_pkey PRIMARY KEY (id);


--
-- Name: semillero semillero_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero
    ADD CONSTRAINT semillero_pkey PRIMARY KEY (id);


--
-- Name: tipologia_producto tipologia_producto_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipologia_producto
    ADD CONSTRAINT tipologia_producto_pkey PRIMARY KEY (id);


--
-- Name: token_recuperacion token_recuperacion_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.token_recuperacion
    ADD CONSTRAINT token_recuperacion_pkey PRIMARY KEY (id);


--
-- Name: token_recuperacion token_recuperacion_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.token_recuperacion
    ADD CONSTRAINT token_recuperacion_token_hash_key UNIQUE (token_hash);


--
-- Name: producto_autor uq_autor_producto_usuario; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_autor
    ADD CONSTRAINT uq_autor_producto_usuario UNIQUE (producto_id, usuario_id);


--
-- Name: proyecto_integrante uq_integrante_proyecto_usuario; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_integrante
    ADD CONSTRAINT uq_integrante_proyecto_usuario UNIQUE (proyecto_id, usuario_id);


--
-- Name: membresia uq_membresia; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membresia
    ADD CONSTRAINT uq_membresia UNIQUE (espacio_id, usuario_id);


--
-- Name: semillero_integrante uq_sem_integrante; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero_integrante
    ADD CONSTRAINT uq_sem_integrante UNIQUE (semillero_id, usuario_id);


--
-- Name: vinculacion_gruplac uq_vinculacion_grupo_usuario; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vinculacion_gruplac
    ADD CONSTRAINT uq_vinculacion_grupo_usuario UNIQUE (grupo_id, usuario_id);


--
-- Name: usuario usuario_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_email_key UNIQUE (email);


--
-- Name: usuario usuario_orcid_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_orcid_key UNIQUE (orcid);


--
-- Name: usuario usuario_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_pkey PRIMARY KEY (id);


--
-- Name: vinculacion_gruplac vinculacion_gruplac_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vinculacion_gruplac
    ADD CONSTRAINT vinculacion_gruplac_pkey PRIMARY KEY (id);


--
-- Name: idx_autor_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_autor_usuario ON public.producto_autor USING btree (usuario_id);


--
-- Name: idx_bitacora_accion; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bitacora_accion ON public.bitacora USING btree (accion);


--
-- Name: idx_bitacora_fecha; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bitacora_fecha ON public.bitacora USING btree (fecha DESC);


--
-- Name: idx_bitacora_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bitacora_usuario ON public.bitacora USING btree (usuario_id);


--
-- Name: idx_evidencia_grupo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_evidencia_grupo ON public.evidencia USING btree (grupo_id) WHERE (grupo_id IS NOT NULL);


--
-- Name: idx_evidencia_producto; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_evidencia_producto ON public.evidencia USING btree (producto_id) WHERE (producto_id IS NOT NULL);


--
-- Name: idx_evidencia_semillero; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_evidencia_semillero ON public.evidencia USING btree (semillero_id) WHERE (semillero_id IS NOT NULL);


--
-- Name: idx_integrante_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_integrante_usuario ON public.proyecto_integrante USING btree (usuario_id);


--
-- Name: idx_membresia_espacio; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_membresia_espacio ON public.membresia USING btree (espacio_id) WHERE activo;


--
-- Name: idx_membresia_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_membresia_usuario ON public.membresia USING btree (usuario_id) WHERE activo;


--
-- Name: idx_producto_proyecto; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_producto_proyecto ON public.producto_investigacion USING btree (proyecto_id);


--
-- Name: idx_producto_semillero; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_producto_semillero ON public.producto_investigacion USING btree (semillero_id, estado);


--
-- Name: idx_producto_tipologia; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_producto_tipologia ON public.producto_investigacion USING btree (tipologia_id);


--
-- Name: idx_proy_sem_semillero; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proy_sem_semillero ON public.proyecto_semillero USING btree (semillero_id);


--
-- Name: idx_proyecto_grupo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proyecto_grupo ON public.proyecto_investigacion USING btree (grupo_id);


--
-- Name: idx_proyecto_responsable; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_proyecto_responsable ON public.proyecto_investigacion USING btree (usuario_id);


--
-- Name: idx_sem_integrante_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sem_integrante_usuario ON public.semillero_integrante USING btree (usuario_id);


--
-- Name: idx_token_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_token_usuario ON public.token_recuperacion USING btree (usuario_id);


--
-- Name: idx_usuario_rol; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_usuario_rol ON public.usuario USING btree (rol_id);


--
-- Name: idx_vinculacion_usuario; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vinculacion_usuario ON public.vinculacion_gruplac USING btree (usuario_id);


--
-- Name: uq_grupo_nombre_linea; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_grupo_nombre_linea ON public.grupo_investigacion USING btree (linea_id, lower((nombre)::text));


--
-- Name: uq_linea_nombre; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_linea_nombre ON public.linea_investigacion USING btree (lower((nombre)::text));


--
-- Name: uq_membresia_un_lider; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_membresia_un_lider ON public.membresia USING btree (espacio_id) WHERE (((rol_espacio)::text = 'lider'::text) AND activo);


--
-- Name: uq_proyecto_semillero_activo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_proyecto_semillero_activo ON public.proyecto_semillero USING btree (proyecto_id, semillero_id) WHERE activo;


--
-- Name: uq_semillero_nombre_grupo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_semillero_nombre_grupo ON public.semillero USING btree (grupo_id, lower((nombre)::text));


--
-- Name: uq_tipologia_nombre; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_tipologia_nombre ON public.tipologia_producto USING btree (lower((nombre)::text));


--
-- Name: uq_un_lider_activo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_un_lider_activo ON public.semillero_integrante USING btree (semillero_id) WHERE (((rol_semillero)::text = 'lider'::text) AND activo);


--
-- Name: uq_un_responsable_activo; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_un_responsable_activo ON public.proyecto_integrante USING btree (proyecto_id) WHERE (((rol)::text = 'responsable'::text) AND activo);


--
-- Name: bitacora trg_bitacora_solo_insercion; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_bitacora_solo_insercion BEFORE DELETE OR UPDATE ON public.bitacora FOR EACH ROW EXECUTE FUNCTION public.bitacora_solo_insercion();


--
-- Name: espacio trg_espacio_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_espacio_no_borrar BEFORE DELETE ON public.espacio FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: evidencia trg_evidencia_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_evidencia_no_borrar BEFORE DELETE ON public.evidencia FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: grupo_investigacion trg_grupo_investigacion_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_grupo_investigacion_no_borrar BEFORE DELETE ON public.grupo_investigacion FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: linea_investigacion trg_linea_investigacion_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_linea_investigacion_no_borrar BEFORE DELETE ON public.linea_investigacion FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: membresia trg_membresia_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_membresia_no_borrar BEFORE DELETE ON public.membresia FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: perfil_cvlac trg_perfil_cvlac_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_perfil_cvlac_no_borrar BEFORE DELETE ON public.perfil_cvlac FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: permiso trg_permiso_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_permiso_no_borrar BEFORE DELETE ON public.permiso FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: producto_autor trg_producto_autor_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_producto_autor_no_borrar BEFORE DELETE ON public.producto_autor FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: producto_investigacion trg_producto_investigacion_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_producto_investigacion_no_borrar BEFORE DELETE ON public.producto_investigacion FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: proyecto_integrante trg_proyecto_integrante_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_proyecto_integrante_no_borrar BEFORE DELETE ON public.proyecto_integrante FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: proyecto_investigacion trg_proyecto_investigacion_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_proyecto_investigacion_no_borrar BEFORE DELETE ON public.proyecto_investigacion FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: proyecto_semillero trg_proyecto_semillero_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_proyecto_semillero_no_borrar BEFORE DELETE ON public.proyecto_semillero FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: rol trg_rol_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_rol_no_borrar BEFORE DELETE ON public.rol FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: rol_permiso trg_rol_permiso_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_rol_permiso_no_borrar BEFORE DELETE ON public.rol_permiso FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: semillero_integrante trg_semillero_integrante_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_semillero_integrante_no_borrar BEFORE DELETE ON public.semillero_integrante FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: semillero trg_semillero_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_semillero_no_borrar BEFORE DELETE ON public.semillero FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: tipologia_producto trg_tipologia_producto_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_tipologia_producto_no_borrar BEFORE DELETE ON public.tipologia_producto FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: usuario trg_usuario_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_usuario_no_borrar BEFORE DELETE ON public.usuario FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: vinculacion_gruplac trg_vinculacion_gruplac_no_borrar; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_vinculacion_gruplac_no_borrar BEFORE DELETE ON public.vinculacion_gruplac FOR EACH ROW EXECUTE FUNCTION public.impedir_borrado();


--
-- Name: bitacora bitacora_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bitacora
    ADD CONSTRAINT bitacora_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: espacio espacio_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuario(id);


--
-- Name: espacio espacio_grupo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES public.grupo_investigacion(id);


--
-- Name: espacio espacio_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: espacio espacio_semillero_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacio
    ADD CONSTRAINT espacio_semillero_id_fkey FOREIGN KEY (semillero_id) REFERENCES public.semillero(id);


--
-- Name: evidencia evidencia_grupo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia
    ADD CONSTRAINT evidencia_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES public.grupo_investigacion(id);


--
-- Name: evidencia evidencia_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia
    ADD CONSTRAINT evidencia_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: evidencia evidencia_producto_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia
    ADD CONSTRAINT evidencia_producto_id_fkey FOREIGN KEY (producto_id) REFERENCES public.producto_investigacion(id);


--
-- Name: evidencia evidencia_semillero_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia
    ADD CONSTRAINT evidencia_semillero_id_fkey FOREIGN KEY (semillero_id) REFERENCES public.semillero(id);


--
-- Name: evidencia evidencia_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evidencia
    ADD CONSTRAINT evidencia_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: grupo_investigacion grupo_investigacion_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grupo_investigacion
    ADD CONSTRAINT grupo_investigacion_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuario(id);


--
-- Name: grupo_investigacion grupo_investigacion_linea_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.grupo_investigacion
    ADD CONSTRAINT grupo_investigacion_linea_id_fkey FOREIGN KEY (linea_id) REFERENCES public.linea_investigacion(id);


--
-- Name: linea_investigacion linea_investigacion_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.linea_investigacion
    ADD CONSTRAINT linea_investigacion_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuario(id);


--
-- Name: membresia membresia_agregado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membresia
    ADD CONSTRAINT membresia_agregado_por_fkey FOREIGN KEY (agregado_por) REFERENCES public.usuario(id);


--
-- Name: membresia membresia_espacio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membresia
    ADD CONSTRAINT membresia_espacio_id_fkey FOREIGN KEY (espacio_id) REFERENCES public.espacio(id);


--
-- Name: membresia membresia_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membresia
    ADD CONSTRAINT membresia_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: membresia membresia_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.membresia
    ADD CONSTRAINT membresia_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: perfil_cvlac perfil_cvlac_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.perfil_cvlac
    ADD CONSTRAINT perfil_cvlac_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: producto_autor producto_autor_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_autor
    ADD CONSTRAINT producto_autor_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: producto_autor producto_autor_producto_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_autor
    ADD CONSTRAINT producto_autor_producto_id_fkey FOREIGN KEY (producto_id) REFERENCES public.producto_investigacion(id);


--
-- Name: producto_autor producto_autor_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_autor
    ADD CONSTRAINT producto_autor_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: producto_investigacion producto_investigacion_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuario(id);


--
-- Name: producto_investigacion producto_investigacion_enviado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_enviado_por_fkey FOREIGN KEY (enviado_por) REFERENCES public.usuario(id);


--
-- Name: producto_investigacion producto_investigacion_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: producto_investigacion producto_investigacion_proyecto_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_proyecto_id_fkey FOREIGN KEY (proyecto_id) REFERENCES public.proyecto_investigacion(id);


--
-- Name: producto_investigacion producto_investigacion_registrado_gruplac_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_registrado_gruplac_por_fkey FOREIGN KEY (registrado_gruplac_por) REFERENCES public.usuario(id);


--
-- Name: producto_investigacion producto_investigacion_semillero_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_semillero_id_fkey FOREIGN KEY (semillero_id) REFERENCES public.semillero(id);


--
-- Name: producto_investigacion producto_investigacion_tipologia_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_tipologia_id_fkey FOREIGN KEY (tipologia_id) REFERENCES public.tipologia_producto(id);


--
-- Name: producto_investigacion producto_investigacion_validado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.producto_investigacion
    ADD CONSTRAINT producto_investigacion_validado_por_fkey FOREIGN KEY (validado_por) REFERENCES public.usuario(id);


--
-- Name: proyecto_integrante proyecto_integrante_agregado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_integrante
    ADD CONSTRAINT proyecto_integrante_agregado_por_fkey FOREIGN KEY (agregado_por) REFERENCES public.usuario(id);


--
-- Name: proyecto_integrante proyecto_integrante_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_integrante
    ADD CONSTRAINT proyecto_integrante_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: proyecto_integrante proyecto_integrante_proyecto_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_integrante
    ADD CONSTRAINT proyecto_integrante_proyecto_id_fkey FOREIGN KEY (proyecto_id) REFERENCES public.proyecto_investigacion(id);


--
-- Name: proyecto_integrante proyecto_integrante_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_integrante
    ADD CONSTRAINT proyecto_integrante_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: proyecto_investigacion proyecto_investigacion_grupo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_investigacion
    ADD CONSTRAINT proyecto_investigacion_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES public.grupo_investigacion(id);


--
-- Name: proyecto_investigacion proyecto_investigacion_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_investigacion
    ADD CONSTRAINT proyecto_investigacion_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: proyecto_investigacion proyecto_investigacion_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_investigacion
    ADD CONSTRAINT proyecto_investigacion_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: proyecto_semillero proyecto_semillero_asignado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_semillero
    ADD CONSTRAINT proyecto_semillero_asignado_por_fkey FOREIGN KEY (asignado_por) REFERENCES public.usuario(id);


--
-- Name: proyecto_semillero proyecto_semillero_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_semillero
    ADD CONSTRAINT proyecto_semillero_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: proyecto_semillero proyecto_semillero_proyecto_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_semillero
    ADD CONSTRAINT proyecto_semillero_proyecto_id_fkey FOREIGN KEY (proyecto_id) REFERENCES public.proyecto_investigacion(id);


--
-- Name: proyecto_semillero proyecto_semillero_semillero_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.proyecto_semillero
    ADD CONSTRAINT proyecto_semillero_semillero_id_fkey FOREIGN KEY (semillero_id) REFERENCES public.semillero(id);


--
-- Name: rol_permiso rol_permiso_permiso_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT rol_permiso_permiso_id_fkey FOREIGN KEY (permiso_id) REFERENCES public.permiso(id);


--
-- Name: rol_permiso rol_permiso_rol_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rol_permiso
    ADD CONSTRAINT rol_permiso_rol_id_fkey FOREIGN KEY (rol_id) REFERENCES public.rol(id);


--
-- Name: semillero semillero_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero
    ADD CONSTRAINT semillero_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuario(id);


--
-- Name: semillero semillero_grupo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero
    ADD CONSTRAINT semillero_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES public.grupo_investigacion(id);


--
-- Name: semillero semillero_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero
    ADD CONSTRAINT semillero_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: semillero_integrante semillero_integrante_agregado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero_integrante
    ADD CONSTRAINT semillero_integrante_agregado_por_fkey FOREIGN KEY (agregado_por) REFERENCES public.usuario(id);


--
-- Name: semillero_integrante semillero_integrante_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero_integrante
    ADD CONSTRAINT semillero_integrante_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: semillero_integrante semillero_integrante_semillero_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero_integrante
    ADD CONSTRAINT semillero_integrante_semillero_id_fkey FOREIGN KEY (semillero_id) REFERENCES public.semillero(id);


--
-- Name: semillero_integrante semillero_integrante_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semillero_integrante
    ADD CONSTRAINT semillero_integrante_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: tipologia_producto tipologia_producto_creado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipologia_producto
    ADD CONSTRAINT tipologia_producto_creado_por_fkey FOREIGN KEY (creado_por) REFERENCES public.usuario(id);


--
-- Name: tipologia_producto tipologia_producto_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tipologia_producto
    ADD CONSTRAINT tipologia_producto_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: token_recuperacion token_recuperacion_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.token_recuperacion
    ADD CONSTRAINT token_recuperacion_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: usuario usuario_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: usuario usuario_registrado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_registrado_por_fkey FOREIGN KEY (registrado_por) REFERENCES public.usuario(id);


--
-- Name: usuario usuario_rol_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuario
    ADD CONSTRAINT usuario_rol_id_fkey FOREIGN KEY (rol_id) REFERENCES public.rol(id);


--
-- Name: vinculacion_gruplac vinculacion_gruplac_grupo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vinculacion_gruplac
    ADD CONSTRAINT vinculacion_gruplac_grupo_id_fkey FOREIGN KEY (grupo_id) REFERENCES public.grupo_investigacion(id);


--
-- Name: vinculacion_gruplac vinculacion_gruplac_inactivado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vinculacion_gruplac
    ADD CONSTRAINT vinculacion_gruplac_inactivado_por_fkey FOREIGN KEY (inactivado_por) REFERENCES public.usuario(id);


--
-- Name: vinculacion_gruplac vinculacion_gruplac_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vinculacion_gruplac
    ADD CONSTRAINT vinculacion_gruplac_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuario(id);


--
-- Name: vinculacion_gruplac vinculacion_gruplac_vinculado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vinculacion_gruplac
    ADD CONSTRAINT vinculacion_gruplac_vinculado_por_fkey FOREIGN KEY (vinculado_por) REFERENCES public.usuario(id);


--
-- Name: bitacora; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.bitacora ENABLE ROW LEVEL SECURITY;

--
-- Name: espacio; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.espacio ENABLE ROW LEVEL SECURITY;

--
-- Name: evidencia; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.evidencia ENABLE ROW LEVEL SECURITY;

--
-- Name: grupo_investigacion; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.grupo_investigacion ENABLE ROW LEVEL SECURITY;

--
-- Name: linea_investigacion; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.linea_investigacion ENABLE ROW LEVEL SECURITY;

--
-- Name: membresia; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.membresia ENABLE ROW LEVEL SECURITY;

--
-- Name: perfil_cvlac; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.perfil_cvlac ENABLE ROW LEVEL SECURITY;

--
-- Name: permiso; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.permiso ENABLE ROW LEVEL SECURITY;

--
-- Name: producto_autor; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.producto_autor ENABLE ROW LEVEL SECURITY;

--
-- Name: producto_investigacion; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.producto_investigacion ENABLE ROW LEVEL SECURITY;

--
-- Name: proyecto_integrante; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proyecto_integrante ENABLE ROW LEVEL SECURITY;

--
-- Name: proyecto_investigacion; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proyecto_investigacion ENABLE ROW LEVEL SECURITY;

--
-- Name: proyecto_semillero; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.proyecto_semillero ENABLE ROW LEVEL SECURITY;

--
-- Name: rol; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rol ENABLE ROW LEVEL SECURITY;

--
-- Name: rol_permiso; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.rol_permiso ENABLE ROW LEVEL SECURITY;

--
-- Name: semillero; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.semillero ENABLE ROW LEVEL SECURITY;

--
-- Name: semillero_integrante; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.semillero_integrante ENABLE ROW LEVEL SECURITY;

--
-- Name: tipologia_producto; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tipologia_producto ENABLE ROW LEVEL SECURITY;

--
-- Name: token_recuperacion; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.token_recuperacion ENABLE ROW LEVEL SECURITY;

--
-- Name: usuario; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;

--
-- Name: vinculacion_gruplac; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vinculacion_gruplac ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict jy6FbxTDehCy3KCV4o3SXHvUf8ZXKdgs5rczlB5htdneUGtBa4LWciOOpEDGIVR

