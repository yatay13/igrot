-- =============================================================================
--  LA TABLA QUE DECIDE QUIÉN ENTRA
--  ---------------------------------------------------------------------------
--  Una fila por persona. La escribe SOLAMENTE el aviso de Mercado Pago, a
--  través de la función `anotar_suscripcion` de más abajo. El sitio la LEE
--  para contestar «¿esta persona está al día?» y nada más.
--
--  CÓMO CORRERLO: pegarlo entero en el editor SQL de Supabase y elegir
--  «Run and enable RLS». Si aparece el cartel de RLS igual, confirmar: la
--  tabla ya se crea con RLS prendida acá abajo.
--
--  TRES COSAS QUE CONVIENE ENTENDER ANTES DE TOCARLO
--
--  1. NO SE GUARDA NINGÚN DATO DE TARJETA. Acá hay un identificador de
--     suscripción de Mercado Pago y un estado. Los números de la tarjeta
--     nunca pasan por este servidor: la persona los pone en la pantalla de
--     Mercado Pago. Es a propósito, y conviene que siga siendo así.
--
--  2. `usuario_id` APUNTA A `auth.users`, que es la tabla de cuentas que
--     maneja Supabase. Con `on delete cascade`: si alguien borra su cuenta,
--     su suscripción se va con ella y no queda una fila huérfana dando
--     acceso a un usuario que ya no existe.
--
--  3. NADIE PUEDE ESCRIBIR ESTA TABLA DESDE AFUERA. No hay ninguna política
--     que lo permita, y RLS sin política significa «nadie». La única manera
--     de modificarla es la función de abajo, que es `security definer` y la
--     llama el aviso de Mercado Pago con la clave de escritura.
-- =============================================================================

create table if not exists public.suscripciones (
  usuario_id   uuid primary key references auth.users (id) on delete cascade,
  -- La palabra que mira la puerta. Sólo dos valores posibles.
  estado       text not null default 'no_al_dia'
                 check (estado in ('al_dia', 'no_al_dia')),
  -- Lo que dijo Mercado Pago, tal cual, para poder entender después qué pasó
  -- sin tener que ir a buscarlo a su panel.
  estado_mp    text,
  mp_id        text,
  -- Hasta cuándo está paga. Sale de `next_payment_date`.
  vence_el     timestamptz,
  creada_el    timestamptz not null default now(),
  tocada_el    timestamptz not null default now()
);

alter table public.suscripciones enable row level security;

-- Para que `estaAlDia` no recorra la tabla entera cuando haya mucha gente.
create index if not exists suscripciones_al_dia_idx
  on public.suscripciones (usuario_id)
  where estado = 'al_dia';

-- Para encontrar una suscripción por su id de Mercado Pago cuando haga falta
-- investigar un cobro a mano.
create index if not exists suscripciones_mp_idx on public.suscripciones (mp_id);


-- =============================================================================
--  LA ÚNICA PUERTA DE ESCRITURA
--  ---------------------------------------------------------------------------
--  POR QUÉ UNA FUNCIÓN Y NO UN `insert` DESDE EL SITIO: es la misma regla
--  que ya rige para las traducciones y los vectores. Una función deja los
--  controles ADENTRO de la base, donde no se pueden saltear, y deja que el
--  día de mañana se le quite a `anon` el permiso de ejecutarla sin tocar una
--  línea del sitio.
--
--  `search_path` fijado a propósito: una función `security definer` sin
--  `search_path` se puede engañar creando una tabla con el mismo nombre en
--  otro esquema, y entonces corre con permisos de dueño sobre lo que el
--  atacante quiera.
-- =============================================================================

create or replace function public.anotar_suscripcion(
  p_usuario   text,
  p_mp_id     text,
  p_estado    text,
  p_estado_mp text,
  p_vence_el  text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_usuario uuid;
  v_vence   timestamptz;
begin
  -- Si el id no es un uuid, no es un usuario de este sitio. Se corta sin
  -- escribir nada: un `external_reference` con basura no tiene que poder
  -- dejar una fila suelta en la tabla.
  begin
    v_usuario := p_usuario::uuid;
  exception when others then
    return jsonb_build_object('anotado', false, 'porque', 'el usuario no es un uuid');
  end;

  if not exists (select 1 from auth.users u where u.id = v_usuario) then
    return jsonb_build_object('anotado', false, 'porque', 'no existe esa cuenta');
  end if;

  if p_estado not in ('al_dia', 'no_al_dia') then
    return jsonb_build_object('anotado', false, 'porque', 'estado desconocido');
  end if;

  -- Una fecha ilegible no tiene que tirar abajo el aviso entero: se deja en
  -- nulo, y la puerta trata «sin fecha» como «no vence».
  begin
    v_vence := nullif(p_vence_el, '')::timestamptz;
  exception when others then
    v_vence := null;
  end;

  insert into public.suscripciones
        (usuario_id, estado, estado_mp, mp_id, vence_el, tocada_el)
  values (v_usuario, p_estado, left(coalesce(p_estado_mp, ''), 40),
          left(coalesce(p_mp_id, ''), 120), v_vence, now())
  on conflict (usuario_id) do update
    set estado    = excluded.estado,
        estado_mp = excluded.estado_mp,
        mp_id     = excluded.mp_id,
        vence_el  = excluded.vence_el,
        tocada_el = now();

  return jsonb_build_object('anotado', true, 'estado', p_estado);
end;
$$;


-- =============================================================================
--  CONTROL: que haya quedado como tiene que quedar
-- =============================================================================
select
  (select count(*) from pg_tables
     where schemaname = 'public' and tablename = 'suscripciones' and rowsecurity)
    as la_tabla_tiene_rls,
  (select count(*) from pg_policies
     where schemaname = 'public' and tablename = 'suscripciones')
    as politicas_tiene_cero,
  (select count(*) from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'anotar_suscripcion' and p.prosecdef)
    as la_funcion_es_security_definer;


-- =============================================================================
--  PARA DESPUÉS, CUANDO EL COBRO YA ESTÉ ANDANDO
--  ---------------------------------------------------------------------------
--  Esto NO se corre ahora. Se corre el día que esté puesta la variable
--  SUPABASE_KEY_ESCRITURA en Vercel y se haya comprobado que un cobro de
--  prueba se anota bien. Hasta entonces, quitarle el permiso a `anon` deja
--  los cobros sin anotar y la gente que paga se queda afuera.
--
--    revoke execute on function public.anotar_suscripcion(text,text,text,text,text)
--      from anon, authenticated;
--
--  Para mirar cómo viene la cosa en cualquier momento:
--
--    select estado, estado_mp, count(*), min(vence_el), max(tocada_el)
--      from public.suscripciones group by 1, 2 order by 3 desc;
--
--  Para dejar entrar a alguien a mano (una prueba, un regalo, un reintegro
--  que se arregló por fuera). Conviene usar ENTRAN_SIEMPRE en Vercel para
--  esto, que no toca la base; esto es el camino de atrás:
--
--    select public.anotar_suscripcion(
--      (select id::text from auth.users where email = 'alguien@ejemplo.com'),
--      'a_mano', 'al_dia', 'cortesia', '2027-12-31T00:00:00Z');
-- =============================================================================
