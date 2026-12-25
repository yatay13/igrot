-- ===========================================================================
--  CORRECCIONES A LAS TRADUCCIONES YA GUARDADAS
--
--  De dónde salen: se bajaron las 25 traducciones (34 filas) con el texto
--  hebreo de su carta al lado y se leyeron una por una. Esto NO es lo que
--  dijo un modelo: cada cambio es un error concreto, con su motivo escrito
--  al lado, y la mayoría tiene además una confirmación independiente (los
--  metadatos de fecha de la propia base, el nombre del tomo, o el cuerpo de
--  la carta diciendo lo mismo con otras palabras).
--
--  La familia de errores es siempre la misma, y es la que motivó el cambio
--  del prompt: donde el OCR está roto, el modelo RELLENA con algo que suena
--  plausible en vez de avisar. Fechas enteras inventadas, abreviaturas
--  desplegadas a la fuerza ("taro de Jasidut", "Respetam", "grillo",
--  "tisión", "MALAJ", "JIT\"SHUL"), millares perdidos en los números de
--  carta y apellidos convertidos en ciudades.
--
--  SEGURIDAD: cada reemplazo se aplica sólo si el texto viejo aparece
--  EXACTAMENTE UNA VEZ en esa fila. Si alguno no da 1, no se escribe nada:
--  el archivo entero es una transacción.
-- ===========================================================================

begin;

