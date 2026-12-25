-- ===========================================================================
--  LOS AÑOS HEBREOS CON EL IUD DUPLICADO
--
--  POR QUÉ IMPORTA MÁS QUE OTROS ARTEFACTOS. Los años son exactamente donde
--  las traducciones inventaron fechas. La carta que decía «18 de Iyar, 5718»
--  cuando era 6 de Marjeshván de 5715 tenía el año escrito היתשטייו. Si el
--  texto dice el año bien, el modelo no tiene que adivinarlo.
--
--  DOS FAMILIAS, las dos con la misma prueba de control (igrot_90, el texto
--  digital limpio, donde la forma rota aparece CERO veces):
--
--  (1) IUD DUPLICADO con la gershayim correcta: תשיי"ד por תשי"ד.
--      No es una lectura alternativa: en la numeración hebrea el 20 se
--      escribe כ, nunca יי. תשיי"ד no es notación válida.
--
--        rota      veces   buena     veces   buena en limpio   ROTA EN LIMPIO
--        תשיי"ד     277    תשי"ד      639          232               0
--        תשיי"ז     225    תשי"ז      895          197               0
--        תשיי"ח     186    תשי"ח      681          235               0
--        תשיי"ט     129    תשי"ט      598          313               0
--        תשיי"ב      28    תשי"ב      622          137               0
--        תשיי"ג      16    תשי"ג      561          160               0
--
--  (2) EL AÑO ENTERO ROTO: היתשכייב por ה'תשכ"ב. Acá fallan las dos marcas,
--      el apóstrofo de los cinco mil (ה') y la gershayim ("). «היתש» no es
--      una palabra hebrea: sólo puede ser un año mal leído.
--
--  LO QUE NO SE TOCA, y conviene que quede escrito:
--
--    * La gershayim EN GENERAL. Se midió: las palabras más frecuentes con
--      doble iud son legítimas —זיין (4.353), חיים (3.025), אייר, צייט,
--      שייך— y abundan en el texto limpio. Un arreglo masivo convertiría
--      זיין en ז"ן y destruiría el texto. Sólo se tocan los años, que se
--      reconocen por empezar con תש.
--
--    * תשייג y תשייב (sin gershayim). Son AMBIGUOS: pueden ser תש"ג (5703)
--      o תשי"ג (5713). El corpus cubre los dos períodos y no hay manera de
--      elegir sin leer la carta. Se dejan como están.
-- ===========================================================================

begin;

create table if not exists respaldo_anios_2026_12_25 (
  id text primary key,
  texto_viejo text not null,
  guardado_en timestamptz not null default now()
);
alter table respaldo_anios_2026_12_25 enable row level security;

insert into respaldo_anios_2026_12_25 (id, texto_viejo)
select id, texto from cartas
where libro_id <> 'igrot_90'
  and (texto ~ (chr(1514)||chr(1513)||chr(1497)||chr(1497)||chr(34))
       or texto ~ (chr(1492)||chr(1497)||chr(1514)||chr(1513)||'['||chr(1488)||'-'||chr(1514)||']'||chr(1497)||chr(1497)||'['||chr(1488)||'-'||chr(1514)||']'))
on conflict (id) do nothing;

do $ctrl$
declare n int;
begin
  select count(*) into n from respaldo_anios_2026_12_25;
  if n = 0 then raise exception 'el respaldo quedó vacío: algo no cierra'; end if;
  raise notice 'respaldo: % cartas', n;
end $ctrl$;

-- (1) iud duplicado: תשיי"X  ->  תשי"X
update cartas set texto = replace(texto,
    chr(1514)||chr(1513)||chr(1497)||chr(1497)||chr(34),
    chr(1514)||chr(1513)||chr(1497)||chr(34))
where id in (select id from respaldo_anios_2026_12_25);

-- (2) el año entero: היתשX יי Y  ->  ה'תשX"Y
update cartas set texto = regexp_replace(texto,
    chr(1492)||chr(1497)||chr(1514)||chr(1513)||'(['||chr(1488)||'-'||chr(1514)||'])'
      ||chr(1497)||chr(1497)||'(['||chr(1488)||'-'||chr(1514)||'])',
    chr(1492)||chr(39)||chr(1514)||chr(1513)||'\1'||chr(34)||'\2', 'g')
where id in (select id from respaldo_anios_2026_12_25);

update cartas set n_palabras = array_length(regexp_split_to_array(trim(texto), '\s+'), 1)
where id in (select id from respaldo_anios_2026_12_25);

-- Control final: ninguna de las dos formas puede quedar fuera de igrot_90.
do $fin$
declare q1 int; q2 int;
begin
  select count(*) into q1 from cartas
   where libro_id <> 'igrot_90'
     and texto ~ (chr(1514)||chr(1513)||chr(1497)||chr(1497)||chr(34));
  select count(*) into q2 from cartas
   where libro_id <> 'igrot_90'
     and texto ~ (chr(1492)||chr(1497)||chr(1514)||chr(1513)||'['||chr(1488)||'-'||chr(1514)||']'||chr(1497)||chr(1497)||'['||chr(1488)||'-'||chr(1514)||']');
  if q1 > 0 or q2 > 0 then
    raise exception 'quedaron % con iud duplicado y % con el año entero roto', q1, q2;
  end if;
end $fin$;

select 'cartas tocadas' as que, count(*)::text as dato from respaldo_anios_2026_12_25
union all select 'pendientes de vectorizar ahora',
  (select count(*)::text from vectores_de_carta v join cartas c on c.id=v.carta_id
   where v.md5_del_texto is distinct from c.texto_md5)
union all select 'traducciones desactualizadas',
  (select count(*)::text from traducciones_desactualizadas());

commit;
