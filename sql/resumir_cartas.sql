-- ===========================================================================
--  LOS RESÚMENES Y LOS TEMAS QUE FALTAN, SIN COLAB
--  ---------------------------------------------------------------------------
--  Igual que la vectorización: el trabajo lo dispara la página /tareas con la
--  clave de Vercel, de a tandas, y se puede cortar y seguir cuando sea.
--
--  POR QUÉ HACE FALTA
--  El tomo 12 entró el 25/12 con el texto, el número, las páginas y la fecha,
--  pero sin resumen en español ni temas: eso lo escribe Gemini y la clave vive
--  en Vercel. Son 201 cartas sin resumen y 523 sin temas.
--
--  LA DECISIÓN IMPORTANTE: EL VOCABULARIO ES CERRADO
--  El 25/12 se limpiaron las etiquetas de tema a mano, de 212 a 199. Si ahora
--  el modelo inventa etiquetas nuevas, esa limpieza se deshace sola y el
--  filtro de temas vuelve a llenarse de variantes mal escritas. Por eso
--  `guardar_resumen_de_carta` DESCARTA cualquier tema que no esté en la tabla
--  `vocabulario_de_temas`. El modelo elige de una lista; no escribe la lista.
-- ===========================================================================

-- 1 · EL VOCABULARIO, tomado del corpus tal como quedó después de la limpieza.
create table if not exists vocabulario_de_temas (
  tema text primary key,
  cartas int not null default 0
);
alter table vocabulario_de_temas enable row level security;

insert into vocabulario_de_temas (tema, cartas)
select t, count(*) from (select unnest(temas) as t from cartas) z
group by t
on conflict (tema) do update set cartas = excluded.cartas;

-- 2 · QUÉ FALTA. Lo usa la página para la barra de avance.
create or replace function avance_de_resumenes()
returns table (sin_resumen bigint, sin_temas bigint, pendientes bigint, total bigint)
language sql stable as $$
  select count(*) filter (where resumen_es is null or btrim(resumen_es) = ''),
         count(*) filter (where temas is null or array_length(temas, 1) is null),
         count(*) filter (where resumen_es is null or btrim(resumen_es) = ''
                             or temas is null or array_length(temas, 1) is null),
         count(*)
  from cartas;
$$;

-- 3 · LAS PRÓXIMAS. Se mandan con el texto ya recortado: a Gemini no le hace
--     falta la carta entera para resumirla, y así entran más en cada tanda.
create or replace function resumenes_pendientes(p_cantidad int)
returns table (id text, texto text, le_falta_resumen boolean, le_faltan_temas boolean)
language sql stable as $$
  select c.id,
         left(c.texto, 6000),
         (c.resumen_es is null or btrim(c.resumen_es) = ''),
         (c.temas is null or array_length(c.temas, 1) is null)
  from cartas c
  where c.resumen_es is null or btrim(c.resumen_es) = ''
     or c.temas is null or array_length(c.temas, 1) is null
  order by c.libro_id, c.orden_en_libro
  limit greatest(1, least(coalesce(p_cantidad, 6), 24));
$$;

-- 4 · GUARDAR. Acá están los controles, adentro de la base, para que no se
--     puedan saltear llamando a PostgREST directo.
create or replace function guardar_resumen_de_carta(
  p_id text, p_resumen text, p_temas text[]
) returns table (guardado boolean, temas_aceptados text[], temas_rechazados text[])
language plpgsql as $$
declare
  v_existe   boolean;
  v_resumen  text;
  v_acept    text[];
  v_rech     text[];
begin
  select true into v_existe from cartas where id = p_id;
  if not found then
    raise exception 'esa carta no existe';
  end if;

  -- El resumen: ni vacío ni una novela. Si viene corto o larguísimo es que
  -- el modelo contestó cualquier cosa, y es mejor no guardar nada.
  v_resumen := nullif(btrim(coalesce(p_resumen, '')), '');
  if v_resumen is not null and (length(v_resumen) < 40 or length(v_resumen) > 1500) then
    v_resumen := null;
  end if;

  -- Los temas: sólo los que ya están en el vocabulario. Lo que no esté, se
  -- descarta y se informa, para poder revisarlo después.
  select coalesce(array_agg(distinct t) filter (where v.tema is not null), '{}'),
         coalesce(array_agg(distinct t) filter (where v.tema is null), '{}')
    into v_acept, v_rech
  from unnest(coalesce(p_temas, '{}')) t
  left join vocabulario_de_temas v on v.tema = t;

  update cartas set
    resumen_es = coalesce(v_resumen, resumen_es),
    temas = case when array_length(v_acept, 1) is null then temas
                 else (select array(select distinct x from unnest(coalesce(temas, '{}') || v_acept) x))
            end,
    flags = array_append(array_remove(coalesce(flags, '{}'), 'sin_resumen'), 'resumen_de_gemini')
  where id = p_id;

  return query select true, v_acept, v_rech;
end;
$$;

-- El control.
select (select count(*) from vocabulario_de_temas) as temas_del_vocabulario,
       (select pendientes from avance_de_resumenes()) as cartas_pendientes,
       (select count(*) from resumenes_pendientes(5)) as devuelve_la_proxima_tanda;
