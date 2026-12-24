-- ===========================================================================
--  LOS VECTORES DEL CASTELLANO, TAMBIÉN DESDE EL SITIO
--
--  Versión: 2026-12-25.  Correr en Supabase -> SQL Editor.
--  Agrega UNA función nueva y amplía `guardar_chunks_de_carta`.
--  **No toca ninguna carta, ningún chunk y ningún vector.**
--
--  Correr DESPUÉS de `vectores_al_dia.sql`.
--
--  ---------------------------------------------------------------------------
--  EL AGUJERO QUE ESTO TAPA
--
--  La búsqueda del sitio es por significado, y lo que se compara contra la
--  pregunta de la gente son los tramos en castellano: el resumen de la carta
--  más su lista de temas. Son 13.398 tramos y los calculó el cuaderno de
--  Colab una sola vez.
--
--  Desde entonces nadie los volvió a calcular, porque el sitio sólo sabe
--  vectorizar el hebreo. Y mientras tanto los resúmenes y los temas
--  cambiaron mucho: la limpieza de etiquetas, la fusión de las cartas
--  partidas, los resúmenes reescritos a mano.
--
--  Medido el 25/12 sobre la base de verdad:
--
--      tramos en castellano cuyo resumen guardado ya no es el actual    854
--      tramos cuyos temas ya no son los de la carta                   3.497
--      cartas sin ningún tramo en castellano (todo el tomo 12)          458
--
--  O sea: más de cuatro mil cartas se buscan por un texto que ya no las
--  describe. Una carta que hoy tiene el tema «preguntas halájicas» se sigue
--  encontrando como si fuera de «estudio de Torá, jasidut, publicaciones y
--  libros», porque eso es lo que dice su vector.
--
--  ---------------------------------------------------------------------------
--  LO QUE NO SE TOCA, Y POR QUÉ
--
--  Hay 8.728 tramos cuyos temas son EXACTAMENTE LOS MISMOS pero escritos en
--  otro orden («ciencia y Torá, estudio de Torá» contra «estudio de Torá,
--  ciencia y Torá»). Rehacerlos sería pagarle a Gemini por obtener el mismo
--  vector. Por eso los temas se comparan como conjunto ordenado y no como
--  texto, y esos 8.728 quedan afuera.
--
--  Y hay 319 tramos de más (idx 1 y 2) en las 300 cartas que se fusionaron:
--  son los resúmenes de cada pedazo, y describen partes distintas de la
--  carta. Se conservan a propósito, porque ayudan a encontrarla. La función
--  los devuelve junto con el tramo 0 para que se recalculen todos juntos y
--  no se pierdan al reemplazar.
-- ===========================================================================

-- ---------------------------------------------------------------------------
--  0 · QUE ESTÉ CORRIDO LO ANTERIOR
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                 where n.nspname='public' and p.proname='guardar_chunks_de_carta') then
    raise exception 'falta `guardar_chunks_de_carta`. Corré antes preparar_la_vectorizacion.sql y vectores_al_dia.sql.';
  end if;
  raise notice 'ok, sigo';
end $$;


