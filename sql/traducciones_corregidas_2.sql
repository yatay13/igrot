-- ===========================================================================
--  CORRECCIONES A LAS TRADUCCIONES — SEGUNDA TANDA
--
--  Sigue a sql/traducciones_corregidas.sql, con el mismo método: las 25
--  traducciones leídas contra el hebreo de su carta, un cambio por error
--  concreto, con el motivo escrito encima.
--
--  Novedad de esta tanda: hay errores SISTEMÁTICOS, que aparecen muchas veces
--  en la misma carta (por ejemplo «secesión» por siman, once veces). Para esos
--  el control no exige una sola aparición sino el número exacto que se contó
--  al leer; si no coincide, no se escribe nada.
-- ===========================================================================

begin;

do $ctrl$
declare malos int;
begin
  select count(*) into malos from (values
    ($zz$3) ג - תש''ט-תש''י::00002$zz$, $zz$es$zz$, 1, $zz$en su libro de preguntas y respuestas *Jidushei Jatam Sofer* [ilegible] parte 2, seción 1$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00002$zz$, $zz$es$zz$, 1, $zz$mi suegro y maestro, el Rebe, envió emisarios$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00002$zz$, $zz$es$zz$, 1, $zz$Tav-Zayin$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00018$zz$, $zz$es$zz$, 1, $zz$el folleto *LIT"K* que mandó a imprimir$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00018$zz$, $zz$es$zz$, 1, $zz$vi in Mezritش$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00018$zz$, $zz$es$zz$, 1, $zz$"¿Qué extraño es esto para un alma nueva?"$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$Estimado y distinguido, pilar de los afectos, hombre íntegro$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$mitzvot de Kerat Shemá$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$¡Shalom uBraIá!$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00192$zz$, $zz$es$zz$, 1, $zz$ב"ה, כ"ה ניסן, ה'תש"י$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00192$zz$, $zz$es$zz$, 1, $zz$las anotaciones gramaticales de los eruditos para Shabat$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00192$zz$, $zz$es$zz$, 1, $zz$secesión$zz$, 11),
    ($zz$24) כד - תשכ''ו-תשכ''ז::00181$zz$, $zz$es$zz$, 1, $zz$¡Shalom uBraIá!$zz$, 1),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$5737$zz$, 1),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$el Admón$zz$, 3),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$tu *penei* [petición de bendición]$zz$, 1),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$se abroquen al estudio$zz$, 1),
    ($zz$4) ד - תשי''א::00263$zz$, $zz$es$zz$, 1, $zz$el Admón$zz$, 1),
    ($zz$4) ד - תשי''א::00263$zz$, $zz$es$zz$, 1, $zz$*Penei Neshamá*$zz$, 3),
    ($zz$5) ה - חורף תשי''ב::00229$zz$, $zz$es$zz$, 1, $zz$¡Shalom uBraGá!$zz$, 1),
    ($zz$5) ה - חורף תשי''ב::00229$zz$, $zz$es$zz$, 1, $zz$la conversión (*gimrut*)$zz$, 1),
    ($zz$90) אגרות נוספים::5715/5715-11-17 - Eikev 5780#03$zz$, $zz$es$zz$, 1, $zz$su carta del 9 de Adar$zz$, 1),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$de nuestro Rebe el Mayor$zz$, 1),
    ($zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$*Respetam*$zz$, 4),
    ($zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$esta *Respetá*$zz$, 1),
    ($zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 7, $zz$JatAM Sofer$zz$, 1)
  ) as a(carta, idioma, parte, viejo, veces)
  left join traducciones t
    on t.carta_id = a.carta and t.idioma = a.idioma and t.parte = a.parte
  where t.texto is null
     or (length(t.texto) - length(replace(t.texto, a.viejo, ''))) / length(a.viejo) <> a.veces;
  if malos > 0 then
    raise exception 'NO SE ESCRIBIÓ NADA: % textos no aparecen las veces esperadas', malos;
  end if;
end $ctrl$;

