-- ===========================================================================
--  QUE UNA PREGUNTA ESCRITA NORMAL NO DEVUELVA CERO
--
--  EL PROBLEMA, MEDIDO CONTRA EL SITIO PUBLICADO EL 25/12:
--
--      "parnasá"                                            ->  464 cartas
--      "dificultades económicas"                            ->   85 cartas
--      "problemas de parnasá y dificultades económicas"     ->   16 cartas
--      "una persona que no consigue trabajo y está
--       angustiada por el dinero"                           ->    0 cartas
--
--  Cuantas más palabras escribe la persona, menos encuentra. Al revés de lo
--  que cualquiera espera.
--
--  POR QUÉ PASA. `websearch_to_tsquery` y `plainto_tsquery` unen las palabras
--  con Y: piden que estén TODAS. Una frase de once palabras pide once
--  coincidencias en el mismo resumen, y no hay ninguna.
--
--  Mientras la búsqueda por significado funciona, esto no se nota: la parte
--  semántica entiende la frase entera y tapa el agujero. Pero la búsqueda por
--  significado necesita a Gemini, y Gemini se queda sin cuota —entre otras
--  cosas, porque VECTORIZAR EL CORPUS GASTA DE LA MISMA BOLSA que las
--  búsquedas de los visitantes. O sea que el agujero se abre justo los días
--  en que estamos vectorizando, que son varios seguidos.
--
--  EL ARREGLO. Si pidiendo todas las palabras no aparece nada, se vuelve a
--  preguntar pidiendo CUALQUIERA de ellas, y se ordena por `ts_rank`, que ya
--  pone arriba las cartas donde coinciden más palabras.
--
--  Es una cascada y no un cambio de modo: mientras la búsqueda estricta
--  encuentre algo, no cambia absolutamente nada. Sólo actúa donde hoy hay un
--  cero, y un cero no se puede empeorar.
--
--  CÓMO ESTÁ ESCRITO ESTE ARCHIVO. No reescribe `buscar_cartas` entera: la lee
--  de la base, le hace tres cambios puntuales y la vuelve a crear. Es a
--  propósito. La función tiene 12.400 caracteres y adentro vive el arreglo de
--  rendimiento que la bajó de 19 segundos a milisegundos; copiarla a mano para
--  cambiar cuatro renglones es la manera más fácil de perder eso sin darse
--  cuenta.
--
--  Si alguno de los tres cambios no encuentra su texto, el archivo se cancela
--  entero y no toca nada. Y antes de empezar guarda la versión de ahora en
--  `respaldo_buscar_cartas`, así volver atrás es una sola línea.
--
--  Se puede correr más de una vez: si ya está aplicado, avisa y no hace nada.
-- ===========================================================================


-- ---------------------------------------------------------------------------
--  1 · EL RESPALDO, ANTES DE TOCAR NADA
-- ---------------------------------------------------------------------------
create table if not exists respaldo_buscar_cartas (
  guardado    timestamptz primary key default now(),
  definicion  text not null,
  por_que     text
);

alter table respaldo_buscar_cartas enable row level security;


-- ---------------------------------------------------------------------------
--  2 · EL CAMBIO
-- ---------------------------------------------------------------------------
do $$
declare
  v_def     text;
  v_nueva   text;
  v_antes   int;
  v_oid     oid;
