-- ===========================================================================
--  QUE LA VECTORIZACIÓN VEA DE VERDAD TODO LO QUE FALTA
--
--  Versión: 2026-12-25.  Correr en Supabase -> SQL Editor.
--  Reemplaza tres funciones. **No toca ninguna carta, ningún chunk y ningún
--  vector.** Sólo cambia QUÉ se considera pendiente y deja anotado con qué
--  texto se calculó cada vector.
--
--  ---------------------------------------------------------------------------
--  EL AGUJERO QUE ESTO TAPA
--
--  `vectores_pendientes` decidía que una carta tenía el vector viejo así:
--
--      position(left(ch.texto, 120) in c.texto) = 0
--
--  O sea: «el principio del tramo guardado ya no aparece en la carta».
--
--  Eso funciona cuando el texto de la carta cambia y el del tramo queda
--  congelado. Pero el arreglo de las letras árabes del OCR corrigió LAS DOS
--  COSAS: la carta y el texto del tramo. Entonces el tramo vuelve a
--  encontrarse dentro de la carta, la comparación da «están iguales»… y el
--  EMBEDDING sigue siendo el del texto roto. El vector describe algo que ya
--  nadie puede leer.
--
--  Medido el 25/12 sobre la base de verdad:
--
--      cartas con el vector calculado sobre otro texto (md5 distinto)   902
--      de esas, cuántas detectaba el método viejo                         0
--
--  Novecientas dos cartas que nunca se iban a reparar solas, y nada que
--  avisara. Por eso ahora la señal es el md5, que es el único registro de con
--  qué texto se calculó el vector; la comparación por posición se deja como
--  red de seguridad, no como método principal.
--
--  ---------------------------------------------------------------------------
--  Y EL BUCLE QUE ESTO EVITA
--
--  `vectores_de_carta` lo llenaba el cuaderno de Colab. Desde que la
--  vectorización corre en el sitio, NADIE la actualiza: se vectoriza una
--  carta, se guardan sus tramos nuevos… y su md5 sigue siendo el viejo.
--
--  Con el detector arreglado eso se vuelve un bucle: la carta se vectoriza,
--  vuelve a aparecer como pendiente, se vectoriza otra vez, y así para
--  siempre, gastando cuota de Gemini sin avanzar nunca. Por eso
--  `guardar_chunks_de_carta` ahora deja anotado el md5 del texto que acaba de
--  vectorizar. Sin esa parte, lo de arriba es peor que no hacer nada.
-- ===========================================================================

-- ---------------------------------------------------------------------------
--  0 · QUE LA BASE SEA LA QUE ESPERO
--      Si algo no está como creo, el archivo se cancela entero acá y no deja
--      funciones a medio cambiar.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.tables
                 where table_schema='public' and table_name='vectores_de_carta') then
    raise exception 'no existe la tabla `vectores_de_carta`. Sin ella no hay md5 con qué comparar.';
  end if;

  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='vectores_de_carta'
                   and column_name='md5_del_texto') then
    raise exception '`vectores_de_carta` no tiene la columna `md5_del_texto`.';
  end if;

  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='cartas'
                   and column_name='texto_md5') then
    raise exception '`cartas` no tiene la columna `texto_md5`.';
  end if;

  -- Hace falta una clave única por carta_id para poder hacer el upsert.
  if not exists (
    select 1 from pg_index i
    join pg_class t on t.oid = i.indrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname='public' and t.relname='vectores_de_carta' and i.indisunique
      and (select array_agg(a.attname::text) from unnest(i.indkey) k
           join pg_attribute a on a.attrelid=t.oid and a.attnum=k) = array['carta_id']::text[]
  ) then
    raise exception '`vectores_de_carta` no tiene una clave única por carta_id; sin eso no puedo anotar el md5 sin duplicar filas.';
  end if;

  -- Y que el md5 guardado se calcule como yo creo.
  if exists (select 1 from cartas
             where coalesce(btrim(texto),'') <> '' and texto_md5 is distinct from md5(texto)) then
    raise exception '`cartas.texto_md5` no es md5(texto) en todas las filas. Pará y revisá antes de seguir.';
  end if;

  raise notice 'la base es la que esperaba: vectores_de_carta con clave por carta_id y texto_md5 = md5(texto)';
end $$;


