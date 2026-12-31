-- ===========================================================================
--  CERRAR LA ÚLTIMA PUERTA: LAS CUATRO FUNCIONES QUE ESCRIBEN
--
--  Versión: 2026-12-31 (eran tres; se sumó `anotar_suscripcion`).
--
--  ⚠️  NO CORRAS ESTE ARCHIVO TODAVÍA. Leé primero «CUÁNDO» más abajo.
--      Si lo corrés antes de tiempo, el sitio deja de poder guardar
--      traducciones, resúmenes y vectores.
--
--  ---------------------------------------------------------------------------
--  QUÉ PUERTA QUEDÓ ABIERTA
--
--  El 25/12 se le quitó a `anon` y a `authenticated` el permiso de escribir en
--  las 28 tablas, y está bien hecho. Pero quedaron cuatro funciones que pueden
--  ejecutar igual:
--
--      guardar_chunks_de_carta
--      guardar_resumen_de_carta
--      guardar_traduccion
--      anotar_suscripcion          ← se sumó el 31/12, ver abajo
--
--  Las cuatro son `security definer`: corren con los permisos del dueño y por
--  diseño se saltean todo lo que se revocó. Son así a propósito, porque es
--  con lo que el sitio escribe.
--
--  El problema es que la clave `anon` alcanza para llamarlas DIRECTO a
--  PostgREST, sin pasar por ninguna ruta del sitio y sin la CLAVE_DE_TAREAS.
--  Con eso, quien tuviera esa clave podría:
--
--    · reemplazar los vectores de cualquier carta por basura. El texto de
--      cada tramo se valida contra la carta, pero EL VECTOR NO: se puede
--      mandar el texto correcto con mil quinientos números inventados. La
--      búsqueda por significado se rompe de a una carta por vez y no se nota;
--    · reescribir el resumen en castellano de cualquier carta;
--    · Y LA PEOR, que apareció el 31/12 al releer esto: darse de alta como
--      suscripto. `anotar_suscripcion` es la función que decide quién puede
--      entrar al sitio cuando el cobro esté prendido. Nació después de que
--      se escribiera este archivo, así que no estaba en la lista: quien
--      tuviera la clave `anon` podría marcarse a sí mismo —o a cualquiera—
--      como al día y entrar gratis para siempre, sin pasar por Mercado Pago.
--      Es decir que el muro de pago tenía una puerta de servicio abierta
--      desde el día en que se subió. Por eso ahora son cuatro y no tres.
--
--  No es una falla del diseño de las funciones —los controles de adentro
--  están bien— sino de quién tiene permiso de llamarlas.
--
--  ---------------------------------------------------------------------------
--  CUÁNDO CORRER ESTE ARCHIVO
--
--  Recién después de estos tres pasos, y en este orden:
--
--   1 · En Vercel, Settings -> Environment Variables, crear
--       `SUPABASE_KEY_ESCRITURA` con la clave `service_role` del proyecto de
--       Supabase (Project Settings -> API Keys). Marcar Production.
--
--   2 · Deployments -> el primero -> los tres puntitos -> Redeploy.
--       Una variable nueva no hace nada hasta que se vuelve a desplegar.
--
--   3 · PROBAR QUE EL SITIO SIGUE ESCRIBIENDO, antes de revocar nada: abrir
--       una carta y pedir una traducción a un idioma que no tenga guardado.
--       Si se guarda, el sitio ya está escribiendo con la clave nueva.
--
--  Si el paso 3 falla, NO corras esto: revisá la variable primero. Mientras
--  `SUPABASE_KEY_ESCRITURA` no esté puesta, el sitio escribe con `anon`, y
--  revocarle el permiso lo deja sin poder guardar nada.
--
--  ---------------------------------------------------------------------------
--  CÓMO VOLVER ATRÁS
--
--  Si después de correr esto algo deja de guardarse, se deshace con una sola
--  orden, al final del archivo (está comentada).
-- ===========================================================================

-- ---------------------------------------------------------------------------
--  1 · EL AVISO, QUE NO SE PUEDE SALTEAR SIN LEERLO
--
--  Esto no puede comprobar lo que hay en Vercel desde la base. Lo que sí
--  puede es obligar a que alguien decida a propósito: borrá el renglón del
--  `raise exception` de abajo para que el archivo siga.
-- ---------------------------------------------------------------------------
do $$
begin
  raise exception 'Leé la cabecera de este archivo. Si ya pusiste SUPABASE_KEY_ESCRITURA en Vercel, redesplegaste Y probaste que una traducción se guarda, borrá este bloque `do $$ ... end $$;` y volvé a correr.';
end $$;


-- ---------------------------------------------------------------------------
--  2 · LA REVOCACIÓN
--
--  `service_role` conserva el permiso: es con lo que va a escribir el sitio.
-- ---------------------------------------------------------------------------
revoke execute on function guardar_chunks_de_carta(text, text, jsonb)  from anon, authenticated;
revoke execute on function guardar_resumen_de_carta(text, text, text[]) from anon, authenticated;

do $$
declare v_firma text;
begin
  -- `guardar_traduccion` y `anotar_suscripcion` pueden tener distinta firma
  -- según cómo se crearon, así que se buscan en vez de adivinarlas: una firma
  -- equivocada haría fallar el archivo entero y dejaría las otras a medio
  -- cerrar.
  for v_firma in
    select format('%I(%s)', p.proname, pg_get_function_identity_arguments(p.oid))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('guardar_traduccion', 'anotar_suscripcion')
  loop
    execute format('revoke execute on function public.%s from anon, authenticated', v_firma);
    raise notice 'cerrada: %', v_firma;
  end loop;
end $$;


-- ---------------------------------------------------------------------------
--  3 · QUE QUEDE COMPROBADO
-- ---------------------------------------------------------------------------
do $$
declare v_abiertas text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into v_abiertas
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('guardar_chunks_de_carta','guardar_resumen_de_carta',
                      'guardar_traduccion','anotar_suscripcion')
    and (has_function_privilege('anon', p.oid, 'EXECUTE')
      or has_function_privilege('authenticated', p.oid, 'EXECUTE'));

  if v_abiertas is not null then
    raise exception 'todavía quedan abiertas: %', v_abiertas;
  end if;

  raise notice 'LISTO. Las cuatro funciones que escriben ya no las puede ejecutar anon ni authenticated.';
end $$;


-- ---------------------------------------------------------------------------
--  4 · PARA VOLVER ATRÁS (descomentar y correr)
-- ---------------------------------------------------------------------------
-- grant execute on function guardar_chunks_de_carta(text, text, jsonb)   to anon, authenticated;
-- grant execute on function guardar_resumen_de_carta(text, text, text[]) to anon, authenticated;
-- do $$ declare v text; begin
--   for v in select format('%I(%s)', p.proname, pg_get_function_identity_arguments(p.oid))
--            from pg_proc p join pg_namespace n on n.oid=p.pronamespace
--            where n.nspname='public'
--              and p.proname in ('guardar_traduccion','anotar_suscripcion')
--   loop execute format('grant execute on function public.%s to anon, authenticated', v); end loop;
-- end $$;
--
--  CUÁNDO VOLVER ATRÁS DE VERDAD: si después de correr esto el sitio deja de
--  guardar traducciones, o si un pago de Mercado Pago no queda anotado. Las
--  dos cosas significan lo mismo —que `SUPABASE_KEY_ESCRITURA` no está
--  llegando al servidor— y se arreglan mejor revisando la variable en Vercel
--  que devolviéndole el permiso a `anon`.
