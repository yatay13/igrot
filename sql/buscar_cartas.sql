-- ===========================================================================
--  buscar_cartas — LA FUNCIÓN DE BÚSQUEDA, TAL COMO ESTÁ VIVA EN SUPABASE
-- ===========================================================================
--
--  POR QUÉ EXISTE ESTE ARCHIVO
--  --------------------------
--  Hasta el 24/12/2026 esta función NO estaba en el repositorio. Vivía en un
--  solo lugar del mundo: adentro de la base de datos. Lo verifiqué buscando la
--  palabra `materialized` en toda la carpeta `sql/` y no aparecía ni una vez.
--
--  Eso era el riesgo más grande que tenía el proyecto. El arreglo del 23/11
--  —la palabra `materialized` en la línea `cercanos as materialized (`— es lo
--  que llevó la búsqueda de 19,5 segundos a 1,6. Si alguna vez había que
--  reconstruir la base desde los archivos del repositorio (una migración, un
--  proyecto nuevo, un respaldo restaurado), la función se iba a recrear SIN esa
--  palabra y el problema de los 19 segundos volvía, sin aviso y sin que
--  quedara registro de por qué.
--
--  Ahora está guardada. El texto de abajo se leyó de la base con
--  `pg_get_functiondef` el 24/12/2026 y no se tocó una sola línea: es
--  exactamente lo que está corriendo. La explicación de qué hace `materialized`
--  y por qué hacía falta está adentro, en el comentario de la línea 121.
--
--  CÓMO SE USA
--  -----------
--  Se pega entero en el editor SQL de Supabase y se ejecuta. `CREATE OR
--  REPLACE` reemplaza la función que haya, así que es seguro correrlo aunque
--  ya exista.
--
--  SI ALGÚN DÍA SE CAMBIA LA FUNCIÓN EN LA BASE, HAY QUE ACTUALIZAR ESTE
--  ARCHIVO. Si no, vuelve a pasar lo mismo que pasó con `materialized`.
--
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.buscar_cartas(consulta_embedding vector DEFAULT NULL::vector, consulta_texto text DEFAULT NULL::text, filtro_libro text DEFAULT NULL::text, filtro_anio_desde integer DEFAULT NULL::integer, filtro_anio_hasta integer DEFAULT NULL::integer, filtro_festividad text DEFAULT NULL::text, filtro_tema text DEFAULT NULL::text, limite integer DEFAULT 20, desplazamiento integer DEFAULT 0)
 RETURNS TABLE(id text, libro_id text, numero_carta text, pagina_inicio integer, fecha_gregoriana date, anio_gregoriano integer, festividades text[], temas text[], destinatario text, resumen_es text, texto text, puntaje double precision, total_coincidencias bigint)
 LANGUAGE sql
 STABLE
AS $function$
with
-- las dos maneras de leer lo que escribió la persona. websearch_to_tsquery no
-- se enoja con nada —ni con comillas sueltas ni con signos raros—, que es lo
-- que corresponde para algo que viene de una caja de texto.
consulta as (
    select plainto_tsquery('simple', consulta_texto) as q_he,
           websearch_to_tsquery('espanol_sin_acentos', consulta_texto) as q_es
),

-- NUEVO (20/10). El filtro de festividad viene con el grupo pegado atrás:
--
--     'Pésaj — fechadas'       -> modo 'f'
--     'Pésaj — la mencionan'   -> modo 'm'
--     'Pésaj'                  -> modo 'a' (las dos cosas, como hasta hoy)
--
-- El corte se hace con el sufijo COMPLETO y con `length()` del propio
-- sufijo, no contando letras a mano: contar a mano una raya larga que ocupa
-- un carácter y tres bytes es exactamente la clase de error que no se ve
-- hasta que un filtro devuelve cero.
--
-- El modo 'a' no es sólo compatibilidad con links viejos: es lo que hace
-- que, mientras el sitio todavía tenga guardada la lista de antes, el
-- filtro siga andando.
fiesta as (
    select
      case
        when filtro_festividad like '% — fechadas'
          then left(filtro_festividad,
                    length(filtro_festividad) - length(' — fechadas'))
        when filtro_festividad like '% — la mencionan'
          then left(filtro_festividad,
                    length(filtro_festividad) - length(' — la mencionan'))
        else filtro_festividad
      end as nombre,
      case
        when filtro_festividad like '% — fechadas'     then 'f'
        when filtro_festividad like '% — la mencionan' then 'm'
        else 'a'
      end as modo
),

