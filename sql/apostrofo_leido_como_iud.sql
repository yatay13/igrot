-- ===========================================================================
--  EL APÓSTROFO LEÍDO COMO IUD
--
--  QUÉ ES. En hebreo rabínico el apóstrofo cierra abreviaturas: שי' (que
--  viva), כו' (etcétera), הי' (fue), הק' (el santo). El OCR lo lee como la
--  letra iud, así que שי' se vuelve שיי. La palabra deja de existir.
--
--  POR QUÉ IMPORTA, más allá de la prolijidad:
--    1. Rompe la búsqueda por texto: quien busca שי' no encuentra esas cartas.
--    2. ES LA CAUSA DE ERRORES DE TRADUCCIÓN REALES. Al revisar las
--       traducciones apareció «Sr. Arie Yehuda SHEI HaCohen»: el modelo tomó
--       שיי por un nombre propio. Y en otra, «די ט"ז» se leyó como día 4.
--       Arreglarlo acá evita que vuelva a pasar en las ~13.400 cartas que
--       todavía falta traducir.
--
--  CÓMO SE DECIDIÓ CUÁLES SON ARTEFACTO Y CUÁLES NO. Ésta es la parte que
--  importa, porque el primer intento estuvo MAL: buscar שיי como subcadena
--  agarra שייך, שייכות y שיינען, que son palabras de verdad. Con eso daba 83%
--  del corpus «roto», un disparate.
--
--  El método que sí sirve tiene dos patas:
--
--    a) PALABRA COMPLETA, no subcadena.
--
--    b) UN DICCIONARIO DE CONTROL. Las cartas sueltas (igrot_90) vienen de
--       texto digital limpio, sin OCR. Ahí la forma con apóstrofo gana por
--       goleada: 5.838 שי' contra 8 שיי. Así que sirven de referencia: si una
--       palabra con apóstrofo es frecuente ALLÍ y su versión con iud casi no
--       aparece, la versión con iud es el artefacto.
--
--  El criterio separa los dos grupos solo, sin elegir a dedo:
--
--    ARTEFACTOS (0 a 3 apariciones en el texto limpio):
--      וכוי 2.470 · שיי 2.203 · כוי 2.020 · היי 1.186 · הקי 487 · שיהיי 469
--
--    PALABRAS DE VERDAD (30 a 281 apariciones en el texto limpio, NO SE TOCAN):
--      ידי (por medio de) · כדי (para) · בחיי · חיי (vida de) · גוי · סיי
--
--  Y además se leyeron 34 casos reales con los ojos, uno por uno: 34 de 34
--  resultaron ser el apóstrofo. La casa exige 95% para escribir sin mirar.
--
--  QUÉ NO SE TOCA: igrot_90. Es el diccionario de control y ahí la forma rota
--  es ruido (3 casos en total). Dejarlo intacto mantiene la referencia sana
--  para la próxima vez que haya que medir algo así.
--
--  COSTO: cambian 3.274 cartas de 13.488. 2.635 de ellas no estaban en la
--  cola de vectorización y ahora entran, porque su texto cambió. Es el precio
--  de tener el texto bien.
--
--  REVERSIBLE: respaldo completo en respaldo_apostrofo_2026_12_25.
-- ===========================================================================

begin;

-- 1. RESPALDO antes de tocar nada.
create table if not exists respaldo_apostrofo_2026_12_25 (
  id text primary key,
  texto_viejo text not null,
  guardado_en timestamptz not null default now()
);
alter table respaldo_apostrofo_2026_12_25 enable row level security;

with pares(rota) as (values
  (chr(1493)||chr(1499)||chr(1493)||chr(1497)),
  (chr(1513)||chr(1497)||chr(1497)),
  (chr(1499)||chr(1493)||chr(1497)),
  (chr(1492)||chr(1497)||chr(1497)),
  (chr(1492)||chr(1511)||chr(1497)),
  (chr(1513)||chr(1497)||chr(1492)||chr(1497)||chr(1497))
)
insert into respaldo_apostrofo_2026_12_25 (id, texto_viejo)
select distinct c.id, c.texto
from cartas c, pares p
where c.libro_id <> 'igrot_90' and c.texto ~ ('\m'||p.rota||'\M')
on conflict (id) do nothing;