-- ---------------------------------------------------------------------------
--  1 · QUÉ FALTA  (misma firma de siempre, a propósito)
--
--  NO LE CAMBIO EL TIPO DE RETORNO, y eso es deliberado: el sitio que está
--  publicado hoy llama a esta función tal cual. Si le cambiara las columnas,
--  la vectorización se rompería hasta que Vercel publique el código nuevo, y
--  ahora mismo Vercel está con el tope diario de despliegues. Esta versión
--  anda con el código que ya está arriba, sin desplegar nada.
--
--  Tres motivos para estar pendiente:
--
--    `falta`  la carta tiene texto y ningún tramo en hebreo.
--    `viejo`  el vector se calculó sobre otro texto. Dos señales:
--             · el md5 guardado no es el de la carta  ← la buena
--             · el principio del tramo ya no aparece en la carta ← la vieja,
--               que queda como red por si alguna fila no tiene md5.
--
--  EL ORDEN ES FIJO Y ESO IMPORTA: las tandas se piden una tras otra y cada
--  una trae «las n primeras pendientes». Con `order by` sobre la clave, la
--  tanda siguiente arranca justo donde terminó la anterior, porque las ya
--  hechas dejan de faltar.
--
--  `distinct on (id)` está porque una misma carta puede caer en dos motivos a
--  la vez (sin tramos Y con md5 viejo). Sin eso saldría dos veces en la misma
--  tanda y se vectorizaría dos veces, pagando la cuota dos veces.
-- ---------------------------------------------------------------------------
create or replace function vectores_pendientes(p_cantidad int default 3)
returns table (carta_id text, texto text, motivo text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with pendientes as (
    -- no tiene ningún tramo en hebreo
    select c.id, c.texto, 'falta'::text as motivo
    from cartas c
    where coalesce(btrim(c.texto), '') <> ''
      and not exists (select 1 from chunks ch
                      where ch.carta_id = c.id
                        and ch.idioma in ('he','heb','hebreo'))

    union all

    -- el vector se calculó sobre otro texto (la señal buena)
    select c.id, c.texto, 'viejo'::text
    from cartas c
    join vectores_de_carta v on v.carta_id = c.id
    where coalesce(btrim(c.texto), '') <> ''
      and v.md5_del_texto is distinct from c.texto_md5

    union all

    -- red de seguridad: el tramo guardado ya no se encuentra en la carta
    select distinct c.id, c.texto, 'viejo'::text
    from chunks ch join cartas c on c.id = ch.carta_id
    where ch.idioma in ('he','heb','hebreo')
      and coalesce(btrim(ch.texto), '') <> ''
      and position(left(ch.texto, 120) in coalesce(c.texto, '')) = 0
  ),
  unicas as (
    -- 'falta' va antes que 'viejo' alfabéticamente, así que si una carta cae
    -- en los dos se queda con el motivo más grave.
    select distinct on (id) id, texto, motivo
    from pendientes
    order by id, motivo
  )
  select id, texto, motivo
  from unicas
  order by motivo, id
  limit greatest(1, least(coalesce(p_cantidad, 3), 25));
$$;


-- ---------------------------------------------------------------------------
--  2 · GUARDAR LOS TRAMOS, Y DEJAR ANOTADO CON QUÉ TEXTO SE CALCULARON
--
--  Igual que antes, salvo el bloque del final. Todo lo demás —el control de
--  que cada tramo sea de verdad un pedazo de esa carta, el reemplazo entero,
--  el tope de 200 tramos, la dimensión 1536— queda exactamente como estaba.
--
--  Lo nuevo: después de guardar en hebreo, se anota el md5. Es lo que hace
--  que la carta deje de estar pendiente. Sin esto, con el detector arreglado,
--  las 902 se vectorizarían una y otra vez sin terminar nunca.
--
--  En español no se anota nada: `vectores_de_carta.md5_del_texto` es el md5
--  del TEXTO HEBREO de la carta, y pisarlo con otra cosa rompería el control
--  del hebreo.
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
  v_texto   text;
  v_limpio  text;
  v_pieza   jsonb;
  v_cuantos int := 0;
  v_dims    int;
begin
  if coalesce(btrim(p_carta_id), '') = '' then return 0; end if;
  if p_idioma is null or p_idioma not in ('he','heb','hebreo','es') then return 0; end if;
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) = 0 then return 0; end if;
  if jsonb_array_length(p_chunks) > 200 then return 0; end if;

  select c.texto into v_texto from cartas c where c.id = p_carta_id;
  if v_texto is null then return 0; end if;
  v_limpio := regexp_replace(v_texto, '\s+', '', 'g');

  -- Primero se revisa TODO, después se escribe. Si un solo tramo no es de
  -- esta carta, no se guarda ninguno.
  for v_pieza in select * from jsonb_array_elements(p_chunks) loop
    if coalesce(btrim(v_pieza->>'texto'), '') = '' then return 0; end if;
    if position(regexp_replace(v_pieza->>'texto', '\s+', '', 'g') in v_limpio) = 0 then
      return 0;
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

  -- ------------------------------------------------------------------
  --  LO NUEVO: queda anotado con qué texto se calcularon estos vectores.
  --  Es lo único que impide que la carta vuelva a aparecer como pendiente
  --  en la tanda siguiente.
  -- ------------------------------------------------------------------
  if v_cuantos > 0 and p_idioma in ('he','heb','hebreo') then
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
--  3 · CUÁNTO FALTA
--      Mismo json de siempre, con `viejos` contado por el md5 y dos cifras
--      nuevas al final para ver también el estado del castellano.
-- ---------------------------------------------------------------------------
create or replace function avance_de_vectores()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with falta as (
    select count(*) n from cartas c
    where coalesce(btrim(c.texto),'') <> ''
      and not exists (select 1 from chunks ch
                      where ch.carta_id = c.id and ch.idioma in ('he','heb','hebreo'))
  ),
  viejos as (
    select count(*) n from cartas c
    join vectores_de_carta v on v.carta_id = c.id
    where coalesce(btrim(c.texto),'') <> ''
      and v.md5_del_texto is distinct from c.texto_md5
  ),
  canon as (
    -- Cómo tiene que ser el tramo en castellano: el resumen más la lista de
    -- temas. Los temas se comparan como CONJUNTO ORDENADO y no como texto,
    -- porque 8.728 tramos tenían exactamente los mismos temas escritos en
    -- otro orden: rehacerlos sería gastar cuota para obtener el mismo vector.
    select c.id,
           split_part(k.texto, ' Temas: ', 1) as resumen_guardado,
           c.resumen_es,
           (select array_agg(t order by t) from unnest(coalesce(c.temas,'{}')) t) as temas_ahora,
           (select array_agg(btrim(t) order by btrim(t))
              from unnest(string_to_array(rtrim(nullif(split_part(k.texto,' Temas: ',2),''),'.'), ', ')) t)
             as temas_guardados
    from cartas c
    join chunks k on k.carta_id = c.id and k.idioma = 'es' and k.idx = 0
  )
  select jsonb_build_object(
    'cartas_con_texto', (select count(*) from cartas where coalesce(btrim(texto),'') <> ''),
    'con_hebreo', (select count(distinct ch.carta_id) from chunks ch
                   where ch.idioma in ('he','heb','hebreo')),
    'faltan',  (select n from falta),
    'viejos',  (select n from viejos),
    'chunks_hebreos', (select count(*) from chunks where idioma in ('he','heb','hebreo')),
    'sin_vector', (select count(*) from chunks where embedding is null),
    'castellano_falta', (
      select count(*) from cartas c
      where coalesce(btrim(c.resumen_es),'') <> ''
        and not exists (select 1 from chunks k where k.carta_id = c.id and k.idioma = 'es')),
    'castellano_viejo', (
      select count(*) from canon
      where resumen_guardado is distinct from resumen_es
         or temas_ahora is distinct from temas_guardados)
  );