create temp table arreglos(n int, carta text, idioma text, parte int, viejo text, nuevo text, porque text);
insert into arreglos values
(1, $zz$10) יו''ד - חורף תשט''ו::00039$zz$, $zz$es$zz$, 1, $zz$Con el nombre de Dios, 18 de Iyar, 5718 [Brooklyn]$zz$, $zz$B"H, 6 de Marjeshván de 5715
Brooklyn, 3.$zz$, $zz$FECHA INVENTADA. El hebreo dice ב"ה, וי מ"ח, היתשטייו: וי es ו' (día 6, el OCR escribe el apóstrofo como iud), מ"ח es מר-חשון y היתשטייו es ה'תשט"ו (5715). Tres confirmaciones de que es 6 de Marjeshván de 5715: la lectura del encabezado, los metadatos de la base (6/חשון/5715) y el nombre del propio tomo, «invierno de תשט"ו». La traducción decía 18 de Iyar de 5718: ni el día, ni el mes, ni el año$zz$),
(2, $zz$10) יו''ד - חורף תשט''ו::00039$zz$, $zz$es$zz$, 1, $zz$en el tisión de mi suegro$zz$, $zz$en el Tziún (el Ohel) de mi suegro$zz$, $zz$PALABRA INVENTADA. El hebreo dice ציון (tziún), el lugar de sepultura del Rebe anterior. «tisión» no existe. En la carta #2 el mismo término sí está bien traducido$zz$),
(3, $zz$13) יג - קיץ תשט''ז::00302$zz$, $zz$es$zz$, 1, $zz$Al distinguido, taro de Hasidut, temeroso de Dios, etc.,$zz$, $zz$Al distinguido rabino y jasid, hombre temeroso de Dios, honorable y elevado, etc.,$zz$, $zz$PALABRA INVENTADA. הוו"ח איי"א נוי"נ es הרב וחסיד, איש ירא אלקים, נכבד ונעלה. «taro de Hasidut» salió de desplegar הוו"ח a la fuerza$zz$),
(4, $zz$13) יג - קיץ תשט''ז::00302$zz$, $zz$es$zz$, 1, $zz$459
$zz$, $zz$4569
$zz$, $zz$NÚMERO DE CARTA MAL. ד'תקסט es 4000 + 569 = 4569, no 459: se perdió el millar que marca el apóstrofo$zz$),
(5, $zz$13) יג - קיץ תשט''ז::00302$zz$, $zz$es$zz$, 1, $zz$rabino Gedalia: Rejovot, Tel Aviv$zz$, $zz$rabino Gedalia: Rajman, Tel Aviv$zz$, $zz$APELLIDO CONVERTIDO EN CIUDAD. רחמן es el apellido del destinatario (Rajman); la traducción lo leyó como Rejovot$zz$),
(6, $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$ב"ה, 21 de Adar I, 5692$zz$, $zz$ב"ה, 21 de Adar de 5692$zz$, $zz$MES AGREGADO. El hebreo dice כ"א אדיר (אדר) a secas. 5692 es bisiesto y tiene dos Adares, pero la carta no dice cuál: elegir uno es inventar. Los metadatos de la base también guardan אדר sin número$zz$),
(7, $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$el compasivo *Yagdil Torah*$zz$, $zz$la revista *Yagdil Torá*$zz$, $zz$PALABRA MAL LEÍDA. קובץ es «compilación, revista», no «compasivo»$zz$),
(8, $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$es del año 5516 [5716]$zz$, $zz$es del año 5616$zz$, $zz$AÑO MAL. מתרט"ז es ה'תרט"ז = 5616 (תר=600, ט=9, ז=7). La traducción puso 5516 y encima sugirió 5716$zz$),
(9, $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$según Rav (Nidá 66b)$zz$, $zz$según Rav (Nazir 58b)$zz$, $zz$TRATADO MAL. El hebreo dice (טיר נח:), OCR de (נזיר נח:) = Nazir 58b. Más abajo el propio texto escribe נזיר נח: sin romper$zz$),
(10, $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$*Or HaTorah*, volumen de la festividad [?] parte 2, pág. 767 [67?]$zz$, $zz$*Or HaTorá*, Naj, parte 2, pág. 767$zz$, $zz$ABREVIATURA MAL. נ"ך es Naj (Profetas y Escritos), no «festividad». Y תשסז es 767, sin el [67?]$zz$),
(11, $zz$1) א - תרפ''ח-תש''ד.pdf::00005$zz$, $zz$es$zz$, 1, $zz$*Jore Deá*, seif 93$zz$, $zz$*Yoré Deá*, siman 93$zz$, $zz$DOS ERRORES. יו"ד es Yoré Deá, y סצ"ג es סימן צ"ג (siman 93), no seif$zz$),
(12, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$supra, vol. 18, p. 263$zz$, $zz$supra, vol. 10, lettre 3023$zz$, $zz$REFERENCIA MAL. ח"י es חלק יו"ד (tomo 10), no 18 (el modelo leyó ח"י como «jai»), y ג'כג es la carta 3023, no la página 263$zz$),
(13, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$lettres 384, 438, 438$zz$, $zz$lettres 3384, 3438$zz$, $zz$MILLARES PERDIDOS. ג'שפד es 3384 y ג'תלח es 3438; el apóstrofo marca el millar. El 438 repetido es una repetición del propio original$zz$),
(14, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$Infra, 4809, 85$zz$, $zz$Infra, 4909, 5085$zz$, $zz$MILLARES MAL. ד'תתקט es 4909 (la traducción puso 4809) y ה'פה es 5085 (puso 85)$zz$),
(15, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$c'ens est une question évidente$zz$, $zz$cela demande examen (tsarij iyun)$zz$, $zz$SENTIDO INVERTIDO. צ"ע es צריך עיון, «hace falta estudiarlo», o sea justo lo contrario de «evidente». Y «c'ens» es un error de tipeo$zz$),
(16, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$notre maître et רבי l'Admour$zz$, $zz$notre maître et beau-père l'Admour$zz$, $zz$HEBREO SIN TRADUCIR. מו"ח es מורי וחמי, «mi maestro y suegro»$zz$),
(17, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$fin du סימן 531$zz$, $zz$fin du siman 531$zz$, $zz$HEBREO SIN TRADUCIR en medio de una frase en francés$zz$),
(18, $zz$14) יד - חורף תשי''ז::00041$zz$, $zz$fr$zz$, 1, $zz$Yoreh Deah*, סימן 245$zz$, $zz$Yoré Déa*, siman 245$zz$, $zz$HEBREO SIN TRADUCIR en medio de una frase en francés$zz$),
(19, $zz$32) לב - תשל''ז.pdf::00019$zz$, $zz$es$zz$, 2, $zz$si acaso el MALAJ apoya$zz$, $zz$si el Merkos (Merkos L'Inyonei Jinuj) apoya$zz$, $zz$SIGLA INVENTADA. המל"ח es מרכז לעניני חינוך, la central educativa de Jabad. «MALAJ» no existe$zz$),
(20, $zz$32) לב - תשל''ז.pdf::00019$zz$, $zz$es$zz$, 2, $zz$el apoyo del MALAJ$zz$, $zz$el apoyo del Merkos$zz$, $zz$La misma sigla, en la nota del pie$zz$),
(21, $zz$32) לב - תשל''ז.pdf::00019$zz$, $zz$es$zz$, 1, $zz$Yomá 12a y Tosefta$zz$, $zz$Yomá 12a, y allí se indica$zz$, $zz$ABREVIATURA MAL. וש"נ es ושם נסמן, «y allí se indica», no Tosefta$zz$),
(22, $zz$21) כא - מילואים א-כ.pdf::00020$zz$, $zz$es$zz$, 1, $zz$ב"ה, 16 de Iar, [5]694$zz$, $zz$ב"ה, miércoles 16 de Iyar de 5690$zz$, $zz$AÑO MAL. התרייץ es ה'תר"צ = 5690 (תר=600, צ=90); los dos iuds son el OCR de la gershayim. La traducción puso 5694. Dos confirmaciones: los metadatos de la base dicen 5690, y la nota al pie dice que el maamar adjunto se dijo «בפ' יתרו תר"צ» (parashá Itró de 5690). El די del encabezado es ד' = día cuarto de la semana, y ט"ז = 16 del mes$zz$),
(23, $zz$21) כא - מילואים א-כ.pdf::00020$zz$, $zz$es$zz$, 1, $zz$"Anojí vegoi" [Yo y una nación]$zz$, $zz$"Anojí vegó'" («Yo soy el Eterno tu Dios», etcétera)$zz$, $zz$ABREVIATURA MAL LEÍDA. אנכי וגוי es אנכי וגו', donde וגו' es «etcétera» (se cita el principio de un versículo). El OCR escribió el apóstrofo como iud y el modelo leyó גוי, «nación»$zz$),
(24, $zz$21) כא - מילואים א-כ.pdf::00020$zz$, $zz$es$zz$, 1, $zz$don Jadkov$zz$, $zz$don Hodakov$zz$, $zz$APELLIDO INCONSISTENTE dentro de la misma traducción: arriba decía Jadkov y en la nota al pie, bien, Hodakov (חדקוב, el secretario del Rebe)$zz$),
(25, $zz$21) כא - מילואים א-כ.pdf::00020$zz$, $zz$es$zz$, 1, $zz$que fue dicho [en el aniversario de la entrega de la Torá] en el año 5690 en Chicago$zz$, $zz$que se dijo en la parashá Itró de 5690, en Chicago$zz$, $zz$GLOSA DE MÁS. פ' es «parashá», no una referencia a la entrega de la Torá$zz$),
(26, $zz$22) כב - תשכ''ב-תשכ''ג.pdf::00013$zz$, $zz$es$zz$, 1, $zz$Con la ayuda de Hashem, 18 de Adar II, 5722$zz$, $zz$ב"ה, primer día de Rosh Jódesh de Marjeshván de 5722$zz$, $zz$FECHA INVENTADA. אדר"ח es א' דראש חודש («primer día de Rosh Jódesh») y מ"ח es מר-חשון: el modelo vio אדר adentro de אדר"ח y lo tomó por el mes Adar. Lo confirma la carta misma, que acusa recibo de una carta «de la víspera de Rosh Jódesh de Marjeshván» y habla de los Días de Juicio recién pasados, que caen justo antes de Marjeshván. OJO: los metadatos de la base también tienen esta fecha mal (dicen Adar I)$zz$),
(27, $zz$22) כב - תשכ''ב-תשכ''ג.pdf::00013$zz$, $zz$es$zz$, 1, $zz$su carta del 18 de Adar II$zz$, $zz$su carta de la víspera de Rosh Jódesh de Marjeshván$zz$, $zz$La misma fecha, adentro del cuerpo: ער"ח מ"ח es ערב ראש חודש מר-חשון$zz$),
(28, $zz$22) כב - תשכ''ב-תשכ''ג.pdf::00013$zz$, $zz$es$zz$, 1, $zz$Sr. Aryeh Yehuda Shei HaCohen$zz$, $zz$Sr. Arie Yehuda HaCohen, que viva$zz$, $zz$HONORÍFICO CONVERTIDO EN NOMBRE. שיי es שי' (שיחי', «que viva»), no un nombre propio$zz$),
(29, $zz$22) כב - תשכ''ב-תשכ''ג.pdf::00013$zz$, $zz$es$zz$, 1, $zz$Secretaría privada (Iguerot Kodesh)$zz$, $zz$14 — Iguerot Kodesh$zz$, $zz$INVENTADO. יד אגרות-קודש es el encabezado de página: יד es 14. No hay ninguna «secretaría privada» en el original$zz$),
(30, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$habrá recibido en su momento el folleto para Lag BaOmer, y asimismo le entregó el señor Feigelsohn, a su llegada, la caja de shmurá que contenía los matzot de la keará$zz$, $zz$habrá recibido en su momento el folleto para Pésaj, y asimismo le entregó el señor Feigel[son], a su llegada, la matzá shmurá que tenía de cada una de las tres matzot de la keará$zz$, $zz$DOS ERRORES. לחה"פ es לחג הפסח (Pésaj); Lag BaOmer es el folleto del punto 7, que en el original dice ל"ג בעומר con todas las letras. Y la «caja» no existe: מכאו"א מג' המצות es «de cada una de las tres matzot»$zz$),
(31, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$el libro *Seer Jaiim*$zz$, $zz$el libro *Torat Jaim*$zz$, $zz$TÍTULO MAL. תו חיים es el OCR de תורת חיים$zz$),
(32, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$el maestro Rabi Ben, hijo del Admur el Mittelever, mandó a esconder los tefilín de *Shimusha Rabá* del Admur el Viejo$zz$, $zz$el hijo del Admur haEmtzaí le dio al Tzemaj Tzedek los tefilín de *Shimushá Rabá* del Admur el Viejo$zz$, $zz$VERBO Y DESTINATARIO MAL. נתן es «dio», no «mandó a esconder», y להצ"צ («al Tzemaj Tzedek») se había perdido. «Rabi Ben» sale de leer בן («hijo de») como nombre propio$zz$),
(33, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$que se trata de la serpiente primordial y también de una serpiente en *Pshat* y *Remez*$zz$, $zz$que se trata de la serpiente primordial y también de una serpiente literal$zz$, $zz$ABREVIATURA MAL. בפו"מ es בפועל ממש («de hecho, literalmente»), no פשט ורמז. Dos renglones más abajo la propia traducción lo entiende bien$zz$),
(34, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$"serpiente en *Pshat*" significa$zz$, $zz$"serpiente de hecho" significa$zz$, $zz$La misma abreviatura, dos renglones más abajo$zz$),
(35, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$*Yalkut Shimoni* (Ieshayahu 18)$zz$, $zz$*Yalkut Shimoni* (Melajim Alef 18)$zz$, $zz$LIBRO MAL. מ"א es מלכים א' (I Reyes), no Ieshayahu. Encaja con el tema: Jiel de Bet El aparece en I Reyes$zz$),
(36, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$solía decir en ciertos momentos que hay [algo] en vísperas de Shabat$zz$, $zz$solía decir Shir HaShirim en ciertas ocasiones, en la víspera de Shabat$zz$, $zz$ABREVIATURA NO RECONOCIDA. שה"ש es שיר השירים (el Cantar de los Cantares) y עש"ק es ערב שבת קודש$zz$),
(37, $zz$21) כא - מילואים א-כ.pdf::00078$zz$, $zz$es$zz$, 1, $zz$el libro de *Agadot* del Rabino I. Diskin$zz$, $zz$el libro *Igrot Kodesh* de R. I. Diskin$zz$, $zz$TÍTULO MAL. אגה"ק es אגרות הקודש, no agadot$zz$),
(38, $zz$24) כד - תשכ''ו-תשכ''ז::00181$zz$, $zz$es$zz$, 1, $zz$[ilegible] y se completó según la copia 295 impresa en *Likutei Sichot*, vol. 36, pág. [ilegible], sobre quienes$zz$, $zz$[ilegible] — publicada en *Likutei Sijot*, vol. 36, pág. 295, y completada según una copia —, sobre quienes$zz$, $zz$RENGLONES DADOS VUELTA. El OCR dejó la nota al pie desordenada y la traducción siguió ese orden: el 295 es la página de Likutei Sijot, no el número de una copia$zz$),
(39, $zz$24) כד - תשכ''ו-תשכ''ז::00181$zz$, $zz$es$zz$, 1, $zz$Es sabido de parte de mi suegro, el Rebe (Rashab), de bendita memoria$zz$, $zz$Es sabido del Rebe (Rashab), de bendita memoria$zz$, $zz$PARENTESCO AGREGADO. El original dice כ"ק אדמו"ר (מוהרש"ב) נ"ע, sin «mi suegro»: el suegro del Rebe era el Rayatz, y el Rashab era el padre de su suegro$zz$),
(40, $zz$26) כו - תשכ''ט-תש''ל::00359$zz$, $zz$es$zz$, 1, $zz$ב"ה, כ"ב אלול, תש"ל
ברוקלין, נ.י.

¡שלום וברכה!$zz$, $zz$ב"ה, 22 de Elul de 5730
Brooklyn, N.Y.

¡Shalom y bendición!$zz$, $zz$ENCABEZADO SIN TRADUCIR. Quedó entero en hebreo, cuando el pedido era devolver el texto en castellano$zz$),
(41, $zz$26) כו - תשכ''ט-תש''ל::00359$zz$, $zz$es$zz$, 1, $zz$la bendición de *Jatimá Tová*$zz$, $zz$la bendición de *Ktivá vaJatimá Tová*$zz$, $zz$ABREVIATURA INCOMPLETA. כוח"ט es כתיבה וחתימה טובה, las dos palabras$zz$),
(42, $zz$23) כג - תשכ''ד-תשכ''ה::00051$zz$, $zz$es$zz$, 2, $zz$JIT"SHUL$zz$, $zz$8736$zz$, $zz$INVENTADO. ח'תשלו es un número de carta: ח=8000 más תשלו=736. El modelo lo transliteró como si fuera una palabra$zz$),
(43, $zz$23) כג - תשכ''ד-תשכ''ה::00051$zz$, $zz$es$zz$, 1, $zz$Como *akedet ha-bait* [el pilar del hogar]$zz$, $zz$Como *akéret habait* [el pilar del hogar]$zz$, $zz$TRANSLITERACIÓN MAL. עקרת־הבית es akéret habait; el OCR la dejó como עעןרת והaquello se transliteró de oído$zz$),
(44, $zz$23) כג - תשכ''ד-תשכ''ה::00051$zz$, $zz$es$zz$, 1, $zz$puro e immaculado$zz$, $zz$puro e inmaculado$zz$, $zz$Error de tipeo$zz$),
(45, $zz$23) כג - תשכ''ד-תשכ''ה::00051$zz$, $zz$es$zz$, 2, $zz$programa de Nshei Ubnot Lubavitch$zz$, $zz$programa de Nshei uBnot Jabad$zz$, $zz$El original dice נשי ובנות חב"ד (Jabad), igual que el encabezado de la carta$zz$),
(46, $zz$23) כג - תשכ''ד-תשכ''ה::00229$zz$, $zz$es$zz$, 1, $zz$M. Shmarotzahn$zz$, $zz$M. Schneerson$zz$, $zz$FIRMA INVENTADA. מ. שמאורסאהן es el OCR de מ. שניאורסאהן, la firma del Rebe, que en las otras cartas sí quedó bien$zz$),
(47, $zz$23) כג - תשכ''ד-תשכ''ה::00229$zz$, $zz$es$zz$, 1, $zz$cuidar este "grillo" o semilla divina$zz$, $zz$cuidar esta "semilla" divina$zz$, $zz$PALABRA INVENTADA. גרעין es «grano, semilla»; es la misma palabra que la traducción usó bien dos párrafos antes («cuando se planta una semilla»). Un grillo no tiene nada que ver$zz$),
(48, $zz$23) כג - תשכ''ד-תשכ''ה::00229$zz$, $zz$es$zz$, 1, $zz$la carta de su maestra y directora$zz$, $zz$la carta de su maestro y de su maestra de jardín$zz$, $zz$המורה והגננת son dos personas: el maestro y la maestra de jardín$zz$),
(49, $zz$26) כו - תשכ''ט-תש''ל::00027$zz$, $zz$es$zz$, 1, $zz$B"H, ראש חודש כסלו, ה'תשכ"ט$zz$, $zz$ב"ה, Rosh Jódesh de Kislev de 5729$zz$, $zz$ENCABEZADO A MEDIO TRADUCIR: la fecha quedó en hebreo$zz$),
(50, $zz$26) כו - תשכ''ט-תש''ל::00027$zz$, $zz$es$zz$, 1, $zz$Sr. Shneur Zalman, que viva, de Masjari$zz$, $zz$Sr. Shneur Zalman Masjari, que viva$zz$, $zz$APELLIDO CONVERTIDO EN LUGAR. מסחרי es el apellido del destinatario$zz$),
(51, $zz$26) כו - תשכ''ט-תש''ל::00027$zz$, $zz$es$zz$, 1, $zz$el Sr. Shazar, que viva largo rato$zz$, $zz$el Sr. Shazar, que viva muchos años buenos$zz$, $zz$HONORÍFICO MAL. שליט"א es una bendición de vida larga, no «largo rato»$zz$),
(52, $zz$26) כו - תשכ''ט-תש''ל::00027$zz$, $zz$es$zz$, 1, $zz$con addendas festivas$zz$, $zz$con agregados festivos$zz$, $zz$תוספות es «agregados»; «addendas» no es castellano$zz$);