-- ---------------------------------------------------------------------------
-- 3) ג - תש''ט-תש''י::00002  (es, parte 1)
--   * TÍTULO INVENTADO. El hebreo dice בשו"ת חאו"ח ח"ב ס"א: responsa, sección Oraj Jaim. El Jidushei Jatam Sofer no aparece por ningún lado
--   * PARENTESCO AGREGADO. אדנ"ע es el Rashab, que no era el suegro del Rebe sino el padre de su suegro
--   * NÚMERO DE PÁGINA TRANSLITERADO. תז es 407 (ת=400, ז=7), no una palabra
update traducciones set texto = replace(replace(replace(texto,
    $zz$en su libro de preguntas y respuestas *Jidushei Jatam Sofer* [ilegible] parte 2, seción 1$zz$,
    $zz$en sus responsa, Oraj Jaim, parte 2, siman 1$zz$),
    $zz$mi suegro y maestro, el Rebe, envió emisarios$zz$,
    $zz$el Rebe [Rashab] envió emisarios$zz$),
    $zz$Tav-Zayin$zz$,
    $zz$407$zz$)
 where carta_id = $zz$3) ג - תש''ט-תש''י::00002$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 3) ג - תש''ט-תש''י::00018  (es, parte 1)
--   * ABREVIATURA TOMADA POR TÍTULO. ליט"כ es לי"ט כסלו, «para el 19 de Kislev», que es justo la fecha de esta carta
--   * LETRA ÁRABE suelta en medio de una transliteración del ídish
--   * El ídish dice וואס איז דער וואונדער אויף א נשמה חדשה; la versión anterior no se entendía
update traducciones set texto = replace(replace(replace(texto,
    $zz$el folleto *LIT"K* que mandó a imprimir$zz$,
    $zz$el folleto para el 19 de Kislev que mandó a imprimir$zz$),
    $zz$vi in Mezritش$zz$,
    $zz$vi in Mezritch$zz$),
    $zz$"¿Qué extraño es esto para un alma nueva?"$zz$,
    $zz$"¿Qué tiene de asombroso, tratándose de un alma nueva?"$zz$)
 where carta_id = $zz$3) ג - תש''ט-תש''י::00018$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 3) ג - תש''ט-תש''י::00114  (es, parte 1)
--   * INVENTADO. הוו"ח es הרב וחסיד. «Pilar de los afectos» no sale de ninguna parte
--   * Error de tipeo: ק"ש es קריאת שמע
--   * Error de tipeo
--   * CONSISTENCIA. רבינו הזקן es el Alter Rebe (el Admur el Viejo), como se lo llama en las otras cartas de este mismo lote
update traducciones set texto = replace(replace(replace(replace(texto,
    $zz$Estimado y distinguido, pilar de los afectos, hombre íntegro$zz$,
    $zz$Estimado rabino y jasid, hombre íntegro$zz$),
    $zz$mitzvot de Kerat Shemá$zz$,
    $zz$mitzvot de Kriat Shemá$zz$),
    $zz$¡Shalom uBraIá!$zz$,
    $zz$¡Shalom uBrajá!$zz$),
    $zz$de nuestro Rebe el Mayor$zz$,
    $zz$del Alter Rebe$zz$)
 where carta_id = $zz$3) ג - תש''ט-תש''י::00114$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 3) ג - תש''ט-תש''י::00192  (es, parte 1)
--   * ENCABEZADO SIN TRADUCIR: la fecha quedó en hebreo
--   * TÍTULO TRADUCIDO PALABRA POR PALABRA. דקדוקי סופרים es el nombre de una obra conocida sobre las variantes del texto talmúdico, no una descripción
--   * ERROR SISTEMÁTICO, 11 veces en la misma carta. סימן es «siman», la unidad del Shulján Aruj. «Secesión» es separarse de un país [11 veces]
update traducciones set texto = replace(replace(replace(texto,
    $zz$ב"ה, כ"ה ניסן, ה'תש"י$zz$,
    $zz$ב"ה, 25 de Nisán de 5710$zz$),
    $zz$las anotaciones gramaticales de los eruditos para Shabat$zz$,
    $zz$el *Dikdukei Sofrim* sobre Shabat$zz$),
    $zz$secesión$zz$,
    $zz$siman$zz$)
 where carta_id = $zz$3) ג - תש''ט-תש''י::00192$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 24) כד - תשכ''ו-תשכ''ז::00181  (es, parte 1)
