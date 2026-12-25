-- ===========================================================================
--  QUE UNA TRADUCCIÓN VIEJA SE PUEDA DETECTAR
--
--  POR QUÉ ESTE ARCHIVO EXISTE.
--
--  Una traducción guardada se muestra TAL CUAL, sin volver a traducir: ése es
--  el punto de guardarla. Pero si el texto de la carta cambia después —una
--  fusión, un arreglo de OCR— al lector se le sigue dando la traducción del
--  texto viejo, y nada lo avisa. No falla: miente en silencio.
--
--  Es exactamente el mismo error que casi arruina los vectores: guardar algo
--  derivado de un texto sin anotar de qué texto salió.
--
--  AL REVISARLO NO HABÍA NINGUNA DESFASADA. Se cruzaron las 25 traducciones
--  contra los cuatro respaldos de las cartas que se tocaron (deduplicación,
--  las dos tandas de fusión y el aparato editorial): una sola aparecía, y su
--  texto resultó idéntico (542 caracteres antes y después), porque de esa
--  carta cambiaron los metadatos y no el cuerpo. Así que las 34 filas se
--  anotan con el md5 de ahora sin más trámite.
--
--  EL DISPARADOR, Y POR QUÉ NO SE TOCÓ `guardar_traduccion`.
--
--  El md5 lo pone un disparador en la tabla, no la función que guarda. Dos
--  razones: reescribir una función grande para agregarle una línea es la
--  clase de cambio que rompe cosas, y el disparador cubre CUALQUIER vía por
--  la que entre una traducción, hoy y el día que se agregue otra. Si el md5
--  no se anotara, cada traducción nueva quedaría en nulo y el detector la
--  marcaría como desfasada sin estarlo.
-- ===========================================================================

alter table traducciones add column if not exists md5_del_texto text;

update traducciones t set md5_del_texto = c.texto_md5
from cartas c where c.id = t.carta_id and t.md5_del_texto is null;

create or replace function anotar_el_texto_traducido()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $fn$
begin
  select c.texto_md5 into new.md5_del_texto from cartas c where c.id = new.carta_id;
  return new;
end $fn$;

drop trigger if exists anotar_el_texto_traducido on traducciones;
create trigger anotar_el_texto_traducido
  before insert or update of texto, carta_id on traducciones
  for each row execute function anotar_el_texto_traducido();

-- Para preguntar en cualquier momento qué traducciones quedaron viejas.
create or replace function traducciones_desactualizadas()
returns table(carta_id text, idioma text, partes bigint)
language sql stable security definer set search_path = public, pg_temp
as $fn$
  select t.carta_id, t.idioma, count(*)
  from traducciones t join cartas c on c.id = t.carta_id
  where t.md5_del_texto is distinct from c.texto_md5
  group by t.carta_id, t.idioma
$fn$;
grant execute on function traducciones_desactualizadas() to anon, authenticated, service_role;

-- Al aplicarlo: 34 con md5, 0 sin anotar, 0 desactualizadas.