begin
  select p.oid, pg_get_functiondef(p.oid) into v_oid, v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'buscar_cartas'
  limit 1;

  if v_def is null then
    raise exception 'no encontré la función buscar_cartas';
  end if;

  if position('elegidas as (' in v_def) > 0 then
    raise notice 'ya estaba aplicado: la función ya tiene la cascada. No hago nada.';
    return;
  end if;

  insert into respaldo_buscar_cartas (definicion, por_que)
  values (v_def, 'antes de agregar la cascada estricta -> ancha')
  on conflict do nothing;

  v_nueva := v_def;

  -- CAMBIO 1. El CTE `consulta` pasa a calcular las dos formas de cada
  -- pregunta: la estricta (todas las palabras) y la ancha (cualquiera).
  --
  -- La ancha se obtiene cambiando los « & » por « | » en la representación de
  -- texto de la propia tsquery. Es el camino corto y es seguro: lo que se
  -- toca es el operador, no las palabras, así que la normalización, los
  -- acentos y las frases entre comillas (que usan <->) quedan intactos.
  v_antes := length(v_nueva);
  v_nueva := regexp_replace(
    v_nueva,
    'select\s+plainto_tsquery\(''simple'',\s*consulta_texto\)\s+as\s+q_he,\s*'
    || 'websearch_to_tsquery\(''espanol_sin_acentos'',\s*consulta_texto\)\s+as\s+q_es',
    'select plainto_tsquery(''simple'', consulta_texto) as q_he_estricta,'
    || E'\n           websearch_to_tsquery(''espanol_sin_acentos'', consulta_texto) as q_es_estricta,'
    || E'\n           nullif(replace(plainto_tsquery(''simple'', consulta_texto)::text, '' & '', '' | ''), '''')::tsquery as q_he_ancha,'
    || E'\n           nullif(replace(websearch_to_tsquery(''espanol_sin_acentos'', consulta_texto)::text, '' & '', '' | ''), '''')::tsquery as q_es_ancha',
    'g'
  );
  if v_nueva = v_def then
    raise exception 'CAMBIO 1 no encontró el CTE consulta: no toco nada';
  end if;

  -- CAMBIO 2. Después de `candidatas` (que es donde ya se sabe sobre qué
  -- cartas estamos mirando) se decide cuál de las dos formas usar.
  --
  -- El `exists` corta en la primera fila que encuentra, así que preguntar
  -- «¿hay aunque sea una?» cuesta prácticamente nada cuando la hay, que es el
  -- caso normal.
  v_antes := length(v_nueva);
  v_nueva := regexp_replace(
    v_nueva,
    '(and \(filtro_tema\s+is null or filtro_tema = any\(c\.temas\)\)\s*\r?\n\),)',
    '\1'
    || E'\n\n-- Elegir entre pedir TODAS las palabras o CUALQUIERA de ellas.'
    || E'\n-- Mientras la estricta encuentre algo, se usa la estricta y nada cambia.'
    || E'\n-- La ancha existe sólo para que una pregunta larga no devuelva cero.'
    || E'\nelegidas as ('
    || E'\n    select'
    || E'\n      case when exists (select 1 from cartas c join candidatas cd on cd.id = c.id'
    || E'\n                        where c.texto_tsv @@ (select q_he_estricta from consulta))'
    || E'\n           then (select q_he_estricta from consulta)'
    || E'\n           else (select q_he_ancha    from consulta) end as q_he,'
    || E'\n      case when exists (select 1 from cartas c join candidatas cd on cd.id = c.id'
    || E'\n                        where c.busqueda_es @@ (select q_es_estricta from consulta))'
    || E'\n           then (select q_es_estricta from consulta)'
    || E'\n           else (select q_es_ancha    from consulta) end as q_es'
    || E'\n),',
    'g'
  );
  if length(v_nueva) = v_antes then
    raise exception 'CAMBIO 2 no encontró el final de candidatas: no toco nada';
  end if;

  -- CAMBIO 3. Las ramas de texto pasan a leer la forma ya elegida.
  v_antes := length(v_nueva);
  v_nueva := replace(v_nueva, '(select q_he from consulta)', '(select q_he from elegidas)');
  v_nueva := replace(v_nueva, '(select q_es from consulta)', '(select q_es from elegidas)');
  if v_nueva not like '%from elegidas)%' then
    raise exception 'CAMBIO 3 no encontró las referencias a q_he/q_es: no toco nada';
  end if;

  execute v_nueva;
  raise notice 'LISTO. La cascada quedó puesta. El respaldo de la versión anterior está en respaldo_buscar_cartas.';
