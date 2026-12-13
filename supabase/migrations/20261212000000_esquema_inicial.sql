-- Esquema inicial de la demo de Cabañas Marina del Rey.
--
-- Quién lee qué:
--   * La página (navegador, llave publicable) solo puede LEER cabanas, temporadas,
--     tarifas y disponibilidad. Ninguna de esas tablas tiene datos de huéspedes.
--   * La API (Worker, llave secreta) lee y escribe todo.
--   * reservas, contactos, huespedes y eventos son privadas.

-- Para impedir en la propia base de datos que dos reservas activas de la misma
-- cabaña se crucen en fechas.
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Catálogo
-- ---------------------------------------------------------------------------

create table public.cabanas (
  id smallint generated always as identity primary key,
  nombre text not null,
  slug text not null unique,
  capacidad smallint not null default 6 check (capacidad between 1 and 12),
  -- apartmentId de la cabaña en Smoobu
  smoobu_id bigint unique,
  activa boolean not null default true,
  creada_en timestamptz not null default now()
);

create type public.tipo_temporada as enum ('baja', 'festivo', 'alta');

-- Rangos de fechas por temporada. Una noche que no cae en ningún rango es baja.
-- Si una noche cae en dos rangos, la API usa el más caro.
create table public.temporadas (
  id bigint generated always as identity primary key,
  nombre text not null,              -- p. ej. 'Semana Santa 2027'
  tipo public.tipo_temporada not null,
  desde date not null,
  hasta date not null,               -- incluido
  check (hasta >= desde)
);

-- Precio por noche y por cabaña según temporada (por confirmar con el anfitrión).
-- De 1 a `huespedes_base` se cobra `precio_base`; de ahí en adelante, `precio_max`.
create table public.tarifas (
  tipo public.tipo_temporada primary key,
  precio_base integer not null check (precio_base > 0),       -- COP
  precio_max integer not null check (precio_max >= precio_base), -- COP
  huespedes_base smallint not null default 4 check (huespedes_base > 0)
);

-- ---------------------------------------------------------------------------
-- Datos privados
-- ---------------------------------------------------------------------------

-- Base de contactos (se exporta a Excel). Llegan del bot o de la página.
create table public.contactos (
  id uuid primary key default gen_random_uuid(),
  nombre text,
  telefono text unique,              -- formato +57...
  correo text,
  canal text not null default 'web' check (canal in ('web', 'whatsapp', 'instagram', 'facebook')),
  -- Ley 1581 de 2012: autorización para tratar los datos
  acepta_datos boolean not null default false,
  acepta_datos_en timestamptz,
  creado_en timestamptz not null default now()
);

create type public.estado_reserva as enum ('apartada', 'confirmada', 'cancelada', 'vencida');

create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  cabana_id smallint not null references public.cabanas (id),
  contacto_id uuid references public.contactos (id),
  llegada date not null,
  salida date not null,
  huespedes smallint not null check (huespedes between 1 and 12),
  canal text not null default 'directa' check (canal in ('directa', 'airbnb', 'booking', 'expedia')),
  estado public.estado_reserva not null default 'apartada',
  total integer,                     -- COP
  anticipo integer,                  -- COP
  -- Las reservas directas quedan apartadas 30 minutos mientras se paga el anticipo.
  apartada_hasta timestamptz,
  smoobu_id bigint unique,
  wompi_referencia text unique,
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now(),
  check (salida > llegada),
  -- Sin doble reserva: dos reservas activas de la misma cabaña no pueden
  -- compartir noches. El día de salida queda libre para la siguiente.
  constraint reservas_sin_cruce exclude using gist (
    cabana_id with =,
    daterange(llegada, salida) with &&
  ) where (estado in ('apartada', 'confirmada'))
);

create index reservas_apartadas_idx on public.reservas (apartada_hasta)
  where estado = 'apartada';

-- Datos de cada huésped para el registro de la TRA.
-- Los campos se ajustan cuando se revise el formulario oficial.
create table public.huespedes (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null references public.reservas (id) on delete cascade,
  nombre text not null,
  tipo_documento text not null,
  numero_documento text not null,
  nacionalidad text,
  fecha_nacimiento date,
  es_titular boolean not null default false,
  creado_en timestamptz not null default now()
);

-- Registro de los avisos que llegan de Smoobu, Wompi y Chatwoot. Sirve para
-- no procesar dos veces el mismo aviso y para revisar errores.
create table public.eventos (
  id bigint generated always as identity primary key,
  origen text not null check (origen in ('smoobu', 'wompi', 'chatwoot')),
  tipo text,
  id_externo text,
  datos jsonb not null,
  procesado boolean not null default false,
  error text,
  recibido_en timestamptz not null default now(),
  unique (origen, id_externo)
);

-- ---------------------------------------------------------------------------
-- Disponibilidad pública (la que escucha el calendario de la página)
-- ---------------------------------------------------------------------------

-- Una fila por cabaña y noche. Si una noche no tiene fila, está libre.
-- La llena la API con los avisos de Smoobu y con las reservas directas.
create table public.disponibilidad (
  cabana_id smallint not null references public.cabanas (id) on delete cascade,
  noche date not null,
  libre boolean not null default true,
  actualizada_en timestamptz not null default now(),
  primary key (cabana_id, noche)
);

-- La página recibe los cambios de esta tabla en tiempo real.
alter publication supabase_realtime add table public.disponibilidad;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

alter table public.cabanas enable row level security;
alter table public.temporadas enable row level security;
alter table public.tarifas enable row level security;
alter table public.contactos enable row level security;
alter table public.reservas enable row level security;
alter table public.huespedes enable row level security;
alter table public.eventos enable row level security;
alter table public.disponibilidad enable row level security;

-- Se dan los permisos a mano para no depender de lo que el proyecto exponga por defecto.
revoke all on public.contactos, public.reservas, public.huespedes, public.eventos
  from anon, authenticated;

grant select on public.cabanas, public.temporadas, public.tarifas, public.disponibilidad
  to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

create policy "Cabañas activas visibles para todos"
  on public.cabanas for select to anon, authenticated
  using (activa);

create policy "Temporadas visibles para todos"
  on public.temporadas for select to anon, authenticated
  using (true);

create policy "Tarifas visibles para todos"
  on public.tarifas for select to anon, authenticated
  using (true);

create policy "Disponibilidad visible para todos"
  on public.disponibilidad for select to anon, authenticated
  using (true);

-- contactos, reservas, huespedes y eventos no tienen políticas: con RLS activo,
-- nadie las lee desde el navegador. La API usa la llave secreta, que se salta RLS.
