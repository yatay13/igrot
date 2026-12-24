-- ===========================================================================
--  LAS CARTAS QUE EL SEGMENTADOR PARTIÓ AL MEDIO
--  Aplicado el 25/12/2026. 319 pedazos volvieron a sus 300 cartas.
-- ===========================================================================
--
--  QUÉ PASABA
--  ----------
--  En los tomos que se escanearon y pasaron por OCR con la vista, el ב"ה que
--  encabeza cada carta muchas veces no se leyó. Sin esa marca, el segmentador
--  no supo dónde empezaba cada carta y cortó por página. El resultado son
--  registros que no son cartas sino pedazos de una, y que además dejan a la
--  carta anterior sin su final.
--
--  Se ve a simple vista cuando se leen dos registros seguidos:
--
--    una carta termina en …בהנוגע לעצמו כל   y la siguiente empieza en אחד יכול
--    una carta termina en …בנסיעה למרון ביום ל"ג  y la siguiente en בעומר הבע"ל
--    una carta termina en …פרנסה בגשמיות ופרנסה   y la siguiente en ברוחניות
--    una carta termina en …שיהי' בכל דרכיך        y la siguiente en - דעהו
--
--  «כל אחד», «ל"ג בעומר», «פרנסה ברוחניות», «בכל דרכיך דעהו»: palabras de una
--  misma frase repartidas en dos registros distintos.
--
--  CUÁNTAS ERAN
--  ------------
--  Medido sobre las 13.856: 1.390 registros (10,4%) no abrían con ב"ה y la
--  carta anterior tampoco cerraba con una fórmula de despedida. No estaba
--  repartido parejo, y eso fue lo que lo volvió creíble:
--
--    tomos 3,4,6,7,10,11,20-26,29-32 .... menos del 4%
--    tomos 1, 5 y 28 .................... entre 15% y 24%
--    tomos 13,14,15,16,17,18 y 19 ....... entre 17% y 21%, los siete
--
--  POR QUÉ NO SE FUSIONARON LAS 1.390
--  ----------------------------------
--  Ese primer detector se probó leyendo catorce casos reales uno por uno y
--  acertaba menos de la mitad. Los errores tenían causas concretas:
--
--    · el OCR escribe ב"ח, ב"פ o ביי"ה en vez de ב"ה
--    · el tomo 28 trae el texto con las letras separadas: «ב " ה»
--    · en las cartas sueltas el número va adelante: «11 מכתב», «21 יו"ד שבט»
--    · hay registros que arrancan con su propio número de carta: «א'תתקפא»
--    · el aparato editorial arranca con לעיל, לקמן, מהעתק, חלקה נדפס…
--
--  Con cada una de esas causas corregida, el detector quedó en 323 candidatos
--  y se volvió a medir con veinte casos NUEVOS, leídos uno por uno: 19 de 20.
--
--  EL CRITERIO FINAL, que es el de este archivo:
--    1. el registro no abre una carta (ninguna de las formas de arriba), y
--    2. la carta anterior no cierra con despedida, y
--    3. la carta anterior termina a mitad de frase (última letra hebrea o coma), y
--    4. las dos están en la misma página o en páginas contiguas.
--
--  LAS CARTAS SUELTAS QUEDAN AFUERA, A PROPÓSITO
--  ---------------------------------------------
--  En «90) אגרות נוספים» hay 663 orden_en_libro repetidos: cada suelta es un
--  documento aparte, no una página de un libro, así que «la carta anterior del
--  tomo» no quiere decir nada ahí y la página tampoco (van de 1 a 45 para
--  2.878 cartas). Son 6 casos de 325; se dejan como están.
--
--  LOS VECTORES NO SE RECALCULAN
--  -----------------------------
--  Los tramos del pedazo se MUDAN a la carta: el texto del tramo es el mismo y
--  ahora forma parte de la carta fusionada, así que el vector sigue valiendo.
--  No se gasta un gramo de cuota de Gemini. Se mudaron 732 tramos.
--
--  SE PUEDE VOLVER ATRÁS
--  ---------------------
--  respaldo_fusion_2026_12_25 guarda las 619 cartas que participaron (300
--  madres y 319 pedazos) con todas sus columnas, su papel y su puesto en la
--  cadena; respaldo_tramos_2026_12_25 guarda los 1.392 tramos.
-- ===========================================================================