end $$;


-- ---------------------------------------------------------------------------
--  3 · CUÁNTAS PALABRAS COINCIDEN, Y CUÁLES
--
--  Con el paso anterior solo, una pregunta larga deja de devolver cero pero el
--  orden sale mal: pidiendo CUALQUIER palabra entran las cartas que sólo
--  comparten «una», «que» o «persona». `ts_rank` no sabe que esas palabras son
--  comunes, así que el primer resultado salía por casualidad.
--
--  Se ordena por cuántas palabras de la pregunta aparecen de verdad.
-- ---------------------------------------------------------------------------
do $$
declare
  v_def   text;
  v_nueva text;
  v_antes int;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'buscar_cartas' limit 1;

  if position('palabras as (' in v_def) > 0 then
    raise notice 'ya estaba aplicado. No hago nada.'; return;
  end if;
  if position('elegidas as (' in v_def) = 0 then
    raise exception 'falta el paso anterior (la cascada): no toco nada';
  end if;

  insert into respaldo_buscar_cartas (definicion, por_que)
  values (v_def, 'antes de ordenar por cuantas palabras coinciden') on conflict do nothing;

  v_nueva := v_def;

  v_antes := length(v_nueva);
  v_nueva := replace(v_nueva,
    E'           else (select q_es_ancha    from consulta) end as q_es\n),',
    E'           else (select q_es_ancha    from consulta) end as q_es\n),\n'
 || E'\n-- Las palabras de la pregunta, para medir CUANTAS coinciden en cada carta.\n'
 || E'-- Hace falta porque pedir "cualquier palabra" deja entrar a las cartas que\n'
 || E'-- sólo comparten "una", "que" o "persona". ts_rank no sabe que esas palabras\n'
 || E'-- son comunes, y sin esto el primer resultado de una pregunta larga sale por\n'
 || E'-- casualidad. Se descartan las cortas por la misma razón.\n'
 || E'palabras as (\n'
 || E'    select\n'
 || E'      (select array_agg(distinct w) from unnest(tsvector_to_array(\n'
 || E'         to_tsvector(''simple'', coalesce(consulta_texto, '''')))) w\n'
 || E'       where length(w) >= 3) as ws_he,\n'
 || E'      (select array_agg(distinct w) from unnest(tsvector_to_array(\n'
 || E'         to_tsvector(''espanol_sin_acentos'', coalesce(consulta_texto, '''')))) w\n'
 || E'       where length(w) >= 4) as ws_es\n'
 || E'),');
  if length(v_nueva) = v_antes then
    raise exception 'no encontré el final de elegidas: no toco nada';
  end if;

  v_antes := length(v_nueva);
  v_nueva := replace(v_nueva,
    'order by ts_rank(c.texto_tsv, (select q_he from elegidas)) desc',
    'order by (select count(*) from unnest(coalesce((select ws_he from palabras), ''{}''::text[])) p'
 || E'\n                         where p = any(tsvector_to_array(c.texto_tsv))) desc,'
 || E'\n                        ts_rank(c.texto_tsv, (select q_he from elegidas)) desc');
  if length(v_nueva) = v_antes then
    raise exception 'no encontré el orden del hebreo: no toco nada';
  end if;

  v_antes := length(v_nueva);
  v_nueva := replace(v_nueva,
    'order by ts_rank(c.busqueda_es, (select q_es from elegidas)) desc',
    'order by (select count(*) from unnest(coalesce((select ws_es from palabras), ''{}''::text[])) p'
 || E'\n                         where p = any(tsvector_to_array(c.busqueda_es))) desc,'
 || E'\n                        ts_rank(c.busqueda_es, (select q_es from elegidas)) desc');
  if length(v_nueva) = v_antes then
    raise exception 'no encontré el orden del castellano: no toco nada';
  end if;

  execute v_nueva;
  raise notice 'LISTO: ahora manda cuantas palabras coinciden, y ts_rank desempata.';
