-- ===========================================================================
--  DEDUPLICAR LAS CARTAS SUELTAS
--  Aplicado en la base el 25/12/2026. El corpus pasó de 13.613 a 13.398.
-- ===========================================================================
--
--  QUÉ SE ENCONTRÓ
--  ---------------
--  Comparando el texto hebreo normalizado (sólo las letras, sin espacios ni
--  puntuación) de las 13.229 cartas de más de 200 caracteres:
--
--    - 425 cartas son IDÉNTICAS a otra, en 210 grupos.
--    - NINGUNA cruza de tomo. Los 32 tomos impresos no tienen un solo
--      duplicado. Los 425 están todos en la colección de cartas sueltas.
--
--  Y se ve por qué. Son la misma carta archivada bajo dos años hebreos:
--
--      5704/5704-01-28 - Vayishlach 5777#02
--      5708/5708-03-19 - Vayishlach 5777#02
--
--  El sufijo `Vayishlach 5777#02` —la referencia a la publicación original—
--  es idéntico. Lo que cambia es la carpeta del año.
--
--  ESTO CONFIRMA, DESDE OTRO ÁNGULO, QUE EL NOMBRE DEL ARCHIVO NO ES LA FECHA
--  DE LA CARTA. Si la misma carta está archivada en la carpeta 5704 y en la
--  5708, es imposible que las dos sean su año. (Ver la sección de fechas del
--  informe: durante un día se creyó que 503 cartas tenían el año mal, y lo que
--  pasaba era esto.)
--
--  POR QUÉ NO ALCANZABA CON BORRAR
--  -------------------------------
--  Las copias no son idénticas en todo: sólo en el texto.
--
--    - 201 de los 210 grupos tienen RESÚMENES DISTINTOS. Cada copia recibió
--      el suyo cuando se generaron con el modelo.
--    - 27 grupos tienen FECHAS DISTINTAS para el mismo texto.
--    - Los temas, el destinatario y el número de carta están en una copia y
--      en la otra no, según el caso.
--
--  Así que borrar la segunda a ciegas perdía datos. Lo que hace este archivo
--  es fusionar primero y borrar después.
--
--  CÓMO SE ELIGE CUÁL SE QUEDA
--  ---------------------------
--  Por orden de prioridad:
--    1. la que tiene traducciones guardadas (se borrarían en cascada);
--    2. la que tiene una fecha gregoriana COHERENTE con su propia fecha
--       hebrea, verificada con `heb_a_gregoriana`;
--    3. la que tiene fecha, después número de carta, después destinatario;
--    4. la que tiene más temas, y por último el resumen más largo.
--
--  Y a esa se le completa todo lo que le falte desde las otras: unión de
--  temas y festividades, resumen más largo, y el primer valor no vacío de
--  cada campo.
--
--  OJO CON LAS CASCADAS
--  --------------------
--  `chunks.carta_id` y `traducciones.carta_id` tienen ON DELETE CASCADE, así
--  que borrar una carta borra también sus vectores y sus traducciones. Por eso
--  la regla 1 de arriba. Verificado después: las 34 traducciones siguen ahí.
--
-- ===========================================================================

-- PASO 1 · respaldo completo de las 425, antes de tocar nada
create table if not exists respaldo_duplicadas_2026_12_25 as select * from cartas where false;
alter table respaldo_duplicadas_2026_12_25 add column if not exists grupo text;
alter table respaldo_duplicadas_2026_12_25 add column if not exists se_queda boolean;

create temp table dup as
with v as (select id, regexp_replace(coalesce(texto,''), '[^א-ת]', '', 'g') as limpio
           from cartas where libro_id = 'igrot_90'),
     w as (select * from v where length(limpio) >= 200),
     g as (select md5(limpio) as hh from w group by 1 having count(*) > 1)
select w.id, md5(w.limpio) as hh from w join g on md5(w.limpio) = g.hh;

create temp table elegidas as
select distinct on (d.hh) d.hh, c.id
from dup d join cartas c on c.id = d.id
order by d.hh,
  (exists (select 1 from traducciones t where t.carta_id = c.id)) desc,
  (c.fecha_gregoriana is not null
   and heb_a_gregoriana(c.dia_hebreo, c.mes_hebreo, c.anio_hebreo) = c.fecha_gregoriana) desc,
  (c.fecha_gregoriana is not null) desc,
  (c.numero_carta is not null) desc,
  (c.destinatario is not null) desc,
  coalesce(array_length(c.temas, 1), 0) desc,
  length(coalesce(c.resumen_es, '')) desc,
  c.id;

delete from respaldo_duplicadas_2026_12_25;
insert into respaldo_duplicadas_2026_12_25
select c.*, d.hh, (e.id is not null)
from cartas c join dup d on d.id = c.id
left join elegidas e on e.id = c.id;