-- Si alguno no aparece exactamente una vez, la transacción se cae entera.
do $$
declare malos int;
begin
  select count(*) into malos
  from arreglos a
  left join traducciones t
    on t.carta_id = a.carta and t.idioma = a.idioma and t.parte = a.parte
  where t.texto is null
     or (length(t.texto) - length(replace(t.texto, a.viejo, ''))) / length(a.viejo) <> 1;
  if malos > 0 then
    raise exception 'NO SE ESCRIBIÓ NADA: % arreglos no aparecen exactamente una vez', malos;
  end if;
end $$;

-- Se aplican en orden de n, uno sobre el resultado del anterior.
do $$
declare a record;
begin
  for a in select * from arreglos order by n loop
    update traducciones
       set texto = replace(texto, a.viejo, a.nuevo)
     where carta_id = a.carta and idioma = a.idioma and parte = a.parte;
  end loop;
end $$;

select 'arreglos aplicados' as que, count(*)::text as dato from arreglos
union all select 'quedan textos viejos (tiene que dar 0)',
  (select count(*)::text from arreglos a join traducciones t
     on t.carta_id=a.carta and t.idioma=a.idioma and t.parte=a.parte
   where position(a.viejo in t.texto) > 0)
union all select 'traducciones desactualizadas (tiene que dar 0)',
  (select count(*)::text from traducciones_desactualizadas());

commit;