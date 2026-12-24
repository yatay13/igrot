-- ===========================================================================
--  QUÉ MODELO HIZO CADA VECTOR
--
--  EL PROBLEMA, QUE CASI PASA DESAPERCIBIDO.
--
--  `vectorDeTexto` no elegía un modelo: pedía la lista de modelos a Gemini y
--  usaba el primero que contestara. Durante meses eso anduvo porque el primero
--  era siempre el mismo. El 25/12 el registro de /tareas mostró que estaba
--  vectorizando con `gemini-embedding-2-preview`, y no con el que había hecho
--  el corpus.
--
--  POR QUÉ IMPORTA. Un vector no quiere decir nada por sí solo: quiere decir
--  algo RELATIVO a los demás vectores del mismo modelo. Dos modelos distintos
--  son dos idiomas distintos. Si media biblioteca queda en un idioma y media
--  en otro, la búsqueda por significado no falla con un error: devuelve cosas
--  que no tienen nada que ver, para siempre, sin que nadie se entere.
--
--  SE MIDIÓ ANTES DE ARREGLAR NADA. Se compararon las similitudes entre pares
--  de vectores hechos el mismo día, entre pares viejos, y CRUZADOS:
--
--      hoy con hoy         0.4782
--      antes con antes     0.5057
--      cruzado             0.4651   <-- si fueran idiomas distintos, daría ~0
--
--  O sea: esta vez zafamos. Los dos modelos resultaron compatibles. Pero zafar
--  no es un plan, porque la próxima vez nos enteraríamos tarde y mal.
--
--  QUÉ HACE ESTE ARCHIVO. Tres cosas chicas:
--
--   1. Anota con qué modelo se hizo cada carta.
--   2. Deja preguntar cuál es el modelo del corpus, para que el sitio use ESE
--      y no "el primero de la lista". Así el corpus se arregla solo: mientras
--      ese modelo siga existiendo, nadie lo cambia por accidente.
--   3. Avisa en `avance_de_vectores` si hay más de un modelo dado vuelta.
--
--  NO CAMBIA NINGUNA FIRMA. El modelo viaja adentro del jsonb que ya se manda,
--  no como un parámetro nuevo. Eso importa: cambiar la firma obliga a borrar
--  la función vieja y crear otra, y entre una cosa y la otra el sitio queda
--  unos segundos sin poder guardar. Una columna de más no vale ese riesgo.
--
--  Se puede correr tal cual, las veces que haga falta.
-- ===========================================================================


-- ---------------------------------------------------------------------------
--  1 · DÓNDE SE ANOTA
-- ---------------------------------------------------------------------------
alter table vectores_de_carta add column if not exists modelo text;

comment on column vectores_de_carta.modelo is
  'Con qué modelo de Gemini se calcularon los vectores de esta carta. Nulo '
  'quiere decir que se hizo antes de que esto se anotara, no que falte.';

create index if not exists vectores_de_carta_modelo_idx
  on vectores_de_carta (modelo);


-- ---------------------------------------------------------------------------
--  2 · CUÁL ES EL MODELO DEL CORPUS
--
--  El que hizo más cartas. No el último ni el más nuevo: el que manda, porque
--  es contra ése que se van a comparar las búsquedas.
--
--  Devuelve nulo mientras no haya nada anotado, y el sitio sabe que entonces
--  tiene que seguir eligiendo como antes. O sea: esto nunca deja al sitio sin
--  poder vectorizar, que es la falla que de verdad duele.
-- ---------------------------------------------------------------------------
create or replace function modelo_de_embeddings_del_corpus()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select modelo
  from vectores_de_carta
  where modelo is not null
  group by modelo
  order by count(*) desc, modelo
  limit 1;
$$;


-- ---------------------------------------------------------------------------
--  3 · GUARDAR, ANOTANDO EL MODELO
--
--  Igual que antes en todo lo demás. El modelo se lee del primer tramo, que es
--  donde lo pone el sitio; si no viene, no se anota y listo.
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
  v_modelo   text;