-- PASO 2 · fusionar lo mejor de cada copia en la que se queda
create temp table fusion as
with todas as (select e.id as keep_id, c.* from elegidas e
               join dup d on d.hh = e.hh join cartas c on c.id = d.id),
escalares as (
  select keep_id,
    (array_agg(numero_carta order by numero_carta) filter (where numero_carta is not null))[1] as numero_carta,
    (array_agg(numero_carta_valor) filter (where numero_carta_valor is not null))[1] as numero_carta_valor,
    (array_agg(pagina_inicio) filter (where pagina_inicio is not null))[1] as pagina_inicio,
    (array_agg(encabezado order by length(encabezado) desc) filter (where coalesce(btrim(encabezado),'') <> ''))[1] as encabezado,
    (array_agg(fecha_hebrea_texto order by length(fecha_hebrea_texto) desc) filter (where coalesce(btrim(fecha_hebrea_texto),'') <> ''))[1] as fecha_hebrea_texto,
    (array_agg(dia_hebreo) filter (where dia_hebreo is not null))[1] as dia_hebreo,
    (array_agg(mes_hebreo) filter (where coalesce(btrim(mes_hebreo),'') <> ''))[1] as mes_hebreo,
    (array_agg(anio_hebreo) filter (where anio_hebreo is not null))[1] as anio_hebreo,
    (array_agg(fecha_gregoriana) filter (where fecha_gregoriana is not null))[1] as fecha_gregoriana,
    (array_agg(anio_gregoriano) filter (where anio_gregoriano is not null))[1] as anio_gregoriano,
    (array_agg(lugar order by length(lugar) desc) filter (where coalesce(btrim(lugar),'') <> ''))[1] as lugar,
    (array_agg(destinatario order by length(destinatario) desc) filter (where coalesce(btrim(destinatario),'') <> ''))[1] as destinatario,
    (array_agg(resumen_es order by length(resumen_es) desc) filter (where coalesce(btrim(resumen_es),'') <> ''))[1] as resumen_es
  from todas group by keep_id),
t_temas as (select keep_id, array_agg(distinct x order by x) as v from todas, lateral unnest(coalesce(temas,'{}')) x group by keep_id),
t_fest  as (select keep_id, array_agg(distinct x order by x) as v from todas, lateral unnest(coalesce(festividades,'{}')) x group by keep_id),
t_fm    as (select keep_id, array_agg(distinct x order by x) as v from todas, lateral unnest(coalesce(festividades_mencionadas,'{}')) x group by keep_id)
select s.*, t_temas.v as temas_u, t_fest.v as fest_u, t_fm.v as fm_u
from escalares s
left join t_temas on t_temas.keep_id = s.keep_id
left join t_fest  on t_fest.keep_id  = s.keep_id
left join t_fm    on t_fm.keep_id    = s.keep_id;

update cartas k set
  numero_carta = f.numero_carta, numero_carta_valor = f.numero_carta_valor,
  pagina_inicio = f.pagina_inicio, encabezado = f.encabezado,
  fecha_hebrea_texto = f.fecha_hebrea_texto, dia_hebreo = f.dia_hebreo,
  mes_hebreo = f.mes_hebreo, anio_hebreo = f.anio_hebreo,
  fecha_gregoriana = f.fecha_gregoriana, anio_gregoriano = f.anio_gregoriano,
  lugar = f.lugar, destinatario = f.destinatario, resumen_es = f.resumen_es,
  temas = coalesce(f.temas_u, k.temas),
  festividades = coalesce(f.fest_u, k.festividades),
  festividades_mencionadas = coalesce(f.fm_u, k.festividades_mencionadas)
from fusion f where k.id = f.keep_id;

-- PASO 3 · borrar las sobrantes (los chunks se van solos por la cascada)
delete from cartas where id in (select id from dup) and id not in (select id from elegidas);

-- PASO 4 · el contador guardado de cada tomo queda viejo después de borrar
update libros l set total_cartas = x.n
from (select libro_id, count(*) as n from cartas group by 1) x
where x.libro_id = l.id and l.total_cartas <> x.n;

-- EL CONTROL. Esperado el 25/12/2026:
--   cartas 13398 · sueltas 2878 · duplicados 0 · traducciones 34 · desincronizados 0
select (select count(*) from cartas)                                   as cartas,
       (select count(*) from cartas where libro_id = 'igrot_90')       as sueltas,
       (select count(*) from (
          select md5(regexp_replace(coalesce(texto,''), '[^א-ת]', '', 'g')) h
          from cartas
          where length(regexp_replace(coalesce(texto,''), '[^א-ת]', '', 'g')) >= 200
          group by 1 having count(*) > 1) z)                           as duplicados,
       (select count(*) from traducciones)                             as traducciones,
       (select count(*) from (
          select l.id from libros l left join cartas c on c.libro_id = l.id
          group by l.id, l.total_cartas having count(c.id) <> l.total_cartas) z)
                                                                       as desincronizados;