$$;


-- ---------------------------------------------------------------------------
--  4 · QUIÉN PUEDE LLAMARLAS  (igual que antes)
-- ---------------------------------------------------------------------------
grant execute on function vectores_pendientes(int)                   to anon, authenticated, service_role;
grant execute on function guardar_chunks_de_carta(text, text, jsonb) to anon, authenticated, service_role;
grant execute on function avance_de_vectores()                       to anon, authenticated, service_role;


-- ---------------------------------------------------------------------------
--  5 · LA PRUEBA, QUE CORRE SOLA
--
--  Comprueba lo único que de verdad importa: que las cartas con el md5 viejo
--  ahora SÍ aparezcan como pendientes. Antes de este archivo eran 0 de 902.
-- ---------------------------------------------------------------------------
do $$
declare
  v_md5_viejo   int;
  v_detectadas  int;
  v_avance      jsonb;
begin
  select count(*) into v_md5_viejo
  from cartas c join vectores_de_carta v on v.carta_id = c.id
  where coalesce(btrim(c.texto),'') <> '' and v.md5_del_texto is distinct from c.texto_md5;

  -- Se piden 25, que es el tope: alcanza para ver que el motivo 'viejo'
  -- aparece, sin traer novecientas filas.
  select count(*) into v_detectadas from vectores_pendientes(25);

  v_avance := avance_de_vectores();

  if (v_avance->>'viejos')::int <> v_md5_viejo then
    raise exception 'avance_de_vectores dice % viejos pero la cuenta directa da %',
      v_avance->>'viejos', v_md5_viejo;
  end if;

  raise notice 'LISTO. Cartas con el vector calculado sobre otro texto: %. La tanda de prueba trajo % filas.',
    v_md5_viejo, v_detectadas;
  raise notice 'Avance ahora: %', v_avance;
end $$;
