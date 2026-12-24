-- ===========================================================================
--  LAS LETRAS ÁRABES QUE EL OCR PUSO EN LUGAR DE LAS HEBREAS
--  Aplicado en la base el 25/12/2026. Arregló 666 cartas y 785 tramos.
-- ===========================================================================
--
--  QUÉ PASABA
--  ----------
--  666 cartas tenían letras del alfabeto árabe metidas DENTRO de palabras
--  hebreas. No eran citas en árabe: eran letras sueltas reemplazando a su
--  equivalente hebrea. Por ejemplo:
--
--      دورکاויס   ->  דורכאויס   (ídish, «completamente»)
--      بשר        ->  בשר
--      הבוحנים    ->  הבוחנים
--      נקوو       ->  נקוו
--      וברخة      ->  וברכה      (el saludo de todas las cartas)
--
--  Esas palabras no se podían buscar. Una carta que dice וברכה escrito así
--  no aparecía nunca al buscar וברכה.
--
--  POR QUÉ PASA, Y POR QUÉ SE PUEDE ARREGLAR SIN ADIVINAR
--  ------------------------------------------------------
--  El hebreo y el árabe vienen del mismo alfabeto semítico y sus letras se
--  corresponden una a una, en el mismo orden: א-ا, ב-ب, ג-ج, ד-د, ה-ه, ו-و,
--  ז-ز, ח-ح, ט-ط, י-ي, כ-ك, ל-ل, מ-م, נ-ن, ס-س, ע-ع, פ-ف, צ-ص, ק-ق, ר-ر,
--  ש-ش, ת-ت.
--
--  El OCR, o la conversión de codificación, eligió el punto de código árabe
--  en vez del hebreo para la misma letra. Así que la vuelta atrás es exacta:
--  no hay que adivinar qué decía, hay que deshacer la correspondencia.
--
--  CÓMO SE VERIFICÓ ANTES DE ESCRIBIR
--  ----------------------------------
--  Se corrió la conversión en un SELECT sobre doce fragmentos reales y se
--  compararon el antes y el después. Las doce dieron palabras hebreas o
--  ídish correctas. Recién después se aplicó.
--
--  Las dos letras más frecuentes que quedaron para la segunda vuelta se
--  verificaron aparte, en contexto: `וברخة` sólo puede ser `וברכה`, que es
--  el saludo con el que cierran casi todas las cartas. Eso fijó خ = כ y
--  ة = ה.
--
--  LO QUE NO SE TOCÓ, A PROPÓSITO
--  ------------------------------
--  73 cartas tienen letras CIRÍLICAS. Ahí no hay regla segura:
--
--    - la mayoría son fonéticas y no una correspondencia de alfabeto
--      (`חрб` es `חרב`, `ומתхила` es `ומתחילה`), con vocales que en hebreo
--      no tienen letra propia;
--    - y al menos una es ruso de verdad, citado en la carta:
--      «לשון המורגל עתה подсознанием» — el Rebe cita la palabra rusa para
--      «subconsciente».
--
--  Una conversión automática destruiría esa cita. Se deja como está.
--
--  LAS COLUMNAS DE BÚSQUEDA SE ARREGLAN SOLAS
--  ------------------------------------------
--  `texto_tsv`, `texto_md5` y `tiene_texto` son columnas GENERADAS a partir
--  de `texto`, así que se recalculan en el mismo UPDATE. Lo que sí hay que
--  tocar a mano es `chunks.texto`, que es una copia aparte y es la que lee
--  la búsqueda vectorial.
--
--  Los vectores (`chunks.embedding`) quedan calculados sobre el texto viejo.
--  No se regeneran acá: las palabras afectadas eran ilegibles, así que el
--  vector no era mejor antes. Si alguna vez se revectoriza, se corrige solo.
--
-- ===========================================================================

-- El respaldo guarda el texto ORIGINAL de cada carta y cada tramo tocado.
create table if not exists respaldo_texto_arabe_2026_12_25 (
  tabla text, id text, carta_id text, idx int, texto_viejo text);
delete from respaldo_texto_arabe_2026_12_25;

insert into respaldo_texto_arabe_2026_12_25 (tabla, id, texto_viejo)
select 'cartas', id, texto from cartas where texto ~ '[\u0600-\u06FF]';

insert into respaldo_texto_arabe_2026_12_25 (tabla, carta_id, idx, texto_viejo)
select 'chunks', carta_id, idx, texto from chunks where texto ~ '[\u0600-\u06FF]';

-- PRIMERA VUELTA · las 22 letras del alfabeto, más cuatro variantes persas.
-- El regexp_replace de adelante borra los diacríticos árabes (fatha, kasra…),
-- que son marcas de vocal y no letras: en el hebreo no va nada en su lugar.
update cartas
set texto = translate(regexp_replace(texto, '[\u064B-\u0652\u0670]', '', 'g'),
                      'ابجدهوزحطيكلمنسعفصقرشتیکڈۆ',
                      'אבגדהוזחטיכלמנסעפצקרשתיכדו')
where texto ~ '[\u0600-\u06FF]';

update chunks
set texto = translate(regexp_replace(texto, '[\u064B-\u0652\u0670]', '', 'g'),
                      'ابجدهوزحطيكلمنسعفصقرشتیکڈۆ',
                      'אבגדהוזחטיכלמנסעפצקרשתיכדו')
where texto ~ '[\u0600-\u06FF]';

-- SEGUNDA VUELTA · lo que quedó. El tatweel (ـ) y el hamza (ء) no son letras
-- y se borran: van al final de la lista sin nada que les corresponda.
update cartas set texto = translate(texto,
  'ةخگآپەغىأڕہےؤإئثچذډێ،٢٨ـء',
  'הכגאפהעיארהיואיתגדדי,28')
where texto ~ '[\u0600-\u06FF]';

update chunks set texto = translate(texto,
  'ةخگآپەغىأڕہےؤإئثچذډێ،٢٨ـء',
  'הכגאפהעיארהיואיתגדדי,28')
where texto ~ '[\u0600-\u06FF]';

-- EL CONTROL. Esperado el 25/12/2026: 0 cartas, 1451 filas respaldadas.
select (select count(*) from cartas where texto ~ '[\u0600-\u06FF]')  as cartas_con_arabe,
       (select count(*) from chunks where texto ~ '[\u0600-\u06FF]')  as chunks_con_arabe,
       (select count(*) from cartas where texto ~ '[\u0400-\u04FF]')  as cartas_con_cirilico,
       (select count(*) from respaldo_texto_arabe_2026_12_25)          as filas_respaldadas;
