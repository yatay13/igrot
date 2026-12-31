-- =============================================================================
--  LOS ARREGLOS DEL 31 DE DICIEMBRE
--
--  Tres cosas, en este orden. Las tres ya están aplicadas en la base; esto
--  queda como registro de QUÉ se cambió y POR QUÉ, para poder volver atrás y
--  para no volver a buscar lo mismo dentro de seis meses.
--
--  Las tres salieron de la misma pregunta: «¿el arreglo que hicimos aquella
--  vez se aplicó a TODAS las columnas, o sólo a `texto`?». La respuesta, las
--  tres veces, fue «sólo a texto».
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. EL APÓSTROFO LEÍDO COMO IUD, EN LAS COLUMNAS QUE SE VEN EN PANTALLA
--
--    El 25/12 arreglamos שיי → שי' (y las otras cinco formas) en `cartas.texto`.
--    Lo que no vimos es que el mismo defecto estaba en los CAMPOS que la
--    página muestra en la ficha: destinatario, encabezado, fecha_hebrea_texto
--    y resumen_es. Medido el 31/12:
--
--        destinatario ......... 778 de 7.362
--        encabezado ...........  37
--        fecha_hebrea_texto ...  37
--        resumen_es ...........   1
--
--    Y la prueba de que es el OCR y no el original: los 778 están TODOS en
--    tomos escaneados, y hay 0 en las cartas sueltas, que vienen de texto
--    digital limpio. Además 2.507 destinatarios ya traían la forma buena
--    (שי'), así que no es una variante de escritura: es ruido de escaneo.
--
--    El arreglo es el mismo de aquella vez, palabra completa (\m...\M) para no
--    tocar una palabra más larga que contenga esas letras.
-- -----------------------------------------------------------------------------

create table if not exists respaldo_apostrofo_campos_2026_12_31 as
select id, destinatario, encabezado, fecha_hebrea_texto, resumen_es
from cartas where false;
alter table respaldo_apostrofo_campos_2026_12_31 enable row level security;

-- (el respaldo real se llenó con las 791 filas que iban a cambiar, antes de tocarlas)

-- las seis formas, igual que el 25/12:
--   שיי → שי'      תחיי → תחי'      הייו → הי"ו
--   נייע → נ"ע     זצייל → זצ"ל     שליטייא → שליט"א
-- (acá van con chr() porque el puente del navegador se rompe con hebreo
--  entre comillas dobles)


-- -----------------------------------------------------------------------------
-- 2. LETRAS ÁRABES EN EL DESTINATARIO
--
--    Mismo cuento: el arreglo de árabe anterior fue sólo sobre `texto`. En
--    `destinatario` quedaban 12. Se reemplazó SÓLO el token que contiene la
--    letra árabe, no el campo entero:
--
--      regexp_replace(destinatario, '[^[:space:]]*[\u0600-\u06ff][^[:space:]]*', <la palabra buena>)
--
--    Cada palabra buena se eligió contando cuántas veces aparece en el corpus
--    la candidata frente a su alternativa. Por ejemplo גזע: «גזע תרשישים»
--    aparece 16 veces y «גזר תרשישים» una sola, así que la buena es גזע.
--    Arregladas: נו"נ, אי"א (×3), הרבנית, החגיגות, ת"ו, גזע, באה"ק.
--
--    QUEDAN DOS que no se pueden recuperar, porque falta texto, no una letra:
--      igrot_2::00106  → המחוج החנכבד והנעלה ד
--      igrot_16::00272 → הוויית א٢
-- -----------------------------------------------------------------------------


-- -----------------------------------------------------------------------------
-- 3. EL DÍA DE LA SEMANA LEÍDO COMO DÍA DEL MES
--
--    Este salió solo: el control nuevo de traducciones (ver servicios.js)
--    marcó que la traducción de una carta decía «16 de Iyar» y la ficha decía
--    «4 de Iyar». Fui a mirar el hebreo y decía:
--
--        ב"ה, די ט"ז אייר, התרייץ
--
--    O sea «יום ד' ט"ז אייר» = MIÉRCOLES, 16 de Iyar. El ד' es el día de la
--    SEMANA (cuarto día = miércoles), no el del mes. El que leyó la fecha se
--    quedó con el primer número que encontró.
--
--    Buscado el patrón en todo el corpus —día ≤ 7 y el encabezado con un
--    segundo numeral con comillas— salieron 11 candidatas. Las leí a mano una
--    por una: 6 estaban mal y 5 eran correctas (ז' בטבת es «7 de Tevet» de
--    verdad, ו' שבט también). Las 6 que estaban mal:
--
--      igrot_21 ::00040  2 → 1   (יום ב' ר"ח אדר שני = lunes, Rosh Jodesh)
--      igrot_21 ::00046  5 → 17  (יום ה' י"ז טבת)
--      igrot_21 ::00047  1 → 22  (יום א' כ"ב אלול)
--      igrot_21 ::00020  4 → 16  (יום ד' ט"ז אייר)
--      igrot_1  ::00060  2 → 1   (יום ב' ר"ח אדר שני)
--      igrot_21 ::00018  1 → 15  (יום א' ט"ו טבת)
--      igrot_1  ::00084  3 → 2   (יום ב' ב' לחדש תמוז)
--
--    Y busqué la familia más ancha —cualquier encabezado con la palabra יום
--    seguida de letra— : son 80. Leí 13 y sólo 2 estaban mal, así que ahí el
--    patrón NO alcanza para escribir sin mirar. Quedan 78 sin revisar a mano,
--    anotadas acá para que el que siga sepa dónde están:
--
--      select id, dia_hebreo, left(texto, 70) from cartas
--      where dia_hebreo <= 7
--        and regexp_replace(left(texto,70),'\s+',' ','g') ~ '(יום|יוס) ?[א-ז][''י]';
-- -----------------------------------------------------------------------------

create table if not exists respaldo_dia_de_semana_2026_12_31 as
select id, dia_hebreo, mes_hebreo, anio_hebreo, fecha_gregoriana, anio_gregoriano
from cartas where false;
alter table respaldo_dia_de_semana_2026_12_31 enable row level security;

-- el update (ya aplicado), con la fecha gregoriana recalculada:
--
--   update cartas c set dia_hebreo = p.dia,
--     fecha_gregoriana = heb_a_gregoriana(p.dia, c.mes_hebreo, c.anio_hebreo),
--     anio_gregoriano  = extract(year from heb_a_gregoriana(p.dia, c.mes_hebreo, c.anio_hebreo))::int
--   from plan p where c.libro_id = p.libro and c.id like p.patron;


-- -----------------------------------------------------------------------------
-- 4. LAS DOS TRADUCCIONES QUE QUEDARON CON EL AÑO VIEJO
--
--    Cuando el 27/12 arreglamos los años hebreos de las cartas, dos cartas
--    que YA estaban traducidas cambiaron de año en la ficha y la traducción
--    quedó con el año de antes:
--
--      ::00041  la traducción decía 5707 y la ficha ahora dice 5717
--      ::00263  la traducción decía 5701 y la ficha ahora dice 5711
--
--    En los dos casos el hebreo del encabezado trae el año SIN el iud
--    (תש"ז en vez de תשי"ז), que es justamente el defecto que arreglamos en
--    la carta. La traducción había copiado bien lo que decía el original roto.
--
--    Se reemplazó el número dentro del texto traducido, nada más.
-- -----------------------------------------------------------------------------

-- update traducciones set texto = replace(texto, '5707', '5717')
-- where carta_id like '%::00041' and parte = 1 and texto like '%5707%';
-- update traducciones set texto = replace(texto, '5701', '5711')
-- where carta_id like '%::00263' and parte = 1 and texto like '%5701%';


-- -----------------------------------------------------------------------------
-- CÓMO VOLVER ATRÁS
-- -----------------------------------------------------------------------------
--
--   update cartas c set destinatario = r.destinatario, encabezado = r.encabezado,
--     fecha_hebrea_texto = r.fecha_hebrea_texto, resumen_es = r.resumen_es
--   from respaldo_apostrofo_campos_2026_12_31 r where r.id = c.id;
--
--   update cartas c set dia_hebreo = r.dia_hebreo, mes_hebreo = r.mes_hebreo,
--     anio_hebreo = r.anio_hebreo, fecha_gregoriana = r.fecha_gregoriana,
--     anio_gregoriano = r.anio_gregoriano
--   from respaldo_dia_de_semana_2026_12_31 r where r.id = c.id;
