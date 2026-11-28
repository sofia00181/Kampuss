-- 05_avisos_correo.sql - guarda cuando se le aviso por correo a cada autor, para no repetir el aviso todos los dias.
-- ultimo_aviso queda vacio (NULL) hasta que se envia el primer aviso.
-- IF NOT EXISTS permite correr este script mas de una vez sin que de error.
ALTER TABLE producto_autor ADD COLUMN IF NOT EXISTS ultimo_aviso timestamptz;