--   * Error de tipeo
update traducciones set texto = replace(texto,
    $zz$¡Shalom uBraIá!$zz$,
    $zz$¡Shalom uBrajá!$zz$)
 where carta_id = $zz$24) כד - תשכ''ו-תשכ''ז::00181$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 4) ד - תשי''א::00071  (es, parte 1)
--   * NÚMERO DE PÁGINA CON UN MILLAR DE MÁS. תתלז es 837 (ת+ת+ל+ז). La traducción lo leyó como si fuera un año hebreo con el ה' de los cinco mil adelante
--   * ERROR SISTEMÁTICO. אדמו"ר se lee Admur (אדוננו מורנו ורבנו). «Admón» no existe [3 veces]
--   * ABREVIATURA MAL. פ"נ es פדיון נפש, «redención del alma»: el pedido que se deja en el Ohel
--   * Error de tipeo
update traducciones set texto = replace(replace(replace(replace(texto,
    $zz$5737$zz$,
    $zz$837$zz$),
    $zz$el Admón$zz$,
    $zz$el Admur$zz$),
    $zz$tu *penei* [petición de bendición]$zz$,
    $zz$tu *pidión nefesh* [petición de bendición]$zz$),
    $zz$se abroquen al estudio$zz$,
    $zz$se aboquen al estudio$zz$)
 where carta_id = $zz$4) ד - תשי''א::00071$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 4) ד - תשי''א::00263  (es, parte 1)
--   * La misma lectura mal de אדמו"ר
--   * INVENTADO, 3 veces. פ"נ es פדיון נפש. «Penei Neshamá» («rostro del alma») no es nada [3 veces]
update traducciones set texto = replace(replace(texto,
    $zz$el Admón$zz$,
    $zz$el Admur$zz$),
    $zz$*Penei Neshamá*$zz$,
    $zz$*pidión nefesh*$zz$)
 where carta_id = $zz$4) ד - תשי''א::00263$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 5) ה - חורף תשי''ב::00229  (es, parte 1)
--   * Error de tipeo
--   * גירות se translitera guirut
update traducciones set texto = replace(replace(texto,
    $zz$¡Shalom uBraGá!$zz$,
    $zz$¡Shalom uBrajá!$zz$),
    $zz$la conversión (*gimrut*)$zz$,
    $zz$la conversión (*guirut*)$zz$)
 where carta_id = $zz$5) ה - חורף תשי''ב::00229$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 90) אגרות נוספים::5715/5715-11-17 - Eikev 5780#03  (es, parte 1)
--   * DÍA MAL. מיט' אדר es מי"ט אדר, «del 19 de Adar». Cierra con la fecha de la carta, que es el 24 de Adar: cinco días después
update traducciones set texto = replace(texto,
    $zz$su carta del 9 de Adar$zz$,
    $zz$su carta del 19 de Adar$zz$)
 where carta_id = $zz$90) אגרות נוספים::5715/5715-11-17 - Eikev 5780#03$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 1) א - תרפ''ח-תש''ד.pdf::00005  (es, parte 1)
--   * PALABRA INVENTADA, 4 veces. שו"ת es שאלות ותשובות, las responsa (preguntas y respuestas halájicas). «Respetam» no existe en ningún idioma [4 veces]
--   * La misma invención en singular
update traducciones set texto = replace(replace(texto,
    $zz$*Respetam*$zz$,
    $zz$*responsa* (Shut)$zz$),
    $zz$esta *Respetá*$zz$,
    $zz$este *responsum*$zz$)
 where carta_id = $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$ and idioma = $zz$es$zz$ and parte = 1;

-- ---------------------------------------------------------------------------
-- 1) א - תרפ''ח-תש''ד.pdf::00005  (es, parte 7)
--   * Mayúsculas en medio del nombre del Jatam Sofer
update traducciones set texto = replace(texto,
    $zz$JatAM Sofer$zz$,
    $zz$Jatam Sofer$zz$)
 where carta_id = $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$ and idioma = $zz$es$zz$ and parte = 7;

