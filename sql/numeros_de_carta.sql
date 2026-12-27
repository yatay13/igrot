-- ===========================================================================
--  LOS NÚMEROS DE CARTA: 1.598 recuperados de la propia serie (27/12/2026)
--
--  Igrot Kodesh numera las cartas de CORRIDO en toda la colección, no por
--  tomo: el tomo 1 va de la 1 a la 168, el 2 de la 169 a la 405, el 26
--  termina en la 9.981. Esa numeración es la clave del arreglo.
--
--  ---------------------------------------------------------------------
--  LA PREMISA, MEDIDA ANTES DE TOCAR NADA
--
--  Dentro de cada tomo el número crece siempre con el orden de la carta:
--      5.999 pares consecutivos, 0 que no crecen, 0 números repetidos.
--
--  Con eso, un hueco queda FORZADO por aritmética: si entre la carta número
--  A y la número B hay k cartas sin número, y B - A - 1 = k, entonces esas k
--  cartas son A+1, A+2 ... B-1. No hay otra posibilidad. No se adivina nada.
--
--  Censo de los 1.840 huecos (4.579 cartas sin número):
--     1.067 huecos EXACTOS (B-A-1 = k) ........ 1.782 cartas  <- se llenan
--       382 huecos donde sobran números ....... 1.279 cartas
--       363 huecos IMPOSIBLES (más cartas que números) . 1.197 cartas
--        13 al principio de un tomo ............. 250 cartas
--        15 al final .............................. 71 cartas
--
--  ---------------------------------------------------------------------
--  LA CONFIRMACIÓN INDEPENDIENTE
--
--  En el libro, el número va impreso arriba de cada carta, y a veces el OCR
--  lo agarró aunque el extractor no lo haya guardado. Así que se escribió
--  numero_hebreo(n), que arma el numeral hebreo (ב'קנב = 2152, ה'נח = 5058),
--  y se comparó con el arranque del texto.
--
--  La función se validó primero contra los 6.539 números que YA estaban
--  guardados: reproduce 6.448 (98,6%). Los 91 que no son ruido del dato
--  guardado (la palabra «על» tomada por 100, un iud de más por el apóstrofo:
--  ד'קע escrito דיקע).
--
--  Y después, sobre los 1.782 deducidos:
--       228 cartas ARRANCAN con el numeral deducido, exacto
--        11 arrancan con el del vecino (ver abajo)
--         2 con uno al azar (n-10), que es el nivel de ruido
--
--  228 contra 2 de ruido no es casualidad. Y los 11 «contradictorios» se
--  explican solos: en uno de ellos el hueco es de UNA carta entre 7.349 y
--  7.351, o sea que forzosamente es 7.350, y el texto arranca con 7.349.
--  Es el número de la carta ANTERIOR, que la maquetación del libro imprime
--  al pie. Igual, por las dudas, esos 11 huecos enteros quedaron sin llenar.
--
--  ---------------------------------------------------------------------
--  EL ERROR QUE APARECIÓ DESPUÉS, Y POR QUÉ SE DESHIZO PARTE
--
--  Al controlar contra la serie global apareció algo que el control de
--  adentro del tomo no puede ver: en los tomos 5, 17 y 18 hay tiras enteras
--  de cartas cuyo número es IMPOSIBLE, porque es menor que el máximo del
--  tomo anterior. El tomo 5 arranca con 35, 36, 37... cuando el tomo 4 ya
--  llega a 1215.
--
--  La causa es el MILLAR PERDIDO: el libro escribe א'קמב (1142) y el
--  extractor guardó קמב (142), tirando el א'. Son 306 cartas.
--
--  Como esas tiras son coherentes entre ellas, el método de los huecos las
--  usó de ancla y les deducio números igual de bajos: 162 cartas. ESAS 162
--  SE DESHICIERON (se les volvió a poner el número en blanco) y las 306
--  originales quedaron marcadas con la bandera millar_perdido_sospechoso.
--  No se arreglaron porque el millar exacto no se puede determinar: el texto
--  no trae el numeral completo en ninguna de ellas.
--
--  Lo mismo pasa en los tomos 27 al 32, que están en los 10.000 y guardaron
--  sólo el resto. El tomo 27 sí se pudo arreglar, porque 14 de sus 20
--  números guardados traen el prefijo י' escrito (י'א, י'ב, י'ג), y los
--  otros 6 están intercalados entre ellos (י'ג, יד, י'ה), o sea que a יד
--  sólo le falta el prefijo. Se les sumó 10.000 a las 20: el tomo pasó a ir
--  de 10.001 a 10.042, que engancha con el tomo 26 (termina en 9.981).
--  Los tomos 28 al 32 no tienen ni un prefijo escrito, así que no se tocan.
--
--  ---------------------------------------------------------------------
--  RESULTADO
--     Con número en tomos impresos:  6.031 -> 7.629
--     Sin número:                    4.579 -> 2.981
--     Marcadas numero_deducido_por_la_serie: 1.598
--     Marcadas millar_perdido_sospechoso:      306
--     Sigue creciendo siempre y sin repetidos: 0 violaciones
--
--  Respaldos: respaldo_numeros_2026_12_27 y respaldo_numeros_tomo27_2026_12_27.
--  El detalle de cada deducción (anclas, hueco, si el texto la confirma) en
--  numeros_deducidos_2026_12_27.
--
--  ---------------------------------------------------------------------
--  REGALO APARTE: UN DETECTOR NUEVO DE CARTAS PARTIDAS
--
--  Los 363 huecos IMPOSIBLES —donde hay más cartas que números disponibles—
--  no se pueden llenar, pero dicen algo: ahí sobran registros. O una carta
--  quedó partida en dos, o hay material del editor sin número en el medio.
--
--  Sacando los tomos 27 al 32 (que tienen el millar perdido y no cuentan),
--  sobran unos 390 registros, y se concentran justo donde el otro método
--  —el de las cartas que no abren con ב"ה— ya había marcado problemas:
--  tomos 14 (53), 19 (36), 5 (33), 13 (33), 15 (29), 16 (29), 18 (23).
--  Dos métodos independientes señalando los mismos tomos.
-- ===========================================================================