-- 1 · EL PLAN. El padre se busca por grupos (suma corrida de los registros
--     que SÍ abren carta) y no por orden_en_libro, que no es único.
drop table if exists plan_fusion_2026_12_25;
create table plan_fusion_2026_12_25 as
with b as (
  select c.libro_id, c.id, c.orden_en_libro, c.pagina_inicio,
    ( regexp_replace(left(btrim(texto), 150), '\s', '', 'g') ~ 'ב["''׳״י]{1,3}[הפחת]'
      or btrim(texto) ~ '^[\[\(]'
      or btrim(texto) ~ '^[0-9]{1,4}[^א-ת]{0,4}(מכתב|(תשרי|חשון|מרחשון|כסלו|טבת|שבט|אדר|ניסן|אייר|סיון|תמוז|אב|אלול|חורף|קיץ))'
      or btrim(texto) ~ '^[א-ת]{1,2}[''׳][א-ת]{1,6}(\s|$)'
      or ( left(regexp_replace(btrim(texto), '\s', '', 'g'), 30) ~ '(תשרי|חשון|מרחשון|כסלו|טבת|שבט|אדר|ניסן|אייר|סיון|תמוז|אב|אלול|חורף|קיץ)'
           and left(regexp_replace(btrim(texto), '\s', '', 'g'), 45) ~ 'תש[א-ת"''׳״]{1,4}' )
      or left(regexp_replace(btrim(texto), '\s', '', 'g'), 60) ~ '^(לעיל|לקמן|מהעתק|נדפס|אגרותנוספות|ראההערה|ראהלעיל|ראהלקמן|תוכןדומה|חלקהנדפס)'
      or btrim(texto) ~ '^[^א-ת]{0,25}(לכבוד|הרה|מו"ה|מוה|מר |הנהלת|כבוד|האברך|מרת|הוו"ח|שלום וברכה)' ) as abre,
    lag(( right(btrim(texto), 350) ~ '(בברכה|בכבוד|ברכה והצלחה|מנחם שניא|המברך|בברכת|כט"ס|החותם|מזכיר)' )) over w as ant_cierra,
    lag(( right(btrim(texto), 1) ~ '[א-ת,]' )) over w as ant_mitad,
    lag(c.id) over w as ant_id, lag(c.pagina_fin) over w as ant_pag
  from cartas c where c.libro_id <> 'igrot_90'
  window w as (partition by c.libro_id order by c.orden_en_libro, c.id)
), marcadas as (
  select *, (not abre and ant_id is not null and not ant_cierra and ant_mitad
    and pagina_inicio is not null and ant_pag is not null and pagina_inicio - ant_pag between 0 and 1) as es_pedazo
  from b
), grupos as (
  select *, sum(case when es_pedazo then 0 else 1 end)
              over (partition by libro_id order by orden_en_libro, id rows unbounded preceding) as g
  from marcadas
), madres as (
  select libro_id, g, (array_agg(id order by orden_en_libro, id))[1] as madre_id
  from grupos where not es_pedazo group by libro_id, g
)
select p.libro_id, p.id as pedazo_id, p.orden_en_libro as orden_pedazo, m.madre_id,
       row_number() over (partition by p.libro_id, p.g order by p.orden_en_libro, p.id) as puesto
from grupos p join madres m on m.libro_id = p.libro_id and m.g = p.g
where p.es_pedazo;

-- Controles del plan: todos tienen que dar cero.
select (select count(*) from plan_fusion_2026_12_25 p join plan_fusion_2026_12_25 q on q.pedazo_id = p.madre_id) as madres_que_son_pedazo,
       (select count(*) from plan_fusion_2026_12_25 where pedazo_id = madre_id) as se_come_a_si_misma;

-- 2 · EL RESPALDO, antes de tocar nada.
drop table if exists respaldo_fusion_2026_12_25;
create table respaldo_fusion_2026_12_25 as
select c.*, 'madre'::text as papel, null::text as madre_de, null::int as puesto
  from cartas c where c.id in (select madre_id from plan_fusion_2026_12_25)
union all
select c.*, 'pedazo'::text, p.madre_id, p.puesto
  from cartas c join plan_fusion_2026_12_25 p on p.pedazo_id = c.id;

drop table if exists respaldo_tramos_2026_12_25;
create table respaldo_tramos_2026_12_25 as
select k.* from chunks k
 where k.carta_id in (select pedazo_id from plan_fusion_2026_12_25)
    or k.carta_id in (select madre_id  from plan_fusion_2026_12_25);