do $fin$
declare quedan int;
begin
  select count(*) into quedan from (values
    ($zz$3) ג - תש''ט-תש''י::00002$zz$, $zz$es$zz$, 1, $zz$en su libro de preguntas y respuestas *Jidushei Jatam Sofer* [ilegible] parte 2, seción 1$zz$),
    ($zz$3) ג - תש''ט-תש''י::00002$zz$, $zz$es$zz$, 1, $zz$mi suegro y maestro, el Rebe, envió emisarios$zz$),
    ($zz$3) ג - תש''ט-תש''י::00002$zz$, $zz$es$zz$, 1, $zz$Tav-Zayin$zz$),
    ($zz$3) ג - תש''ט-תש''י::00018$zz$, $zz$es$zz$, 1, $zz$el folleto *LIT"K* que mandó a imprimir$zz$),
    ($zz$3) ג - תש''ט-תש''י::00018$zz$, $zz$es$zz$, 1, $zz$vi in Mezritش$zz$),
    ($zz$3) ג - תש''ט-תש''י::00018$zz$, $zz$es$zz$, 1, $zz$"¿Qué extraño es esto para un alma nueva?"$zz$),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$Estimado y distinguido, pilar de los afectos, hombre íntegro$zz$),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$mitzvot de Kerat Shemá$zz$),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$¡Shalom uBraIá!$zz$),
    ($zz$3) ג - תש''ט-תש''י::00192$zz$, $zz$es$zz$, 1, $zz$ב"ה, כ"ה ניסן, ה'תש"י$zz$),
    ($zz$3) ג - תש''ט-תש''י::00192$zz$, $zz$es$zz$, 1, $zz$las anotaciones gramaticales de los eruditos para Shabat$zz$),
    ($zz$3) ג - תש''ט-תש''י::00192$zz$, $zz$es$zz$, 1, $zz$secesión$zz$),
    ($zz$24) כד - תשכ''ו-תשכ''ז::00181$zz$, $zz$es$zz$, 1, $zz$¡Shalom uBraIá!$zz$),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$5737$zz$),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$el Admón$zz$),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$tu *penei* [petición de bendición]$zz$),
    ($zz$4) ד - תשי''א::00071$zz$, $zz$es$zz$, 1, $zz$se abroquen al estudio$zz$),
    ($zz$4) ד - תשי''א::00263$zz$, $zz$es$zz$, 1, $zz$el Admón$zz$),
    ($zz$4) ד - תשי''א::00263$zz$, $zz$es$zz$, 1, $zz$*Penei Neshamá*$zz$),
    ($zz$5) ה - חורף תשי''ב::00229$zz$, $zz$es$zz$, 1, $zz$¡Shalom uBraGá!$zz$),
    ($zz$5) ה - חורף תשי''ב::00229$zz$, $zz$es$zz$, 1, $zz$la conversión (*gimrut*)$zz$),
    ($zz$90) אגרות נוספים::5715/5715-11-17 - Eikev 5780#03$zz$, $zz$es$zz$, 1, $zz$su carta del 9 de Adar$zz$),
    ($zz$3) ג - תש''ט-תש''י::00114$zz$, $zz$es$zz$, 1, $zz$de nuestro Rebe el Mayor$zz$),
    ($zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$*Respetam*$zz$),
    ($zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$esta *Respetá*$zz$),
    ($zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 7, $zz$JatAM Sofer$zz$)
  ) as a(carta, idioma, parte, viejo)
  join traducciones t on t.carta_id=a.carta and t.idioma=a.idioma and t.parte=a.parte
  where position(a.viejo in t.texto) > 0;
  if quedan > 0 then raise exception 'quedaron % textos viejos', quedan; end if;
end $fin$;

select 'arreglos de esta tanda' as que, '26' as dato
union all select 'reemplazos en total', '43'
union all select 'filas tocadas', '11'
union all select 'traducciones desactualizadas (tiene que dar 0)',
  (select count(*)::text from traducciones_desactualizadas());

commit;