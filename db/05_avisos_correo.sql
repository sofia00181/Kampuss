-- 05_avisos_correo.sql - agrega a producto_autor la columna ultimo_aviso: la fecha y hora del ultimo correo que se le mando a ese autor por ese producto.
-- avisos.js la usa para no repetir el aviso antes de 7 dias. Queda vacia (NULL) hasta que se envia el primer aviso.
-- timestamptz guarda fecha y hora con zona horaria.
-- IF NOT EXISTS permite correr este script mas de una vez sin que de error.
ALTER TABLE producto_autor ADD COLUMN IF NOT EXISTS ultimo_aviso timestamptz;