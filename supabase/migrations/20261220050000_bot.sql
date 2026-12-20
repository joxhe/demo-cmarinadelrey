-- El bot que atiende los chats de Chatwoot (página, WhatsApp, Instagram y Facebook).

-- Una fila por conversación, con lo que el bot necesita recordar de ella.
create table public.conversaciones (
  -- "<cuenta>-<conversación>" de Chatwoot. Cada cuenta numera desde 1, así que
  -- el número solo se repetiría al cambiar de cuenta.
  id text primary key,
  canal text not null default 'web' check (canal in ('web', 'whatsapp', 'instagram', 'facebook')),
  -- Nombre, celular y correo que ya sabe Chatwoot. En WhatsApp trae el celular.
  persona jsonb not null default '{}',
  -- Los mensajes como se le mandan a Claude, con las herramientas que usó.
  historial jsonb not null default '[]',
  -- La reserva que se le mostró al huésped y que falta que acepte.
  borrador jsonb,
  -- Mientras un proceso responde, los demás esperan. Vence sola si ese se cae.
  ocupada_hasta timestamptz,
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now()
);

-- Lo que llega a cada conversación, hasta que el bot lo tiene en cuenta.
create table public.conversaciones_mensajes (
  -- El id del mensaje en Chatwoot. Único, para no responder dos veces un aviso repetido.
  id text primary key,
  orden bigint generated always as identity,
  conversacion_id text not null references public.conversaciones (id) on delete cascade,
  -- 'persona' es alguien del equipo que respondió desde Chatwoot.
  de text not null check (de in ('huesped', 'persona', 'sistema')),
  texto text not null,
  atendido boolean not null default false,
  creado_en timestamptz not null default now()
);

create index conversaciones_mensajes_pendientes_idx
  on public.conversaciones_mensajes (conversacion_id, orden) where not atendido;

-- De qué chat salió la reserva, para avisar ahí mismo cuando entre el pago.
alter table public.reservas
  add column conversacion_id text references public.conversaciones (id) on delete set null;
create index reservas_conversacion_idx on public.reservas (conversacion_id)
  where conversacion_id is not null;

-- Privadas: solo la API, con la llave secreta.
alter table public.conversaciones enable row level security;
alter table public.conversaciones_mensajes enable row level security;
revoke all on public.conversaciones, public.conversaciones_mensajes from anon, authenticated;
grant select, insert, update, delete on public.conversaciones, public.conversaciones_mensajes
  to service_role;

-- Aparta la conversación para responderla. Devuelve false si otro proceso la está
-- respondiendo: así, dos mensajes seguidos no reciben dos respuestas cruzadas.
create function public.tomar_conversacion(p_id text, p_segundos integer)
returns boolean
language sql
set search_path = ''
as $$
  with tomada as (
    update public.conversaciones
       set ocupada_hasta = now() + make_interval(secs => p_segundos)
     where id = p_id
       and (ocupada_hasta is null or ocupada_hasta < now())
    returning 1
  )
  select exists (select 1 from tomada);
$$;

revoke execute on function public.tomar_conversacion(text, integer) from public, anon, authenticated;
grant execute on function public.tomar_conversacion(text, integer) to service_role;