end $$;


-- ---------------------------------------------------------------------------
--  4 · CUÁNTO VALE CADA PALABRA
--
--  Contar palabras tampoco alcanza: en «perdió a su padre y no sabe cómo
--  seguir adelante», «seguir adelante» son dos palabras y «padre» es una, así
--  que ganaba la carta equivocada.
--
--  Medido en el corpus: `perdi` aparece en 3 cartas, `padr` en 452, `segu` en
--  336, `adel` en 30. Una palabra que está en todas no dice nada; una que está
--  en tres lo dice todo. Eso es lo que pesa ahora.
--
--  La tabla se calcula una vez con `ts_stat`. Conviene rehacerla cuando entre
--  un tomo nuevo, pero no pasa nada si queda vieja: los números relativos
--  entre palabras casi no se mueven.
-- ---------------------------------------------------------------------------
create table if not exists peso_de_palabra (
  idioma  text not null,
  palabra text not null,
  ndoc    int  not null,
  primary key (idioma, palabra)
);
alter table peso_de_palabra enable row level security;

truncate peso_de_palabra;
insert into peso_de_palabra (idioma, palabra, ndoc)
select 'es', word, ndoc from ts_stat('select busqueda_es from cartas') where ndoc >= 2;
insert into peso_de_palabra (idioma, palabra, ndoc)
select 'he', word, ndoc from ts_stat('select texto_tsv from cartas') where ndoc >= 2
on conflict do nothing;

do $$
declare v_def text; v_nueva text; v_antes int;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname='public' and p.proname='buscar_cartas' limit 1;

  if position('peso_de_palabra' in v_def) > 0 then
    raise notice 'ya estaba aplicado. No hago nada.'; return;
  end if;

  insert into respaldo_buscar_cartas (definicion, por_que)
  values (v_def, 'antes de ordenar por rareza de la palabra') on conflict do nothing;

  v_nueva := v_def;

  -- Castellano: en vez de contar palabras, sumar lo RARA que es cada una.
  -- ln(13537/ndoc): una palabra que está en todas las cartas suma casi cero,
  -- una que está en veinte suma mucho. Es lo que separa "padre" de "seguir".
  v_antes := length(v_nueva);
  v_nueva := replace(v_nueva,
    E'order by (select count(*) from unnest(coalesce((select ws_es from palabras), ''{}''::text[])) p\n                         where p = any(tsvector_to_array(c.busqueda_es))) desc,',
    E'order by (select coalesce(sum(ln(13537.0 / greatest(coalesce(w.ndoc, 1), 1))), 0)\n'
 || E'                         from unnest(coalesce((select ws_es from palabras), ''{}''::text[])) p\n'
 || E'                         left join peso_de_palabra w on w.idioma = ''es'' and w.palabra = p\n'
 || E'                         where p = any(tsvector_to_array(c.busqueda_es))) desc,');
  if length(v_nueva) = v_antes then
    raise exception 'no encontré el orden del castellano: no toco nada';
  end if;

  v_antes := length(v_nueva);
  v_nueva := replace(v_nueva,
    E'order by (select count(*) from unnest(coalesce((select ws_he from palabras), ''{}''::text[])) p\n                         where p = any(tsvector_to_array(c.texto_tsv))) desc,',
    E'order by (select coalesce(sum(ln(13537.0 / greatest(coalesce(w.ndoc, 1), 1))), 0)\n'
 || E'                         from unnest(coalesce((select ws_he from palabras), ''{}''::text[])) p\n'
 || E'                         left join peso_de_palabra w on w.idioma = ''he'' and w.palabra = p\n'
 || E'                         where p = any(tsvector_to_array(c.texto_tsv))) desc,');
  if length(v_nueva) = v_antes then
    raise exception 'no encontré el orden del hebreo: no toco nada';
  end if;

  execute v_nueva;
  raise notice 'LISTO: ahora pesa la rareza de cada palabra.';