candidatas as (
    select c.id
    from cartas c
    where (filtro_libro      is null or c.libro_id = filtro_libro)
      and (filtro_anio_desde is null or c.anio_gregoriano >= filtro_anio_desde)
      and (filtro_anio_hasta is null or c.anio_gregoriano <= filtro_anio_hasta)
      -- EL ARREGLO DE ANTES, QUE SIGUE ADENTRO. Hasta octubre acá decía
      -- `= any(c.festividades)` y nada más, así que una carta que HABLA de
      -- Pésaj sin estar fechada en Pésaj no entraba nunca. Las dos columnas
      -- se siguen mirando; lo que cambia es que ahora se puede pedir una
      -- sola.
      and (filtro_festividad is null
           or ((select modo from fiesta) = 'f'
               and (select nombre from fiesta)
                   = any(coalesce(c.festividades, '{}')))
           or ((select modo from fiesta) = 'm'
               and (select nombre from fiesta)
                   = any(coalesce(c.festividades_mencionadas, '{}'))
               and not ((select nombre from fiesta)
                   = any(coalesce(c.festividades, '{}'))))
           or ((select modo from fiesta) = 'a'
               and ((select nombre from fiesta)
                    = any(coalesce(c.festividades, '{}'))
                 or (select nombre from fiesta)
                    = any(coalesce(c.festividades_mencionadas, '{}')))))
      and (filtro_tema       is null or filtro_tema = any(c.temas))
),

-- EL ARREGLO. Esta parte tardaba 15,7 segundos y hacía que toda la búsqueda
-- se cortara por tiempo. Ahora son milisegundos, y el cambio es de FORMA, no
-- de contenido: devuelve lo mismo, pedido de otra manera.
--
-- ANTES estaba escrito así:
--
--     select ch.carta_id, row_number() over (order by min(ch.embedding <=> q))
--       from chunks ch join candidatas cd on cd.id = ch.carta_id
--      group by ch.carta_id
--      order by min(ch.embedding <=> q)
--
-- El problema es `order by min(...)`: cuando el orden se calcula sobre un
-- resultado AGRUPADO, Postgres no puede usar el índice vectorial. Lo comprobé
-- mirando el plan de ejecución con 19.178 vectores de 1536 dimensiones: con
-- índice y sin índice daba lo mismo, `Seq Scan`, porque leía la tabla entera
-- —364 MB— en cada búsqueda. El índice `chunks_embedding_idx` ya existía en tu
-- base y no servía para nada.
--
-- AHORA son dos pasos:
--
--   1. `cercanos` pide los N vectores más parecidos, sin agrupar y sin filtrar.
--      Ésa es la forma que el índice sí sabe resolver: en vez de leer 364 MB,
--      baja por el índice y toca unos cientos de filas.
--   2. recién después se agrupa por carta y se aplican los filtros.
--
-- POR QUÉ EL FILTRO VA DESPUÉS Y NO ADENTRO. Lo probé de las dos maneras. Si
-- el filtro va adentro del `where` de `cercanos`, con un filtro ANCHO el
-- índice se usa, pero con un filtro ANGOSTO —que es el caso que más importa—
-- Postgres decide que le conviene recorrer todo y vuelve a los 15 segundos. Es
-- una decisión del planificador y no hay manera de forzarla desde la consulta.
-- Dejando el filtro afuera, el índice se usa SIEMPRE.
--
-- LO QUE ESTO CUESTA, dicho antes y no después: al filtrar después, la
-- búsqueda por significado mira los N más parecidos de TODO el corpus y recién
-- ahí descarta los que no pasan el filtro. Si filtrás por un tomo chico, de
-- esos N pueden quedar pocos. No quedás sin resultados —la búsqueda por
-- palabras exactas sigue entera y es la que más aporta cuando hay filtros—,
-- pero la parte semántica aporta menos.
--
-- ⚠️ Y AHORA ESTO PESA UN POCO MÁS. Al partir el filtro en dos, «Pésaj —
-- fechadas» es un filtro mucho más angosto que «Pésaj»: de 1.257 cartas pasa
-- a 110. Con una consulta escrita, de los 1.000 vectores más parecidos van a
-- sobrevivir menos. La búsqueda por palabras no cambia y sigue siendo la que
-- más aporta con filtros puestos. Si se nota, se sube el 1.000.
--
-- ---------------------------------------------------------------------------
--  `materialized` (23/11). LA PALABRA QUE FALTABA, Y POR QUÉ.
--
--  Todo lo de arriba estaba bien pensado y mal cumplido. El registro de
--  Postgres guardó la consulta del sitio tardando 19.484 ms con este plan:
--
--      ->  Nested Loop
--            ->  CTE Scan on candidatas  (rows=1)      <-- cree que hay 1
--            ->  Limit (rows=1000)
--                  ->  Index Scan using chunks_embedding_idx
--
--  `candidatas` devuelve 13.613 filas y Postgres estimaba UNA. Con esa
--  estimación la puso del lado de afuera de un bucle y ejecutó la búsqueda
--  vectorial **una vez por cada carta**: trece mil seiscientas búsquedas en
--  el índice para resolver una sola consulta.
--
--  Estima mal sólo cuando llama PostgREST, porque entonces los filtros son
--  columnas que salen de un `json_to_record` y no tienen estadísticas. Desde
--  la consola, con parámetros, estimaba bien y el plan era otro. Por eso
--  medir desde la consola daba milisegundos mientras el sitio tardaba veinte
--  segundos: eran dos planes distintos.
--
--  `materialized` obliga a que esta subconsulta se calcule UNA vez, aparte,
--  antes de unirse con nada. Deja de estar a merced de la estimación.
--
--  No cambia ninguna condición, ni el orden, ni el límite: las mismas
--  cartas, en el mismo orden. Lo único que cambia es cuántas veces se
--  ejecuta la parte cara: de 13.613 a 1.
-- ---------------------------------------------------------------------------
cercanos as materialized (
    select ch.carta_id,
           ch.embedding <=> consulta_embedding as distancia
    from chunks ch
    where consulta_embedding is not null
    order by ch.embedding <=> consulta_embedding
    limit 1000
),

