-- 06_enlace_proyecto.sql - agrega a proyecto_investigacion la columna enlace_proyecto: el enlace propio del proyecto (carpeta de Drive, repositorio de GitHub u otro sitio).
-- varchar(500) guarda texto de hasta 500 caracteres. Es opcional: queda vacia (NULL) hasta que alguien la escribe.
-- IF NOT EXISTS permite correr este script mas de una vez sin que de error.
ALTER TABLE proyecto_investigacion ADD COLUMN IF NOT EXISTS enlace_proyecto varchar(500);

-- Regla CHECK que solo acepta enlaces: la columna puede ser NULL (sin enlace) o un texto que empiece por http:// o https://.
-- El operador ~ compara con una expresion regular: ^ es el inicio del texto y el ? hace opcional la s de https.
-- ADD CONSTRAINT no tiene IF NOT EXISTS, por eso se usa un bloque DO (codigo entre $$ y $$): primero busca el nombre de la regla en pg_constraint,
-- que es donde PostgreSQL guarda las reglas, y la crea solo si no existe. Asi tampoco falla si el script se corre dos veces.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_proyecto_enlace') THEN
    ALTER TABLE proyecto_investigacion
      ADD CONSTRAINT ck_proyecto_enlace CHECK (enlace_proyecto IS NULL OR enlace_proyecto ~ '^https?://');
  END IF;
END
$$;