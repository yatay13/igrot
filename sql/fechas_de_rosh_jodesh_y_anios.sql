-- ===========================================================================
--  LAS FECHAS: ROSH JÓDESH LEÍDO COMO «ADAR», Y LOS AÑOS FUERA DEL TOMO
--  (aplicado el 27/12/2026)
--
--  Dos arreglos de fechas, los dos con el MISMO control objetivo, que es lo
--  que de verdad sirve para la próxima vez: LA POSICIÓN DE LA CARTA DENTRO
--  DEL TOMO. Los tomos están ordenados cronológicamente, así que la fecha de
--  una carta tiene que caer entre la de la carta anterior y la de la
--  siguiente. Es una prueba independiente del texto: no la puede pasar una
--  fecha inventada.
--
--  ---------------------------------------------------------------------
--  1. אדר"ח LEÍDO COMO EL MES DE ADAR (39 cartas)
--
--  En el encabezado, אדר"ח es א' דראש חודש: «el primer día de Rosh Jódesh
--  de <mes>». El mes viene DESPUÉS. El analizador agarró las tres primeras
--  letras —א-ד-ר— y las tomó por el mes de Adar, tirando el mes de verdad.
--
--  No es un detalle: la carta 22) כב::00013 dice אדר"ח מ"ח (Rosh Jódesh de
--  Marjeshván) y figuraba en Adar, o sea cuatro meses más tarde. Otras
--  cuatro del tomo 17 (que es el de VERANO de תשי"ח) figuraban en febrero.
--
--  Qué se arregló, leyendo el encabezado de cada una:
--    * 14 donde el mes de verdad es otro: 4 con מ"ח (Marjeshván) y 10 con
--      אייר. Ahí el error era de meses enteros.
--    * 7 donde el encabezado dice אד"ש (אדר שני) y la base tenía Adar a
--      secas en un año bisiesto, que el conversor lee como Adar I.
--    * 11 donde dice אד"ר (אדר ראשון): se escribió «אדר א» para que la
--      etiqueta deje de ser ambigua. La fecha no cambia.
--    * 7 a las que sólo les faltaba el día: el encabezado dice אדר"ח <mes>
--      y la base ya tenía ese mes y ese año, así que el día es 1. Antes no
--      tenían fecha gregoriana; ahora sí.
--
--  LA CONFIRMACIÓN, y es fuerte: de las 38 que están en tomos impresos, 37
--  quedan después de la carta anterior y 35 antes de la siguiente. Las que
--  no, fallan por uno a tres días. Los casos más lindos: 6) ו::00002 al
--  00006 son las primeras cartas del tomo de VERANO de תשי"ב y ahora dan
--  1 de Iyar; 16) טז::00034 cae el 26/10/1957 entre dos del 24/10/1957,
--  cuando antes decía febrero de 1958.
--
--  LO QUE NO SE TOCÓ, a propósito: א' דר"ח es en rigor el día 30 del mes
--  anterior (Rosh Jódesh dura dos días cuando el mes que termina tiene 30).
--  El corpus entero —29 cartas más que ya estaban bien— lo guarda como día 1
--  del mes nombrado. Se siguió esa convención para no dejar 14 outliers; la
--  diferencia es de un día.
--
--  Respaldo: respaldo_fechas_roshjodesh_2026_12_27.
--
--  ---------------------------------------------------------------------
--  2. AÑOS QUE CAEN FUERA DEL TOMO (118 cartas)
--
--  175 cartas tenían un anio_hebreo que no puede ser: queda fuera del rango
--  del propio tomo. Una carta del tomo de תשי"ד fechada en 1944.
--
--  LA CAUSA es la de siempre, la gershayim: el OCR escribe תשי"ד como תשייד,
--  el analizador lee תש"ד y se pierden exactamente diez años. De ahí que el
--  salto más común sea de 10 (73 casos) y el siguiente de 9 (תשט"ז leído
--  תש"ז, 8 casos). Las demás son la misma familia con otras letras:
--  כ leída ב (תשכ"א escrito תשבייא), ל leída י (תשל"ז por תשי"ז), y el año
--  tomado del pie de publicación (ה'תשמ"א) en vez del encabezado.
--
--  EL MÉTODO, que es lo que importa: no se adivina el año leyendo el
--  encabezado roto —eso ya se probó dos veces y da 88%, que no alcanza—.
--  Se prueban TODOS los años del rango del tomo, se calcula la fecha con
--  heb_a_gregoriana, y se acepta sólo si UNO SOLO cae entre la fecha de la
--  carta anterior y la de la siguiente. Las vecinas que se usan son cartas
--  sanas (año dentro del rango), nunca otra sospechosa.
--
--  De las 175: 118 tienen un único año posible, y son 118 de 118, sin
--  ninguna ambigua. Las 57 que quedan no se tocan: 34 no tienen día o mes,
--  así que no hay fecha que probar.
--
--  SE LEYERON 50 A MANO antes de escribir: las 37 cuyo salto no es de 9 ni
--  de 10, y 13 al azar de las otras. 50 de 50 correctas. Varias se confirman
--  solas porque el encabezado dice el año bueno con todas las letras y el
--  que estaba guardado venía del pie de página.
--
--  El más lindo: 'א-תשל''ב::00073 decía 5701 porque el año está escrito como
--  cronograma —«שנת כ"י תש"א את ראש בני ישראל», el versículo de Ki Tisá— y
--  el analizador leyó תש"א. Es תשל"א (5731), que es justo el tomo.
--
--  Respaldo: respaldo_anios_fuera_de_tomo_2026_12_27.
--  El detalle de cada una (año viejo, año nuevo, fechas vecinas) queda en
--  analisis_anios_2026_12_27.
--
--  Después del arreglo: 0 de las 118 sigue fuera de rango, y el año máximo
--  de los tomos impresos bajó de 1981 a 1979, que es lo que cubre el tomo 32.
-- ===========================================================================

-- El control que vale para cualquier arreglo de fechas futuro:
-- ¿la fecha de cada carta cae entre la de su vecina anterior y la siguiente?
with orden as (
  select id, libro_id, orden_en_libro, fecha_gregoriana,
         lag(fecha_gregoriana) over (partition by libro_id order by orden_en_libro) as antes,
         lead(fecha_gregoriana) over (partition by libro_id order by orden_en_libro) as despues
  from cartas where fecha_gregoriana is not null and libro_id <> 'igrot_90')
select count(*) as con_fecha,
       count(*) filter (where antes is null or fecha_gregoriana >= antes) as ok_con_la_anterior,
       count(*) filter (where despues is null or fecha_gregoriana <= despues) as ok_con_la_siguiente
from orden;

-- Y el que detecta años imposibles: fuera del rango del propio tomo.
with rango as (
  select libro_id,
         percentile_disc(0.05) within group (order by anio_hebreo) as bajo,
         percentile_disc(0.95) within group (order by anio_hebreo) as alto
  from cartas where libro_id <> 'igrot_90' and anio_hebreo is not null
  group by libro_id)
select count(*) as fuera_del_rango_de_su_tomo
from cartas c join rango r using (libro_id)
where c.libro_id <> 'igrot_90' and c.anio_hebreo is not null
  and (c.anio_hebreo < r.bajo - 2 or c.anio_hebreo > r.alto + 2);