-- 3 · EL TEXTO. Se une con un ESPACIO, no con un renglón en blanco: el corte
--     era a mitad de frase, así que «…לעצמו כל» + «אחד יכול…» tiene que
--     leerse de corrido.
with j as (
  select p.madre_id,
         string_agg(btrim(c.texto), ' ' order by p.puesto) as texto_extra,
         string_agg(nullif(btrim(c.resumen_es), ''), ' ' order by p.puesto) as resumen_extra
  from plan_fusion_2026_12_25 p join cartas c on c.id = p.pedazo_id
  group by p.madre_id
)
update cartas m set
  texto = btrim(m.texto) || ' ' || j.texto_extra,
  resumen_es = nullif(btrim(coalesce(m.resumen_es, '') || ' ' || coalesce(j.resumen_extra, '')), ''),
  flags = array_append(array_remove(coalesce(m.flags, '{}'), 'sin_cierre_detectado'), 'fusionada_2026_12_25')
from j where m.id = j.madre_id;

-- 4 · LAS ETIQUETAS: unión de las de la carta y las de sus pedazos.
with tem as (select p.madre_id, array_agg(distinct e) arr from plan_fusion_2026_12_25 p join cartas c on c.id=p.pedazo_id, unnest(c.temas) e group by p.madre_id)
update cartas m set temas = (select array(select distinct x from unnest(coalesce(m.temas,'{}') || t.arr) x where x is not null)) from tem t where m.id = t.madre_id;

with fes as (select p.madre_id, array_agg(distinct e) arr from plan_fusion_2026_12_25 p join cartas c on c.id=p.pedazo_id, unnest(c.festividades) e group by p.madre_id)
update cartas m set festividades = (select array(select distinct x from unnest(coalesce(m.festividades,'{}') || f.arr) x where x is not null)) from fes f where m.id = f.madre_id;

with fem as (select p.madre_id, array_agg(distinct e) arr from plan_fusion_2026_12_25 p join cartas c on c.id=p.pedazo_id, unnest(c.festividades_mencionadas) e group by p.madre_id)
update cartas m set festividades_mencionadas = (select array(select distinct x from unnest(coalesce(m.festividades_mencionadas,'{}') || f.arr) x where x is not null)) from fem f where m.id = f.madre_id;

-- 5 · LOS TRAMOS se mudan a la carta, con un idx que no choque con los suyos.
with base as (
  select k.id as chunk_id, p.madre_id, k.idioma,
         row_number() over (partition by p.madre_id, k.idioma order by p.puesto, k.idx) as n
  from chunks k join plan_fusion_2026_12_25 p on p.pedazo_id = k.carta_id
), topes as (select carta_id, idioma, max(idx) as tope from chunks group by carta_id, idioma)
update chunks k set carta_id = b.madre_id, idx = coalesce(t.tope, -1) + b.n
from base b left join topes t on t.carta_id = b.madre_id and t.idioma = b.idioma
where k.id = b.chunk_id;

-- 6 · Fuera los registros que ya volvieron a su carta, y a sincronizar.
delete from cartas where id in (select pedazo_id from plan_fusion_2026_12_25);

update cartas set n_palabras = array_length(regexp_split_to_array(btrim(texto), '\s+'), 1)
where 'fusionada_2026_12_25' = any(flags);

update libros b set total_cartas = (select count(*) from cartas c where c.libro_id = b.id);

-- EL CONTROL. Esperado el 25/12/2026: 13537 cartas, 300 fusionadas, y los
-- tres ceros.
select (select count(*) from cartas)                                                             as cartas,
       (select count(*) from cartas where 'fusionada_2026_12_25' = any(flags))                   as fusionadas,
       (select count(*) from chunks k where not exists (select 1 from cartas c where c.id=k.carta_id))       as tramos_huerfanos,
       (select count(*) from traducciones t where not exists (select 1 from cartas c where c.id=t.carta_id)) as traducciones_huerfanas,
       (select count(*) from libros b where b.total_cartas <> (select count(*) from cartas c where c.libro_id=b.id)) as tomos_desincronizados;

-- ===========================================================================
--  CÓMO VOLVER ATRÁS, si hiciera falta
--  ---------------------------------------------------------------------------
--    update cartas m set texto = r.texto, resumen_es = r.resumen_es,
--           temas = r.temas, festividades = r.festividades,
--           festividades_mencionadas = r.festividades_mencionadas,
--           n_palabras = r.n_palabras, flags = r.flags
--      from respaldo_fusion_2026_12_25 r
--     where r.papel = 'madre' and m.id = r.id;
--
--    insert into cartas select <columnas> from respaldo_fusion_2026_12_25 where papel = 'pedazo';
--    update chunks k set carta_id = r.carta_id, idx = r.idx
--      from respaldo_tramos_2026_12_25 r where k.id = r.id;
--    update libros b set total_cartas = (select count(*) from cartas c where c.libro_id = b.id);
-- ===========================================================================