semantico as (
    select ce.carta_id,
           row_number() over (order by min(ce.distancia)) as puesto
    from cercanos ce
    join candidatas cd on cd.id = ce.carta_id
    group by ce.carta_id
    order by min(ce.distancia)
    limit (limite + desplazamiento) * 5
),

-- el hebreo original
textual_he as (
    select c.id as carta_id,
           row_number() over (
               order by ts_rank(c.texto_tsv, (select q_he from consulta)) desc
           ) as puesto
    from cartas c
    join candidatas cd on cd.id = c.id
    where consulta_texto is not null
      and c.texto_tsv @@ (select q_he from consulta)
    limit (limite + desplazamiento) * 5
),

-- el resumen en español, el destinatario, el lugar, los temas
textual_es as (
    select c.id as carta_id,
           row_number() over (
               order by ts_rank(c.busqueda_es, (select q_es from consulta)) desc
           ) as puesto
    from cartas c
    join candidatas cd on cd.id = c.id
    where consulta_texto is not null
      and c.busqueda_es @@ (select q_es from consulta)
    limit (limite + desplazamiento) * 5
),

-- Fusión por puesto recíproco: cada fuente aporta 1/(60+puesto), y una carta
-- que aparece en dos fuentes suma los dos aportes y queda arriba. El 60 es la
-- constante de siempre: amortigua la diferencia entre el primer puesto y el
-- segundo, que si no se lleva todo.
fusion as (
    select carta_id, sum(aporte) as puntaje
    from (
        select carta_id, 1.0 / (60 + puesto) as aporte from semantico
        union all
        select carta_id, 1.0 / (60 + puesto) from textual_he
        union all
        select carta_id, 1.0 / (60 + puesto) from textual_es
    ) aportes
    group by carta_id
),

-- El total de verdad. Las dos ramas de texto se cuentan exactas, porque el
-- índice lo hace barato. La semántica es por definición un "los N más
-- parecidos", así que de ahí se suman las que trajo y que el texto no tenía.
coincidencias as (
    select count(*) as n
    from (
        select c.id
        from cartas c
        join candidatas cd on cd.id = c.id
        where consulta_texto is not null
          and (c.texto_tsv @@ (select q_he from consulta)
               or c.busqueda_es @@ (select q_es from consulta))
        union
        select carta_id from semantico
    ) todas
),

cuantas_filtradas as (select count(*) as n from candidatas)

-- HAY consulta: ranking fusionado y total de coincidencias
(
select c.id, c.libro_id, c.numero_carta, c.pagina_inicio,
       c.fecha_gregoriana, c.anio_gregoriano,
       -- las dos columnas juntas, para que la ficha muestre la festividad por
       -- la que se filtró y no un casillero vacío
       (select coalesce(array_agg(distinct f), '{}')
          from unnest(coalesce(c.festividades, '{}')
                      || coalesce(c.festividades_mencionadas, '{}')) as f
         where f is not null and f <> '') as festividades,
       c.temas, c.destinatario, c.resumen_es, c.texto,
       f.puntaje,
       (select n from coincidencias) as total_coincidencias
from fusion f
join cartas c on c.id = f.carta_id
where consulta_embedding is not null or consulta_texto is not null
order by f.puntaje desc, c.fecha_gregoriana nulls last, c.id
limit limite offset desplazamiento
)

union all

-- NO hay consulta: se hojea por filtros, en orden cronológico, y ahí sí el
-- total es cuántas pasan los filtros, porque es lo que se está hojeando.
(
select c.id, c.libro_id, c.numero_carta, c.pagina_inicio,
       c.fecha_gregoriana, c.anio_gregoriano,
       (select coalesce(array_agg(distinct f), '{}')
          from unnest(coalesce(c.festividades, '{}')
                      || coalesce(c.festividades_mencionadas, '{}')) as f
         where f is not null and f <> '') as festividades,
       c.temas, c.destinatario, c.resumen_es, c.texto,
       0::float as puntaje,
       (select n from cuantas_filtradas) as total_coincidencias
from cartas c
join candidatas cd on cd.id = c.id
where consulta_embedding is null and consulta_texto is null
order by c.fecha_gregoriana nulls last, c.numero_carta_valor nulls last, c.id
limit limite offset desplazamiento
);
$function$
  