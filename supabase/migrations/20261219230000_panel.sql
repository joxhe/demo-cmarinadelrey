-- Panel del anfitrión: quién puede entrar, y cómo se aprueba y sale cada devolución.

-- Quién entra al panel. La contraseña vive en Supabase Auth; esta tabla dice qué
-- puede hacer cada uno. Tener cuenta en Auth no basta: si no está aquí, no entra.
create table public.panel_usuarios (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null,
  rol text not null check (rol in ('dueno', 'delegado')),
  -- Lo máximo que un delegado puede aprobar por devolución, en COP. El dueño no tiene tope.
  tope_devolucion integer check (tope_devolucion >= 0),
  creado_en timestamptz not null default now(),
  check (rol = 'dueno' or tope_devolucion is not null)
);

-- Privada: solo la API, con la llave secreta.
alter table public.panel_usuarios enable row level security;
revoke all on public.panel_usuarios from anon, authenticated;
grant select, insert, update, delete on public.panel_usuarios to service_role;

-- pendiente → (alguien la aprueba) → enviada → (el banco confirma) → hecha
-- Si el banco la rechaza, vuelve a pendiente con el motivo en `ultimo_error`.
alter table public.devoluciones drop constraint devoluciones_estado_check;
alter table public.devoluciones
  -- Va en el enlace que recibe el huésped para decir a qué cuenta se le devuelve.
  add column enlace uuid not null default gen_random_uuid() unique,
  -- Titular, documento, banco y número de cuenta (ver `destino` en api/src/lib/giros.ts).
  add column destino jsonb,
  add column destino_en timestamptz,
  add column aprobada_por text,
  add column aprobada_en timestamptz,
  -- Cuántas veces se ha mandado. Cada intento lleva su propia referencia en `pago_id`.
  add column intentos smallint not null default 0,
  add column pago_id text unique,
  add column ultimo_error text,
  add constraint devoluciones_estado_check check (estado in ('pendiente', 'enviada', 'hecha')),
  add constraint devoluciones_enviada_check check (
    estado <> 'enviada' or (destino is not null and pago_id is not null and aprobada_en is not null)
  );

create index devoluciones_enviadas_idx on public.devoluciones (aprobada_en) where estado = 'enviada';
