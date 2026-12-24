-- ===========================================================================
--  ARREGLAR LAS ETIQUETAS DE TEMA ROTAS
--  Aplicado en la base el 25/12/2026. Afectó 22 cartas.
--  El vocabulario de temas pasó de 212 etiquetas a 199.
-- ===========================================================================
--
--  QUÉ SE ENCONTRÓ
--  ---------------
--  Leyendo las 212 etiquetas una por una aparecieron tres clases de problema:
--
--  1. CARACTERES DE OTROS ALFABETOS, metidos por el OCR o por una conversión
--     de codificación. Son las más visibles y las que hacen dudar de todo el
--     resto cuando un lector las ve en el desplegable:
--
--       judíos en bэти rפואה   ← cirílico y hebreo mezclados en una frase
--       מבצע תפלין              ← la etiqueta entera en hebreo
--       escuelas für niñas      ← una palabra alemana en el medio
--       seminario למורות        ← la mitad en hebreo
--
--  2. ERRORES DE TIPEO que partieron en dos una etiqueta que ya existía:
--     `temilá` contra `tefilá` (1.063 cartas), `emec y consuelo` contra
--     `duelo y consuelo` (390), `educación de las hijos` contra
--     `educación de los hijos` (1.371).
--
--  3. LA MISMA IDEA CON OTRAS PALABRAS. La más llamativa:
--     `publicaciones y libros` tiene 1.455 cartas y `libros y publicaciones`
--     tiene 1. Las mismas palabras al revés.
--
--  EL CRITERIO
--  -----------
--  Cada etiqueta rota se unifica con una que YA EXISTE en el corpus, no con
--  una inventada. Las tres únicas que se crean —`seminario de maestras`,
--  `taharat hamishpajá` y `Agudat Jasidei Jabad`— son porque no había ninguna
--  equivalente y la alternativa era dejarlas mal escritas.
--
--  Lo que NO se tocó, a propósito: `Yud Bet Kislev` (3 cartas),
--  `Yud Bet Shevat` (1) y `Tishá B'Av` (1). Son fechas y deberían estar en la
--  columna de festividades, no en la de temas, pero ninguna coincide con un
--  nombre canónico de los que ya hay (`Iud-Tet Kislev` es el 19 de Kislev,
--  no el 12), y decidir a qué fecha se refiere cada una exige leer la carta
--  en hebreo. Eso es una decisión de Ariel, no una corrección mecánica.
--
-- ===========================================================================

create temp table mapa(viejo text, nuevo text);

insert into mapa values
  ('escuelas für niñas',           'escuelas para niñas'),
  ('educación de las hijos',       'educación de los hijos'),
  ('educación de los niños',       'educación de los hijos'),
  ('seminario למורות',             'seminario de maestras'),
  ('judíos en bэти rפואה',         'salud'),
  ('מבצע תפלין',                   'tefilín'),
  ('temilá',                       'tefilá'),
  ('emec y consuelo',              'duelo y consuelo'),
  ('teharkat hamishpajá',          'taharat hamishpajá'),
  ('Agujat Jasidei Jabad',         'Agudat Jasidei Jabad'),
  ('libros y publicaciones',       'publicaciones y libros'),
  ('el Baal Shem Tov',             'Baal Shem Tov'),
  ('arrepentimiento',              'teshuvá'),
  ('kefar chabad',                 'Kfar Jabad'),
  ('campañas de Jabad (mivtzaim)', 'campañas de Jabad');

-- El respaldo va primero y siempre. Si algo sale mal, de acá se vuelve.
create table if not exists respaldo_temas_2026_12_25 (id text, temas text[]);

insert into respaldo_temas_2026_12_25
select id, temas from cartas
where temas && (select array_agg(viejo) from mapa);

-- `distinct` importa: si una carta ya tenía `teshuvá` y además
-- `arrepentimiento`, al unificarlas quedaría la misma etiqueta dos veces.
update cartas c
set temas = (select array_agg(distinct coalesce(m.nuevo, e) order by coalesce(m.nuevo, e))
             from unnest(c.temas) e
             left join mapa m on m.viejo = e)
where c.temas && (select array_agg(viejo) from mapa);

-- ---------------------------------------------------------------------------
--  'Rوش Hashaná' aparte: no es un tema sino una fecha, y además está escrita
--  con letras árabes. Sale de temas y se suma a las festividades mencionadas
--  con el nombre canónico, que sí existe (892 cartas lo usan).
-- ---------------------------------------------------------------------------

insert into respaldo_temas_2026_12_25
select id, temas from cartas where 'Rوش Hashaná' = any(temas);

update cartas
set temas = array_remove(temas, 'Rوش Hashaná'),
    festividades_mencionadas = (
      select array_agg(distinct e order by e)
      from unnest(coalesce(festividades_mencionadas, '{}') || array['Rosh Hashaná']) e)
where 'Rوش Hashaná' = any(temas);

-- El control: las dos primeras columnas tienen que dar 0.
select (select count(*) from (select unnest(temas) t from cartas) z
         where t in (select viejo from mapa))              as etiquetas_rotas_que_quedan,
       (select count(*) from (select unnest(temas) t from cartas) z
         where t = 'Rوش Hashaná')                          as la_fecha_en_arabe_que_queda,
       (select count(distinct t) from (select unnest(temas) t from cartas) z)
                                                           as etiquetas_totales;
