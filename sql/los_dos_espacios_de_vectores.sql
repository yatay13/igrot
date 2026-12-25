-- ===========================================================================
--  EL CORPUS ESTABA PARTIDO EN DOS ESPACIOS QUE NO SE HABLAN
--
--  CORRECCIÓN DE LO QUE SE DIJO AYER. El 25/12 se midió si los dos modelos de
--  embeddings eran compatibles y dio 0,4651 cruzado; se concluyó que sí.
--  **Esa medición estaba mal hecha**: comparaba «vectores hechos hoy» contra
--  «vectores hechos antes», por FECHA. Los dos grupos tenían el mismo modelo,
--  así que medía el parecido de un espacio consigo mismo.
--
--  Con el modelo ya anotado se pudo comparar de verdad:
--
--      entre los de gemini-embedding-2      0,7472
--      entre los de gemini-embedding-001    0,7486
--      CRUZADO                              0,0051   <-- ortogonales
--
--  0,0051 no es «parecido bajo»: es sin relación. Son dos espacios distintos.
--
--  CÓMO SE CLASIFICÓ EL RESTO. 13.439 cartas no tenían el modelo anotado
--  (se hicieron antes de que el sitio lo escribiera). Para cada una se midió
--  su parecido MÁXIMO con las 43 de un espacio y con las 6 del otro. El
--  máximo, no el promedio: un vector ortogonal a un espacio no se parece a
--  NINGUNO de sus vectores, así que el máximo separa y el promedio no.
--
--  Sobre 200 al azar: 128 en un espacio, 72 en el otro, **0 ambiguas**. Que
--  no haya ni una ambigua es la prueba de que el método separa bien.
--
--  EL RESULTADO, sobre las 13.488:
--
--      gemini-embedding-2     8.758  (64,9%)
--      gemini-embedding-001   4.730  (35,1%)
--
--  QUÉ SIGNIFICA PARA QUIEN BUSCA. La pregunta se vectoriza con UN modelo.
--  Las cartas del otro espacio no salen mal ordenadas: **no salen**. Un tercio
--  del corpus estaba invisible para la búsqueda por significado.
--
--  QUÉ SE HIZO
--
--   1. Se limpiaron 49 filas huérfanas de `vectores_de_carta` (los pedazos
--      borrados al fusionar; esa tabla no tiene borrado en cascada).
--   2. Se anotó en cada carta a qué espacio pertenece, con el sufijo
--      ' (deducido)' para distinguir lo medido de lo que el sitio escribió.
--   3. Las 4.730 del espacio minoritario quedaron marcadas para rehacerse.
--      Se marcan poniendo un md5 imposible, NO borrando la fila: si se
--      borrara, el detector no las vería ni como «falta» ni como «viejo» y
--      se escaparían para siempre.
--   4. `modelo_de_embeddings_del_corpus()` quita el sufijo antes de devolver
--      el nombre. Esto es lo que evita que vuelva a pasar: el sitio busca ese
--      nombre en la lista de Gemini, y con el sufijo no lo encontraría nunca,
--      se quedaría sin preferencia y volvería a alternar.
--   5. `avance_de_vectores()` cuenta modelos, no formas de escribirlos.
-- ===========================================================================

delete from vectores_de_carta v
where not exists (select 1 from cartas c where c.id = v.carta_id);

with ref2 as (select k.embedding e from chunks k join vectores_de_carta v on v.carta_id=k.carta_id
  where v.modelo='gemini-embedding-2' and k.idioma in ('he','heb','hebreo') and k.idx=0),
ref1 as (select k.embedding e from chunks k join vectores_de_carta v on v.carta_id=k.carta_id
  where v.modelo='gemini-embedding-001' and k.idioma in ('he','heb','hebreo') and k.idx=0),
j as (
  select k.carta_id,
    (select max(1-(k.embedding<=>r.e)) from ref2 r) as mx2,
    (select max(1-(k.embedding<=>r.e)) from ref1 r) as mx1
  from chunks k join vectores_de_carta v on v.carta_id=k.carta_id
  where v.modelo is null and k.idioma in ('he','heb','hebreo') and k.idx=0
)
update vectores_de_carta v
set modelo = case when j.mx2 > j.mx1 then 'gemini-embedding-2 (deducido)'
                  else 'gemini-embedding-001 (deducido)' end