-- ---------------------------------------------------------------------------
--  1 · CÓMO TIENE QUE SER EL TRAMO EN CASTELLANO
--
--  Una sola definición, usada por las dos funciones de abajo. Si alguna vez
--  cambia el formato, cambia acá y las dos siguen de acuerdo. Tenerlo escrito
--  en dos lugares distintos sería la manera más fácil de que el detector diga
--  «está desactualizado» para siempre, porque nunca coincidiría con lo que se
--  guarda.
-- ---------------------------------------------------------------------------
create or replace function texto_en_castellano_de_carta(p_carta_id text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.resumen_es
         || case when coalesce(cardinality(c.temas), 0) > 0
                 then ' Temas: ' || array_to_string(c.temas, ', ') || '.'
                 else '' end
  from cartas c
  where c.id = p_carta_id
    and coalesce(btrim(c.resumen_es), '') <> '';
$$;


-- ---------------------------------------------------------------------------
--  2 · QUÉ FALTA EN CASTELLANO
--
--  Devuelve los tramos YA ARMADOS, no el texto a partir y vectorizar. En
--  hebreo el sitio parte la carta en pedazos; acá no hay nada que partir: el
--  tramo 0 es el resumen con sus temas, y los demás son los que ya están.
--
--  `tramos` viene como un arreglo json de {idx, texto}, listo para que la
--  ruta le pida el vector a cada uno y los devuelva todos juntos.
-- ---------------------------------------------------------------------------
create or replace function vectores_en_castellano_pendientes(p_cantidad int default 3)
returns table (carta_id text, tramos jsonb, motivo text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with cero as (
    select k.carta_id, k.texto
    from chunks k where k.idioma = 'es' and k.idx = 0
  ),
  estado as (
    select c.id,
           z.texto is null as sin_tramo,
           split_part(coalesce(z.texto, ''), ' Temas: ', 1) as resumen_guardado,
           c.resumen_es,
           (select array_agg(t order by t) from unnest(coalesce(c.temas, '{}')) t) as temas_ahora,
           (select array_agg(btrim(t) order by btrim(t))
              from unnest(string_to_array(
                     rtrim(nullif(split_part(coalesce(z.texto,''), ' Temas: ', 2), ''), '.'), ', ')) t)
             as temas_guardados
    from cartas c
    left join cero z on z.carta_id = c.id
    where coalesce(btrim(c.resumen_es), '') <> ''
  ),
  pendientes as (
    select id,
           case when sin_tramo then 'falta' else 'viejo' end as motivo
    from estado
    where sin_tramo
       or resumen_guardado is distinct from resumen_es
       or temas_ahora is distinct from temas_guardados
    order by case when sin_tramo then 0 else 1 end, id
    limit greatest(1, least(coalesce(p_cantidad, 3), 25))
  )
  select p.id,
         (
           -- el tramo 0 siempre se rearma desde la carta…
           select jsonb_agg(x order by (x->>'idx')::int) from (
             select jsonb_build_object('idx', 0, 'texto', texto_en_castellano_de_carta(p.id)) as x
             union all
             -- …y los de más arriba se conservan tal cual están
             select jsonb_build_object('idx', k.idx, 'texto', k.texto)
             from chunks k
             where k.carta_id = p.id and k.idioma = 'es' and k.idx > 0
               and coalesce(btrim(k.texto), '') <> ''
           ) t
         ) as tramos,
         p.motivo
  from pendientes p;
$$;


-- ---------------------------------------------------------------------------
--  3 · GUARDAR TRAMOS EN CASTELLANO
--
--  `guardar_chunks_de_carta` comprobaba, tramo por tramo, que el texto
--  estuviera DENTRO del texto de la carta. Ese control es el que impide que
--  la función sirva para meter texto cualquiera en el corpus, y en hebreo
--  funciona perfecto.
--
--  En castellano no puede funcionar: el resumen no está adentro del hebreo de
--  la carta, está en otra columna. Con el control tal cual, la función
--  rechazaba el cien por ciento de los tramos en castellano. Por eso los
--  13.398 que hay los escribió Colab por la puerta de atrás, con la clave de
--  servicio.
--
--  LA PROPIEDAD DE SEGURIDAD NO SE AFLOJA, SE TRADUCE. En castellano un tramo
--  se acepta sólo si es una de estas dos cosas:
--
--    · exactamente el texto canónico de esa carta (su resumen con sus temas),
--      calculado por la base y no mandado desde afuera; o
--    · un texto que YA está guardado como tramo en castellano de esa misma
--      carta (los resúmenes de los pedazos de las cartas fusionadas).
--
--  En los dos casos el texto sale de la base, no de quien llama. Sigue siendo
--  imposible meter una frase inventada en el corpus.
-- ---------------------------------------------------------------------------
create or replace function guardar_chunks_de_carta(
  p_carta_id text,
  p_idioma   text,
  p_chunks   jsonb
) returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_texto    text;
  v_limpio   text;
  v_canonico text;
  v_pieza    jsonb;
  v_cuantos  int := 0;
  v_dims     int;
  v_es       boolean;
begin
  if coalesce(btrim(p_carta_id), '') = '' then return 0; end if;
  if p_idioma is null or p_idioma not in ('he','heb','hebreo','es') then return 0; end if;
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) = 0 then return 0; end if;
  if jsonb_array_length(p_chunks) > 200 then return 0; end if;

  v_es := (p_idioma = 'es');

  select c.texto into v_texto from cartas c where c.id = p_carta_id;
  if v_texto is null then return 0; end if;          -- la carta no existe
  v_limpio := regexp_replace(v_texto, '\s+', '', 'g');

  if v_es then
    v_canonico := regexp_replace(coalesce(texto_en_castellano_de_carta(p_carta_id), ''), '\s+', '', 'g');
    if v_canonico = '' then return 0; end if;        -- la carta no tiene resumen
  end if;

  -- Primero se revisa TODO, después se escribe. Si un solo tramo no pasa, no
  -- se guarda ninguno: media carta vectorizada es peor que ninguna, porque no
  -- se nota.
  for v_pieza in select * from jsonb_array_elements(p_chunks) loop
    if coalesce(btrim(v_pieza->>'texto'), '') = '' then return 0; end if;

    if v_es then
      -- o es el texto canónico de la carta…
      if regexp_replace(v_pieza->>'texto', '\s+', '', 'g') <> v_canonico then
        -- …o es un tramo en castellano que ya estaba guardado para ella
        if not exists (
          select 1 from chunks k
          where k.carta_id = p_carta_id and k.idioma = 'es'
            and regexp_replace(k.texto, '\s+', '', 'g')
                = regexp_replace(v_pieza->>'texto', '\s+', '', 'g')
        ) then
          return 0;
        end if;
      end if;
    else
      if position(regexp_replace(v_pieza->>'texto', '\s+', '', 'g') in v_limpio) = 0 then
        return 0;
      end if;
    end if;

    if jsonb_typeof(v_pieza->'embedding') <> 'array' then return 0; end if;
    v_dims := jsonb_array_length(v_pieza->'embedding');
    if v_dims <> 1536 then return 0; end if;
  end loop;

  delete from chunks where carta_id = p_carta_id and idioma = p_idioma;

  insert into chunks (carta_id, idioma, idx, texto, embedding)
  select p_carta_id,
         p_idioma,
         coalesce((p->>'idx')::int, (n - 1)::int),
         p->>'texto',
         ((p->'embedding')::text)::vector
  from jsonb_array_elements(p_chunks) with ordinality as t(p, n);

  get diagnostics v_cuantos = row_count;

  -- El md5 es del TEXTO HEBREO, así que sólo se anota cuando se guardó
  -- hebreo. Pisarlo desde el castellano rompería el control del hebreo.
  if v_cuantos > 0 and not v_es then
    insert into vectores_de_carta (carta_id, md5_del_texto, tramos, actualizado)
    values (p_carta_id, md5(v_texto), v_cuantos, now())
    on conflict (carta_id) do update
      set md5_del_texto = excluded.md5_del_texto,
          tramos        = excluded.tramos,
          actualizado   = excluded.actualizado;
  end if;

  return v_cuantos;
end $$;


-- ---------------------------------------------------------------------------
--  4 · QUIÉN PUEDE LLAMARLAS
-- ---------------------------------------------------------------------------
grant execute on function texto_en_castellano_de_carta(text)            to anon, authenticated, service_role;
grant execute on function vectores_en_castellano_pendientes(int)        to anon, authenticated, service_role;
grant execute on function guardar_chunks_de_carta(text, text, jsonb)    to anon, authenticated, service_role;


-- ---------------------------------------------------------------------------
--  5 · LA PRUEBA, QUE CORRE SOLA
--
--  Lo que de verdad hay que comprobar es que el detector y lo que se guarda
--  estén de acuerdo. Si no lo estuvieran, una carta quedaría pendiente para
--  siempre: se vectoriza, se guarda, y al minuto siguiente vuelve a aparecer
--  como desactualizada. Eso es peor que no detectarla, porque gasta cuota.
-- ---------------------------------------------------------------------------
do $$
declare
  v_pend     int;
  v_falta    int;
  v_una      text;
  v_tramos   jsonb;
  v_canonico text;
begin
  select count(*) into v_pend from vectores_en_castellano_pendientes(25);
  select (avance_de_vectores()->>'castellano_viejo')::int
       + (avance_de_vectores()->>'castellano_falta')::int into v_falta;

  if v_pend = 0 then
    raise notice 'no hay nada pendiente en castellano; nada que probar';
    return;
  end if;

  select carta_id, tramos into v_una, v_tramos
  from vectores_en_castellano_pendientes(1);

  if jsonb_typeof(v_tramos) <> 'array' or jsonb_array_length(v_tramos) = 0 then
    raise exception 'la función devolvió una carta sin tramos: %', v_una;
  end if;

  -- El tramo 0 que devuelve el detector tiene que ser EXACTAMENTE el texto
  -- que `guardar_chunks_de_carta` va a aceptar. Si no, bucle infinito.
  v_canonico := texto_en_castellano_de_carta(v_una);
  if (v_tramos->0->>'texto') is distinct from v_canonico then
    raise exception 'el detector y el guardador no coinciden en la carta %. Detector: [%]. Guardador: [%]',
      v_una, left(v_tramos->0->>'texto', 80), left(v_canonico, 80);
  end if;

  raise notice 'LISTO. Pendientes en castellano: % (la tanda de prueba trajo %). Detector y guardador coinciden.',
    v_falta, v_pend;
end $$;