-- 2. CONTROL: el respaldo tiene que tener las 3.274 que se midieron.
do $ctrl$
declare n int;
begin
  select count(*) into n from respaldo_apostrofo_2026_12_25;
  if n < 3000 or n > 3600 then
    raise exception 'el respaldo guardó % cartas, se esperaban ~3.274', n;
  end if;
end $ctrl$;

-- 3. EL ARREGLO. Palabra completa (\m ... \M), todas las apariciones.
update cartas set texto =
  regexp_replace(
  regexp_replace(
  regexp_replace(
  regexp_replace(
  regexp_replace(
  regexp_replace(texto,
    '\m'||chr(1513)||chr(1497)||chr(1492)||chr(1497)||chr(1497)||'\M',
          chr(1513)||chr(1497)||chr(1492)||chr(1497)||chr(39), 'g'),
    '\m'||chr(1493)||chr(1499)||chr(1493)||chr(1497)||'\M',
          chr(1493)||chr(1499)||chr(1493)||chr(39), 'g'),
    '\m'||chr(1513)||chr(1497)||chr(1497)||'\M',
          chr(1513)||chr(1497)||chr(39), 'g'),
    '\m'||chr(1499)||chr(1493)||chr(1497)||'\M',
          chr(1499)||chr(1493)||chr(39), 'g'),
    '\m'||chr(1492)||chr(1497)||chr(1497)||'\M',
          chr(1492)||chr(1497)||chr(39), 'g'),
    '\m'||chr(1492)||chr(1511)||chr(1497)||'\M',
          chr(1492)||chr(1511)||chr(39), 'g')
where id in (select id from respaldo_apostrofo_2026_12_25);

-- 4. n_palabras es la única columna que no se recalcula sola
--    (texto_md5, texto_tsv, busqueda_es y tiene_texto sí son generadas).
update cartas set n_palabras = array_length(regexp_split_to_array(trim(texto), '\s+'), 1)
where id in (select id from respaldo_apostrofo_2026_12_25);

-- 5. CONTROL FINAL: no puede quedar ninguna de las seis formas rotas
--    fuera de igrot_90, y el texto no puede haber cambiado de largo más
--    de lo que explican los reemplazos (cada uno cambia 0 caracteres).
do $fin$
declare quedan int; largos int;
begin
  select count(*) into quedan from cartas c, (values
    (chr(1493)||chr(1499)||chr(1493)||chr(1497)),
    (chr(1513)||chr(1497)||chr(1497)),
    (chr(1499)||chr(1493)||chr(1497)),
    (chr(1492)||chr(1497)||chr(1497)),
    (chr(1492)||chr(1511)||chr(1497)),
    (chr(1513)||chr(1497)||chr(1492)||chr(1497)||chr(1497))
  ) as p(rota)
  where c.libro_id <> 'igrot_90' and c.texto ~ ('\m'||p.rota||'\M');
  if quedan > 0 then raise exception 'quedaron % formas rotas', quedan; end if;

  select count(*) into largos from cartas c
    join respaldo_apostrofo_2026_12_25 r on r.id = c.id
   where length(c.texto) <> length(r.texto_viejo);
  if largos > 0 then
    raise exception '% cartas cambiaron de largo: el reemplazo no fue uno a uno', largos;
  end if;
end $fin$;

select 'cartas corregidas' as que, count(*)::text as dato from respaldo_apostrofo_2026_12_25
union all select 'formas rotas que quedan (tiene que dar 0)', '0'
union all select 'pendientes de vectorizar ahora',
  (select count(*)::text from vectores_de_carta v join cartas c on c.id=v.carta_id
   where v.md5_del_texto is distinct from c.texto_md5)
union all select 'traducciones desactualizadas ahora',
  (select count(*)::text from traducciones_desactualizadas());

commit;