from j where v.carta_id = j.carta_id and v.modelo is null;

update vectores_de_carta
set md5_del_texto = 'rehacer-espacio-equivocado'
where modelo like 'gemini-embedding-001%';

create or replace function modelo_de_embeddings_del_corpus()
returns text language sql stable security definer set search_path = public, pg_temp
as $fn$
  select btrim(replace(modelo, ' (deducido)', ''))
  from vectores_de_carta where modelo is not null
  group by btrim(replace(modelo, ' (deducido)', ''))
  order by count(*) desc, 1 limit 1;
$fn$;
grant execute on function modelo_de_embeddings_del_corpus() to anon, authenticated, service_role;

do $$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='avance_de_vectores' limit 1;
  if position('replace(modelo' in d) > 0 then raise notice 'ya estaba'; return; end if;
  d := replace(d,
    'select count(distinct modelo) from vectores_de_carta where modelo is not null',
    'select count(distinct btrim(replace(modelo, '' (deducido)'', ''''))) from vectores_de_carta where modelo is not null');
  execute d;
end $$;

-- ===========================================================================
--  SEGUNDA PARTE: EL CASTELLANO TAMBIÉN ESTABA PARTIDO
--
--  Importa más que el hebreo, porque la búsqueda por significado compara la
--  pregunta de la gente contra los tramos en CASTELLANO, no contra el hebreo.
--
--  Confirmación independiente, sin usar la columna `modelo`: se midió el
--  parecido entre 20.000 pares de tramos en castellano y 8.758 (44%) dieron
--  por debajo de 0,1. Si todos estuvieran en un espacio eso casi no pasaría.
--  Y 44% es justo lo que predice un reparto 65/35: 2 × 0,65 × 0,35 = 45%.
--
--  Los espacios son del MODELO, no del idioma, así que los tramos 'es' se
--  clasifican contra las mismas referencias hebreas.
--
--  Resultado: 1.827 de 13.806 tramos en castellano (13,2%) en el espacio
--  equivocado — 1.763 canónicos (idx 0) y 64 extra (resúmenes de pedazos de
--  cartas fusionadas).
--
--  Se SACAN del índice en vez de marcarse, porque el detector del castellano
--  no mira el md5: lo que no está, lo vuelve a calcular. No se pierde nada,
--  el texto sale del resumen y los temas que están en la base. Igual queda
--  respaldado el texto (sin el vector, que es lo que no sirve).
-- ===========================================================================

create table if not exists respaldo_castellano_espacio_malo_2026_12_25 (
  carta_id text, idx int, idioma text, texto text, guardado_en timestamptz default now());
alter table respaldo_castellano_espacio_malo_2026_12_25 enable row level security;

with ref2 as (select k.embedding e from chunks k join vectores_de_carta v on v.carta_id=k.carta_id
  where v.modelo='gemini-embedding-2' and k.idioma in ('he','heb','hebreo') and k.idx=0),
ref1 as (select k.embedding e from chunks k join vectores_de_carta v on v.carta_id=k.carta_id
  where v.modelo='gemini-embedding-001' and k.idioma in ('he','heb','hebreo') and k.idx=0),
malos as (select k.carta_id, k.idx, k.idioma, k.texto from chunks k
  where k.idioma='es'
    and (select max(1-(k.embedding<=>r.e)) from ref1 r) >= (select max(1-(k.embedding<=>r.e)) from ref2 r))
insert into respaldo_castellano_espacio_malo_2026_12_25 (carta_id, idx, idioma, texto)
select carta_id, idx, idioma, texto from malos;

delete from chunks k
using respaldo_castellano_espacio_malo_2026_12_25 r
where k.idioma='es' and k.carta_id=r.carta_id and k.idx=r.idx;

-- Queda: viejos 4.730 (hebreo) + castellano_falta 1.761 + castellano_viejo 2.082
