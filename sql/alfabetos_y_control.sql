-- ===========================================================================
--  LETRAS DE OTROS ALFABETOS Y CARACTERES DE CONTROL
--
--  Este archivo documenta dos arreglos chicos y el MÉTODO, que es lo que de
--  verdad sirve para la próxima vez.
--
--  ---------------------------------------------------------------------
--  1. LOS CARACTERES DE CONTROL (2 cartas)
--
--  En `90) אגרות נוספים::5719/...Terumo 5772` no eran caracteres sueltos:
--  la carta tiene el cuerpo legible y después UNA COLA ENTERA donde cada
--  letra se convirtió en un carácter de control. Es texto que se perdió en
--  la codificación y no se puede recuperar: un carácter de control no
--  guarda qué letra era.
--
--  Se quitaron los controles y se limpiaron los espacios que quedaban
--  colgando. No se tocó una sola letra legible: lo que se fue es invisible
--  por definición, y mientras estaba ahí ensuciaba el índice de búsqueda y
--  hacía figurar la carta con más texto del que tiene (2.726 -> 2.534).
--  La otra carta tenía un solo carácter (1.740 -> 1.739).
--  Respaldo: respaldo_control_2026_12_25.
--
--  ---------------------------------------------------------------------
--  2. LAS LETRAS GRIEGAS Y CIRÍLICAS (169 palabras, 212 apariciones)
--
--  El OCR mete una letra griega o cirílica DENTRO de una palabra hebrea, en
--  lugar de la letra que se le parece: הקдеш por הקודש, העיюн por העיון,
--  ומסוגλ por ומסוגל.
--
--  QUÉ NO FUNCIONÓ, y conviene no repetirlo: reemplazar cada letra ajena
--  por un comodín y quedarse con la candidata MÁS FRECUENTE del
--  vocabulario. Para הפсах (que es הפסח) propone הפועל, porque hay 144
--  candidatas y elige la más común. Encima el OCR a veces cambia la
--  longitud, así que ni los largos coinciden.
--
--  QUÉ SÍ FUNCIONA: el mismo comodín, pero aceptando SOLO si hay UNA
--  candidata, y además exigiendo que esa candidata aparezca 2 o más veces
--  en el corpus. Lo segundo importa: si la candidata aparece una sola vez
--  puede ser ella misma otra palabra rota, y el arreglo propagaría el error.
--
--  De las 169, sólo 18 pasan el filtro. Se leyeron las 18 y se descartaron
--  2 a mano:
--    * חιריק -> חטריק: lo esperable era חיריק (la vocal jirik), así que la
--      candidata es a su vez un OCR roto.
--    * שδתוה -> שהתוה: no es una palabra reconocible.
--  Quedaron 16, aplicadas sobre 18 cartas. Respaldo:
--  respaldo_alfabetos_2026_12_25; la lista exacta en
--  arreglos_alfabeto_2026_12_25.
--
--  LAS OTRAS 151 SIGUEN PENDIENTES y necesitan mapeo a mano: no hay atajo
--  automático confiable. Queda escrito para no volver a intentarlo.
--
--  ---------------------------------------------------------------------
--  3. LA HERRAMIENTA QUE QUEDÓ: vocabulario_hebreo
--
--  Calcular el vocabulario al vuelo (unnest sobre 13.488 cartas) era lo que
--  hacía lentas todas las consultas de palabras, hasta el punto de que el
--  editor cortaba por tiempo. Ahora está materializado:
--
--      vocabulario_hebreo (palabra, veces, veces_en_limpio, largo)
--      174.831 palabras distintas, 3.222.446 apariciones
--
--  `veces_en_limpio` cuenta las apariciones en igrot_90, que es el texto
--  digital sin OCR y por eso sirve de diccionario de control: una forma que
--  no aparece ahí casi nunca es un artefacto. Es el criterio que resolvió
--  el apóstrofo leído como iud y los años hebreos.
--
--  Para regenerarla después de cambiar el corpus, ver el bloque de abajo.
-- ===========================================================================

-- Regenerar el vocabulario (correr después de cada corrección grande del texto)
drop table if exists vocabulario_hebreo;
create table vocabulario_hebreo as
with p as (
  select libro_id,
    unnest(regexp_split_to_array(texto, '[^'||chr(1488)||'-'||chr(1514)||chr(39)||chr(34)||']+')) as w
  from cartas
)
select w as palabra, count(*)::int as veces,
       count(*) filter (where libro_id='igrot_90')::int as veces_en_limpio,
       length(w)::int as largo
from p
where w ~ ('^['||chr(1488)||'-'||chr(1514)||chr(39)||chr(34)||']+$')
  and length(w) between 2 and 20
group by w;

alter table vocabulario_hebreo enable row level security;
create index on vocabulario_hebreo (largo);
create index on vocabulario_hebreo (palabra);

select 'palabras distintas' as que, count(*)::text as dato from vocabulario_hebreo
union all select 'apariciones', sum(veces)::text from vocabulario_hebreo;
