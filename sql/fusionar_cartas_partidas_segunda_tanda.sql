-- ===========================================================================
--  LAS CARTAS QUE SIGUEN PARTIDAS AL MEDIO (segunda tanda, 25/12)
--
--  QUÉ SE PREGUNTÓ: después de la fusión de 300 cartas del 25/12, ¿queda algo
--  por arreglar?
--
--  LO QUE SE MIDIÓ, en este orden:
--
--    detector del 25/12 (el de la primera fusión) ..... 336 candidatas
--    leídas 15 a mano ................................. 5 reales (33%)
--
--  O sea: dos de cada tres eran falsas alarmas. Pero al leerlas se vio que
--  los diez errores tenían TRES causas concretas:
--
--    · el número de carta queda suelto al final de la anterior (ו'תקעד) y la
--      siguiente abre con el suyo;
--    · el OCR escribe ב"ה como ביה, sin comillas;
--    · la firma del Rebe va seguida del cargo (יו"ר ועד הפועל), así que no
--      quedaba al final del texto y el detector no la veía como despedida.
--
--  Tapadas esas tres, el detector pasó de 336 a 76 candidatas. Se leyeron
--  LAS 76 una por una:
--
--    reales ....... 46   (61%)
--    falsas ....... 30
--
--  POR QUÉ NO SE AUTOMATIZÓ IGUAL. 61% no alcanza: la casa fijó 95% como
--  umbral para escribir sin mirar, y por buenas razones — una fusión mal
--  hecha destruye dos cartas de una vez y no se nota nunca más. Así que no
--  se fusionó «lo que dice el detector» sino **lo que se leyó y se confirmó**.
--
--  Y DE LAS 46 REALES SE DEJARON 7 AFUERA. Son las que traen aparato
--  editorial metido justo en la costura («מוה"ר ניסן: עבער», «מהעתק
--  המזכירות»): el texto sí continúa, pero pegarlas tal cual mete esa basura
--  en medio de una frase. Limpiarlas es otro juicio, y cada juicio que se
--  suma es otra manera de equivocarse.
--
--  RESULTADO: 39 cartas reparadas. El corpus pasó de 13.537 a 13.498.
--
--  Costuras verificadas a mano después de escribir:
--
--      ...שאז | אתי מר      ->  שאז אתי מר        (la cita del Baal Shem Tov)
--      בכדי | להתגרש        ->  בכדי להתגרש       («para divorciarse»)
--      פרוץ מרוח | צפונית   ->  פרוץ מרוח צפונית
--      שחטא ורוצה | בתשובה  ->  שחטא ורוצה בתשובה
--
--  LO QUE NO HACE FALTA TOCAR A MANO DESPUÉS: `texto_md5`, `texto_tsv`,
--  `busqueda_es` y `tiene_texto` son columnas GENERADAS, se recalculan solas.
--  Y `chunks` tiene ON DELETE CASCADE, así que borrar el pedazo borra sus
--  vectores. Como el md5 de la carta cambió, el detector de vectores las ve
--  como «viejas» y se rehacen solas en la próxima tanda.
--
--  PARA DESHACERLO: el texto original de las 78 cartas (las 39 que quedaron y
--  los 39 pedazos borrados) está en `respaldo_fusion_2026_12_25b`, con la
--  columna `papel` diciendo cuál era cuál.
-- ===========================================================================

create table if not exists plan_fusion_2026_12_25b (
  n int primary key, ant text not null, sig text not null
);
alter table plan_fusion_2026_12_25b enable row level security;

create table if not exists respaldo_fusion_2026_12_25b (
  id text, libro_id text, orden_en_libro int, texto text,
  resumen_es text, temas text[], n_palabras int, papel text
);
alter table respaldo_fusion_2026_12_25b enable row level security;

truncate plan_fusion_2026_12_25b;

with m as (
  select c.id, c.libro_id, c.orden_en_libro, c.pagina_inicio, c.pagina_fin, btrim(c.texto) as t,
    (btrim(c.texto) ~ '^[^\u0590-\u05FF]{0,14}(ב"ה|ב''ה|ב ?" ?ה|ביה|בייה|ב"ח|ב"פ|בה"ה)') as abre,
    (btrim(c.texto) ~ '^[\u0590-\u05FF]{1,2}''[\u0590-\u05FF]{1,6}[\s]' or btrim(c.texto) ~ '^[\u0590-\u05FF]{1,5}[\r\n]') as empieza_con_numero,
    (btrim(c.texto) ~ '(ברכה|הצלחה|בברכ|ידידו|דושה"ט|בכבוד|שניאורסאהן|שניאורסון)[^\u0590-\u05FF]{0,80}$'
     or btrim(c.texto) ~ '[\r\n][\u0590-\u05FF]{1,2}''?[\u0590-\u05FF]{0,6}\s*$') as cierra
  from cartas c where coalesce(btrim(c.texto),'') <> ''
),
pares as (
  select a.id as sig, b.id as ant, row_number() over (order by md5(a.id)) as n
  from m a join m b on b.libro_id=a.libro_id and b.orden_en_libro=a.orden_en_libro-1
  where not a.abre and not a.empieza_con_numero and a.t ~ '^[\u0590-\u05FF]'
    and not b.cierra and b.t ~ '[\u0590-\u05FF,]$' and a.libro_id <> 'igrot_90'
    and coalesce(a.pagina_inicio,0) - coalesce(b.pagina_fin, b.pagina_inicio, 0) between 0 and 1
)
insert into plan_fusion_2026_12_25b (n, ant, sig)
select n, ant, sig from pares
where n in (1,2,4,5,7,8,11,16,17,18,20,23,24,27,34,37,38,40,41,42,45,48,49,50,
            52,53,54,55,56,59,60,63,64,65,66,67,70,73,74);

insert into respaldo_fusion_2026_12_25b
select c.id, c.libro_id, c.orden_en_libro, c.texto, c.resumen_es, c.temas, c.n_palabras,
       case when exists (select 1 from plan_fusion_2026_12_25b p where p.ant = c.id)
            then 'se_queda' else 'se_borra' end
from cartas c
where exists (select 1 from plan_fusion_2026_12_25b p where p.ant = c.id or p.sig = c.id);

update cartas a
set texto = btrim(a.texto) || ' ' || btrim(s.texto)
from plan_fusion_2026_12_25b p
join cartas s on s.id = p.sig
where a.id = p.ant;

delete from cartas c
where exists (select 1 from plan_fusion_2026_12_25b p where p.sig = c.id);

update cartas c
set n_palabras = array_length(regexp_split_to_array(btrim(c.texto), '\s+'), 1)
where exists (select 1 from plan_fusion_2026_12_25b p where p.ant = c.id);

select 'pares elegidos'  as que, (select count(*)::text from plan_fusion_2026_12_25b) as dato
union all select 'guardadas en el respaldo', (select count(*)::text from respaldo_fusion_2026_12_25b)
union all select 'cartas que quedan ahora',  (select count(*)::text from cartas)
union all select 'los pedazos borrados siguen?', (select count(*)::text from cartas c join plan_fusion_2026_12_25b p on p.sig = c.id)
union all select 'las fusionadas quedaron con el md5 distinto', (
  select count(*)::text from cartas c join plan_fusion_2026_12_25b p on p.ant = c.id
  join vectores_de_carta v on v.carta_id = c.id where v.md5_del_texto is distinct from c.texto_md5);


-- ===========================================================================
--  SEGUNDA PARTE: LAS QUE TRAÍAN LA NOTA DEL EDITOR EN LA COSTURA
--
--  En la tanda de arriba se dejaron 7 afuera por eso. Al volver sobre ellas se
--  vio que eran más: de las 37 candidatas que quedaban, 15 empiezan con
--  aparato editorial. Leídas una por una, 10 son cortes reales y 5 no (en esas
--  5 el registro siguiente es SÓLO la nota del editor, o una carta nueva).
--
--  QUÉ LES PASA. El libro imprime al pie de página la nota de los editores
--  («מהעתק המזכירות», «מוה"ר ניסן: עבער», «אגרות נוספות אליו — לעיל...») y el
--  segmentador la metió al principio del pedazo siguiente. Así que el pedazo
--  es: [nota del editor] + [la carta, que sigue a mitad de frase].
--
--  CÓMO SE ARREGLÓ. No se borra la nota: es del libro y tiene valor (dice
--  quién es el destinatario y dónde más aparece). Se la mueve AL PIE, que es
--  de donde salió. La carta queda:
--
--      [parte 1] [parte 2, pegada donde cortaba]
--
--      [nota del editor]
--
--  DÓNDE SE CORTA. No se adivina con una regla: para cada una de las 10 se
--  anotó a mano la palabra exacta donde la carta retoma. Antes de escribir se
--  comprobó que esa marca aparece en el texto y que aparece UNA SOLA VEZ, así
--  que el corte no es ambiguo. El aparato que se movió mide entre 19 y 252
--  caracteres.
--
--  Costuras verificadas después de escribir:
--
--      ...געווען | דורכאוויס נויטיג      (nota al pie: מוה"ר מאיר: לבקובסקי)
--      ...בשקידה | ובהתמדה ובהנהגה טובה
--      ...מוטלת גם | כן חלק מהעבודה
--      ...בודאי צריך | להשמע להוראותם
--      ...ומכופלת כיון | שמזכיר שהוא הי'
--
--  RESULTADO DE LAS DOS TANDAS JUNTAS: 49 cartas reparadas, el corpus de
--  13.537 a 13.488. Quedan 27 candidatas con el criterio fuerte, todas ya
--  leídas y descartadas: son el número de carta suelto, la firma seguida del
--  cargo, o cartas nuevas sin ב"ה legible.
--
--  Respaldo en `respaldo_aparato_2026_12_25`; el plan, con la marca de cada
--  una, en `plan_aparato_2026_12_25`.
-- ===========================================================================

create table if not exists plan_aparato_2026_12_25 (
  n int primary key, ant text not null, sig text not null, marca text not null
);
alter table plan_aparato_2026_12_25 enable row level security;
truncate plan_aparato_2026_12_25;

with m as (
  select c.id, c.libro_id, c.orden_en_libro, c.pagina_inicio, c.pagina_fin, btrim(c.texto) as t,
    (btrim(c.texto) ~ '^[^\u0590-\u05FF]{0,14}(ב"ה|ב''ה|ב ?" ?ה|ביה|בייה|ב"ח|ב"פ|בה"ה)') as abre,
    (btrim(c.texto) ~ '^[\u0590-\u05FF]{1,2}''[\u0590-\u05FF]{1,6}[\s]' or btrim(c.texto) ~ '^[\u0590-\u05FF]{1,5}[\r\n]') as empieza_con_numero,
    (btrim(c.texto) ~ '(ברכה|הצלחה|בברכ|ידידו|דושה"ט|בכבוד|שניאורסאהן|שניאורסון)[^\u0590-\u05FF]{0,80}$'
     or btrim(c.texto) ~ '[\r\n][\u0590-\u05FF]{1,2}''?[\u0590-\u05FF]{0,6}\s*$') as cierra
  from cartas c where coalesce(btrim(c.texto),'') <> ''
),
pares as (
  select a.id as sig, b.id as ant, row_number() over (order by md5(a.id)) as n
  from m a join m b on b.libro_id=a.libro_id and b.orden_en_libro=a.orden_en_libro-1
  where not a.abre and not a.empieza_con_numero and a.t ~ '^[\u0590-\u05FF]'
    and not b.cierra and b.t ~ '[\u0590-\u05FF,]$' and a.libro_id <> 'igrot_90'
    and coalesce(a.pagina_inicio,0) - coalesce(b.pagina_fin, b.pagina_inicio, 0) between 0 and 1
),
elegidas(n, marca) as (values
  (9,  'היו המוש'),
  (14, 'דורכאוויס נויטיג'),
  (15, 'כאו"א בא וטענתו'),
  (16, 'ומוסג"פ העתק מכתבי'),
  (19, 'ובהתמדה ובהנהגה טובה'),
  (21, 'ראית פנים שא"א'),
  (24, 'כן חלק מהעבודה'),
  (26, 'להשמע להוראותם'),
  (28, 'שמזכיר שהוא הי'''),
  (32, 'ויפה שעה אחת קודם')
)
insert into plan_aparato_2026_12_25 (n, ant, sig, marca)
select p.n, p.ant, p.sig, e.marca from pares p join elegidas e on e.n = p.n;

select 'pares en el plan (tienen que ser 10)' as que, count(*)::text as dato
from plan_aparato_2026_12_25
union all
select 'la marca se encuentra en el texto?',
  (select count(*)::text from plan_aparato_2026_12_25 p join cartas c on c.id = p.sig
   where position(p.marca in c.texto) > 0)
union all
select 'la marca aparece MAS de una vez (ojo)',
  (select count(*)::text from plan_aparato_2026_12_25 p join cartas c on c.id = p.sig
   where (length(c.texto) - length(replace(c.texto, p.marca, ''))) / greatest(length(p.marca),1) > 1)
union all
select 'cuanto mide el aparato que se saca (minimo / maximo)',
  (select min(position(p.marca in c.texto)-1)::text || ' a ' || max(position(p.marca in c.texto)-1)::text
   from plan_aparato_2026_12_25 p join cartas c on c.id = p.sig where position(p.marca in c.texto) > 0);

create table if not exists respaldo_aparato_2026_12_25 (
  id text, libro_id text, orden_en_libro int, texto text,
  resumen_es text, temas text[], n_palabras int, papel text
);
alter table respaldo_aparato_2026_12_25 enable row level security;

insert into respaldo_aparato_2026_12_25
select c.id, c.libro_id, c.orden_en_libro, c.texto, c.resumen_es, c.temas, c.n_palabras,
       case when exists (select 1 from plan_aparato_2026_12_25 p where p.ant = c.id)
            then 'se_queda' else 'se_borra' end
from cartas c
where exists (select 1 from plan_aparato_2026_12_25 p where p.ant = c.id or p.sig = c.id);

update cartas a
set texto = btrim(a.texto)
         || ' '
         || btrim(substring(s.texto from position(p.marca in s.texto)))
         || chr(10) || chr(10)
         || btrim(substring(s.texto from 1 for position(p.marca in s.texto) - 1))
from plan_aparato_2026_12_25 p
join cartas s on s.id = p.sig
where a.id = p.ant and position(p.marca in s.texto) > 0;

delete from cartas c
where exists (select 1 from plan_aparato_2026_12_25 p where p.sig = c.id);

update cartas c
set n_palabras = array_length(regexp_split_to_array(btrim(c.texto), '\s+'), 1)
where exists (select 1 from plan_aparato_2026_12_25 p where p.ant = c.id);

update libros l set total_cartas = (select count(*) from cartas c where c.libro_id = l.id);

select 'cartas que quedan' as que, (select count(*)::text from cartas) as dato
union all select 'los pedazos borrados siguen?',
  (select count(*)::text from cartas c join plan_aparato_2026_12_25 p on p.sig = c.id)
union all select 'guardadas en el respaldo',
  (select count(*)::text from respaldo_aparato_2026_12_25)
union all select 'contadores de libros sincronizados',
  (select sum(total_cartas)::text from libros);