-- La función que arma el numeral hebreo de un número de carta.
create or replace function numero_hebreo(n int) returns text language plpgsql immutable as $$
declare cientos text[] := array['', chr(1511), chr(1512), chr(1513), chr(1514),
    chr(1514)||chr(1511), chr(1514)||chr(1512), chr(1514)||chr(1513),
    chr(1514)||chr(1514), chr(1514)||chr(1514)||chr(1511)];
  decenas  text[] := array['', chr(1497), chr(1499), chr(1500), chr(1502), chr(1504),
    chr(1505), chr(1506), chr(1508), chr(1510)];
  unidades text[] := array['', chr(1488), chr(1489), chr(1490), chr(1491), chr(1492),
    chr(1493), chr(1494), chr(1495), chr(1496)];
  m int; r text; resto int; dosdig int;
begin
  if n is null or n < 1 then return null; end if;
  m := n / 1000; resto := n % 1000; dosdig := resto % 100;
  -- 15 y 16 se escriben טו y טז, nunca יה ni יו
  if dosdig = 15 then r := cientos[(resto/100)+1] || chr(1496)||chr(1493);
  elsif dosdig = 16 then r := cientos[(resto/100)+1] || chr(1496)||chr(1494);
  else r := cientos[(resto/100)+1] || decenas[(dosdig/10)+1] || unidades[(resto%10)+1];
  end if;
  if m = 0 then return r; end if;
  return unidades[m+1] || chr(39) || r;   -- ב'קנב
end $$;

-- Para comparar numerales sin pelear con comillas ni letras finales.
create or replace function numeral_normalizado(t text) returns text language sql immutable as $$
  select translate(replace(replace(replace(t, chr(34), ''), chr(39), ''), ' ', ''),
                   chr(1498)||chr(1501)||chr(1503)||chr(1507)||chr(1509),
                   chr(1499)||chr(1502)||chr(1504)||chr(1508)||chr(1510))
$$;

-- El control que hay que correr después de cualquier cambio de números:
select 'crece siempre dentro del tomo (0 = bien)' as que, count(*)::text as dato
from (select libro_id, numero_carta_valor v,
             lag(numero_carta_valor) over (partition by libro_id order by orden_en_libro) a
      from cartas where libro_id <> 'igrot_90' and numero_carta_valor is not null) z
where a is not null and v <= a
union all
select 'numeros repetidos dentro de un tomo (0 = bien)', count(*)::text
from (select libro_id, numero_carta_valor from cartas
      where libro_id <> 'igrot_90' and numero_carta_valor is not null
      group by 1,2 having count(*) > 1) z;
