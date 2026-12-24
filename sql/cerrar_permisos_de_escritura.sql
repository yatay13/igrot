-- ===========================================================================
--  CERRAR LOS PERMISOS DE ESCRITURA DE anon Y authenticated
--  Aplicado en la base el 25/12/2026. Se guarda acá para que quede registro
--  y para poder rehacerlo si alguna vez hay que reconstruir el proyecto.
-- ===========================================================================
--
--  QUÉ ESTABA MAL
--  --------------
--  `revisar_la_seguridad_de_la_base.sql` mostró que los roles `anon` y
--  `authenticated` tenían, sobre 28 tablas, estos permisos:
--
--      DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--
--  `authenticated` los tenía sobre `cartas`, `chunks`, `libros` y
--  `traducciones`. `anon` sobre seis tablas, entre ellas tres de respaldo.
--
--  POR QUÉ ERA UN AGUJERO DE VERDAD Y NO UNA MOLESTIA
--  --------------------------------------------------
--  La primera reacción es «pero RLS está prendido en todas las tablas, así
--  que no pueden escribir». Y es cierto para INSERT, UPDATE y DELETE: las
--  únicas políticas que hay son de SELECT, así que una escritura se bloquea.
--
--  Pero **TRUNCATE no pasa por RLS**. Las políticas de seguridad a nivel de
--  fila se aplican a SELECT, INSERT, UPDATE y DELETE, y TRUNCATE no es
--  ninguno de los cuatro: lo único que lo gobierna es el permiso de la tabla.
--  O sea que cualquiera que consiguiera actuar como `authenticated` podía
--  vaciar `cartas` entero —las 13.613— sin que RLS dijera una palabra.
--
--  Y conseguir ser `authenticated` no es difícil si el alta de usuarios de
--  Supabase Auth está abierta: alcanza con registrarse.
--
--  De dónde salían esos permisos: de las tablas creadas a mano por los
--  scripts de limpieza de noviembre, que heredaron los permisos por defecto
--  del esquema `public`.
--
--  QUÉ HACE ESTE ARCHIVO
--  ---------------------
--  Saca los seis permisos de escritura y deja SELECT intacto, que es lo único
--  que esos roles necesitan. El sitio no se entera: escribe con otro rol.
--  Verificado después de aplicarlo: la búsqueda, los filtros, las facetas y
--  la traducción (que es la que escribe) siguen funcionando.
--
--  La segunda sentencia es la que importa a largo plazo: sin ella, la próxima
--  tabla que cree un script vuelve a nacer abierta.
--
-- ===========================================================================

revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;

alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger
  on tables from anon, authenticated;

-- El control: tiene que devolver 0, salvo `pg_buffercache`, que es una vista
-- de la extensión del mismo nombre, no pertenece a este proyecto y no se
-- puede escribir igual (una vista no actualizable no acepta INSERT ni
-- TRUNCATE). Por eso el resultado esperado es 2 y no 0.
select grantee as rol, table_name as tabla, string_agg(privilege_type, ', ') as permisos
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
group by 1, 2
having string_agg(privilege_type, ', ' order by privilege_type) <> 'SELECT'
order by 1, 2;