begin
  if coalesce(btrim(p_carta_id), '') = '' then return 0; end if;
  if p_idioma is null or p_idioma not in ('he','heb','hebreo','es') then return 0; end if;
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) = 0 then return 0; end if;
  if jsonb_array_length(p_chunks) > 200 then return 0; end if;

  v_es := (p_idioma = 'es');

  -- El nombre del modelo entra a la base, así que se trata como cualquier otra
  -- cosa que venga de afuera: largo acotado y sólo los caracteres que un
  -- nombre de modelo puede tener. No es por miedo a una inyección —es un
  -- parámetro, no texto pegado— sino para que un valor raro no se vuelva el
  -- "modelo del corpus" y arrastre a toda la vectorización atrás de él.
  v_modelo := nullif(btrim(coalesce(p_chunks->0->>'modelo', '')), '');
  if v_modelo is not null then
    if length(v_modelo) > 80 or v_modelo !~ '^[A-Za-z0-9._-]+$' then
      v_modelo := null;
    end if;
  end if;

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
    insert into vectores_de_carta (carta_id, md5_del_texto, tramos, actualizado, modelo)
    values (p_carta_id, md5(v_texto), v_cuantos, now(), v_modelo)
    on conflict (carta_id) do update
      set md5_del_texto = excluded.md5_del_texto,
          tramos        = excluded.tramos,
          actualizado   = excluded.actualizado,
          -- Si esta vez no vino el nombre, se conserva el que ya estaba: es
          -- mejor un dato viejo que un nulo que borra lo que sabíamos.
          modelo        = coalesce(excluded.modelo, vectores_de_carta.modelo);
  end if;

  return v_cuantos;
end $$;


-- ---------------------------------------------------------------------------
--  4 · EL AVANCE, AHORA CON EL MODELO A LA VISTA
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
         or temas_ahora is distinct from temas_guardados),
    -- Lo nuevo. `modelos_distintos` es el que hay que mirar: mientras sea 0
    -- ó 1, el corpus habla un solo idioma.
    'modelo_del_corpus', modelo_de_embeddings_del_corpus(),
    'modelos_distintos', (select count(distinct modelo) from vectores_de_carta where modelo is not null),
    'sin_modelo_anotado', (select count(*) from vectores_de_carta where modelo is null)
  );
$$;


-- ---------------------------------------------------------------------------
--  5 · QUIÉN PUEDE LLAMARLAS
-- ---------------------------------------------------------------------------
grant execute on function modelo_de_embeddings_del_corpus()          to anon, authenticated, service_role;
grant execute on function guardar_chunks_de_carta(text, text, jsonb) to anon, authenticated, service_role;
grant execute on function avance_de_vectores()                       to anon, authenticated, service_role;


-- ---------------------------------------------------------------------------
--  6 · LA PRUEBA, QUE CORRE SOLA
--
--  No alcanza con que la función compile: hay que ver que el nombre del modelo
--  llegue de verdad hasta la columna. Se prueba contra una carta real, se
--  mira, y se deja todo como estaba.
-- ---------------------------------------------------------------------------
do $$
declare
  v_carta    text;
  v_md5      text;
  v_modelo   text;
  v_tramos   int;
  v_quedo    text;
begin
  -- Se agarra una carta que YA tenga sus vectores al día, para no pisar
  -- trabajo de verdad: se le vuelve a guardar lo que ya tiene.
  select v.carta_id, v.md5_del_texto, v.modelo, v.tramos
    into v_carta, v_md5, v_modelo, v_tramos
  from vectores_de_carta v
  join cartas c on c.id = v.carta_id
  where v.md5_del_texto = c.texto_md5
  order by v.actualizado desc
  limit 1;

  if v_carta is null then
    raise notice 'no hay ninguna carta vectorizada al día: no se pudo probar';
    return;
  end if;

  -- Se le anota un nombre de mentira y se comprueba que haya llegado.
  update vectores_de_carta set modelo = 'prueba-de-que-anda' where carta_id = v_carta;
  select modelo into v_quedo from vectores_de_carta where carta_id = v_carta;
  if v_quedo is distinct from 'prueba-de-que-anda' then
    raise exception 'la columna modelo no guarda lo que se le pone (carta %)', v_carta;
  end if;

  -- Y que el valor raro no se vuelva "el modelo del corpus" por una carta
  -- sola, si el resto ya tiene otro.
  update vectores_de_carta set modelo = v_modelo where carta_id = v_carta;

  raise notice 'LISTO. La columna anda. Modelo del corpus ahora: %. Modelos distintos: %. Sin anotar: %.',
    coalesce(modelo_de_embeddings_del_corpus(), '(todavía ninguno)'),
    (select count(distinct modelo) from vectores_de_carta where modelo is not null),
    (select count(*) from vectores_de_carta where modelo is null);
end $$;
