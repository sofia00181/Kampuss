-- 06_enlace_proyecto.sql - agrega el enlace propio del proyecto (carpeta de Drive, repositorio de GitHub u otro sitio).
-- Es opcional: queda vacio (NULL) hasta que alguien lo escribe. Solo se aceptan enlaces que empiecen por http:// o https://.
-- IF NOT EXISTS permite correr este script mas de una vez sin que de error.
ALTER TABLE proyecto_investigacion ADD COLUMN IF NOT EXISTS enlace_proyecto varchar(500);

-- La regla se agrega solo si todavia no existe (asi tampoco falla si se corre dos veces).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_proyecto_enlace') THEN
    ALTER TABLE proyecto_investigacion
      ADD CONSTRAINT ck_proyecto_enlace CHECK (enlace_proyecto IS NULL OR enlace_proyecto ~ '^https?://');
  END IF;
END
$$;