end $$;


-- ---------------------------------------------------------------------------
--  5 · Y EL HEBREO NO USA «CUALQUIERA»
--
--  ESTO ERA LO QUE DE VERDAD ENSUCIABA TODO, y no se veía hasta mirar cómo se
--  fusionan las ramas. La función junta tres fuentes —semántica, texto hebreo
--  y texto castellano— con «puesto recíproco»: cada una aporta 1/(60+puesto),
--  y una carta que aparece en DOS fuentes suma los dos aportes.
--
--  El texto hebreo de las cartas tiene palabras latinas sueltas: Brooklyn,
--  N.Y., nombres propios. Pidiendo CUALQUIER palabra, una pregunta en
--  castellano engancha ahí cartas que no tienen nada que ver; y como esas
--  cartas aparecían en las dos ramas, sumaban el doble y se iban arriba de las
--  buenas. Por eso cambiar el orden de las ramas no movía nada: el problema no
--  estaba en el orden de cada rama sino en cuáles entraban.
--
--  El hebreo vuelve a pedir TODAS las palabras. La red de seguridad la pone el
--  castellano, que es donde están los resúmenes.
-- ---------------------------------------------------------------------------
do $$
declare v_def text; v_nueva text;
begin
  select pg_get_functiondef(p.oid) into v_def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'buscar_cartas' limit 1;

  if position('q_he_ancha    from consulta' in v_def) = 0 then
    raise notice 'ya estaba aplicado. No hago nada.'; return;
  end if;

  insert into respaldo_buscar_cartas (definicion, por_que)
  values (v_def, 'antes de sacarle el O a la rama hebrea') on conflict do nothing;

  v_nueva := replace(v_def,
    'else (select q_he_ancha    from consulta) end as q_he,',
    'else (select q_he_estricta from consulta) end as q_he,  -- el hebreo nunca usa O: ver nota');
  execute v_nueva;
  raise notice 'LISTO: la rama hebrea vuelve a pedir todas las palabras.';
end $$;


-- ---------------------------------------------------------------------------
--  6 · LO QUE SE MIDIÓ, ANTES Y DESPUÉS
--
--  Pregunta: «alguien que perdió a su padre y no sabe cómo seguir adelante»
--
--     ANTES:   0 cartas.
--     DESPUÉS: 980, y entre las tres primeras aparece la carta al hijo de un
--              rabino fallecido sobre los manuscritos de su padre.
--
--  Pregunta: «una persona que no consigue trabajo y está angustiada por el
--  dinero»
--
--     ANTES:   0 cartas.
--     DESPUÉS: 1.458, con la carta sobre dificultades económicas graves
--              segunda.
--
--  Y lo que NO cambió, que importa igual: «parnasá» sigue trayendo sus 464,
--  «educación de los hijos» las suyas, y el filtro por tema sigue andando.
--  Mientras la búsqueda estricta encuentre algo, nada de esto se activa.
--
--  SIGUE SIN SER PERFECTO. Queda ruido entre los primeros. Esto es el modo de
--  emergencia, el que corre cuando Gemini se quedó sin cuota; con la búsqueda
--  por significado andando, el orden lo decide ella y es mucho mejor. Lo que
--  se arregló acá es que ese modo de emergencia pase de «no encuentro nada» a
--  «encuentro, y arriba hay cosas que sirven».
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
--  7 · CÓMO VOLVER ATRÁS
--
--  Descomentar y correr: deja `buscar_cartas` como estaba antes de todo esto.
-- ---------------------------------------------------------------------------
-- do $$
-- declare v_def text;
-- begin
--   select definicion into v_def from respaldo_buscar_cartas
--   order by guardado asc limit 1;
--   if v_def is null then raise exception 'no hay respaldo guardado'; end if;
--   execute v_def;
--   raise notice 'buscar_cartas volvió a la versión original';
-- end $$;
