-- Datos de prueba para la demo.
--
-- Se cargan con:  npx supabase db push --remote --include-seed
-- Ojo: cada vez que se cargan, BORRAN todas las reservas y la disponibilidad y
-- vuelven a crear las de ejemplo. Las cabañas y tarifas solo se actualizan.

-- ---------------------------------------------------------------------------
-- Cabañas ficticias (en la demo no se usan las del anfitrión).
-- smoobu_id se llena cuando se creen las mismas cabañas en la prueba de Smoobu.
-- ---------------------------------------------------------------------------
insert into public.cabanas (nombre, slug, capacidad) values
  ('Cabaña 1', 'cabana-1', 6),
  ('Cabaña 2', 'cabana-2', 6),
  ('Cabaña 3', 'cabana-3', 6),
  ('Cabaña 4', 'cabana-4', 6),
  ('Cabaña 5', 'cabana-5', 6),
  ('Cabaña 6', 'cabana-6', 6)
on conflict (slug) do update
  set nombre = excluded.nombre,
      capacidad = excluded.capacidad,
      activa = true;

-- ---------------------------------------------------------------------------
-- Tarifas por noche y por cabaña que dio el anfitrión, en COP.
-- De 1 a 4 huéspedes se cobra la base; 5 o 6 pagan la máxima (regla por confirmar).
-- ---------------------------------------------------------------------------
insert into public.tarifas (tipo, precio_base, precio_max, huespedes_base) values
  ('baja',    600000,  800000, 4),
  ('festivo', 680000,  900000, 4),
  ('alta',    780000, 1000000, 4)
on conflict (tipo) do update
  set precio_base = excluded.precio_base,
      precio_max = excluded.precio_max,
      huespedes_base = excluded.huespedes_base;

-- ---------------------------------------------------------------------------
-- Temporadas de diciembre de 2026 a enero de 2028.
-- `desde` y `hasta` son noches (las dos incluidas): la salida es al día siguiente de `hasta`.
-- Las temporadas altas son las que nombró el anfitrión; sus fechas exactas están por confirmar.
-- Los puentes son los festivos de 2027 que caen fuera de temporada alta
-- (noches de viernes, sábado y domingo antes del lunes festivo).
-- ---------------------------------------------------------------------------
delete from public.temporadas where true;

insert into public.temporadas (nombre, tipo, desde, hasta) values
  ('Diciembre 2026 y enero 2027',                   'alta',    '2026-12-01', '2027-01-31'),
  ('Semana Santa 2027, con el puente de San José',  'alta',    '2027-03-19', '2027-03-27'),
  ('Puente de la Ascensión',                        'festivo', '2027-05-07', '2027-05-09'),
  ('Puente de Corpus Christi',                      'festivo', '2027-05-28', '2027-05-30'),
  ('Vacaciones de mitad de año 2027',               'alta',    '2027-06-01', '2027-07-31'),
  ('Puente de la Asunción',                         'festivo', '2027-08-13', '2027-08-15'),
  ('Receso escolar de octubre 2027',                'alta',    '2027-10-09', '2027-10-17'),
  ('Puente de Todos los Santos',                    'festivo', '2027-10-29', '2027-10-31'),
  ('Puente de la Independencia de Cartagena',       'festivo', '2027-11-12', '2027-11-14'),
  ('Diciembre 2027 y enero 2028',                   'alta',    '2027-12-01', '2028-01-31');

-- ---------------------------------------------------------------------------
-- Reservas de ejemplo, contadas desde el día en que se carga la semilla,
-- para que el calendario siempre muestre ocupación en las próximas semanas.
-- La Cabaña 6 queda libre a propósito. La disponibilidad la llena el disparador.
-- ---------------------------------------------------------------------------
truncate public.devoluciones_historial, public.devoluciones, public.huespedes, public.reservas, public.disponibilidad;

insert into public.reservas (cabana_id, llegada, salida, huespedes, canal, estado)
select
  c.id,
  current_date + r.desde,
  current_date + r.hasta,
  r.huespedes,
  r.canal,
  'confirmada'::public.estado_reserva
from (values
  ('cabana-1',  2,  5, 4, 'airbnb'),
  ('cabana-1',  8, 12, 6, 'booking'),
  ('cabana-2',  0,  3, 2, 'booking'),
  ('cabana-2',  5,  7, 5, 'directa'),
  ('cabana-3',  3,  7, 6, 'expedia'),
  ('cabana-4',  1,  4, 4, 'directa'),
  ('cabana-4', 14, 19, 6, 'airbnb'),
  ('cabana-5',  4, 11, 5, 'booking')
) as r (slug, desde, hasta, huespedes, canal)
join public.cabanas c on c.slug = r.slug;
