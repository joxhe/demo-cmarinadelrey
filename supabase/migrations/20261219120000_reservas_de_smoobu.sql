-- Reservas que llegan de Smoobu.

-- Dos canales más:
--   'otro'    una reserva de un portal distinto a los tres que usa el anfitrión.
--   'bloqueo' fechas que el anfitrión cierra en Smoobu (mantenimiento, uso propio).
alter table public.reservas drop constraint reservas_canal_check;
alter table public.reservas add constraint reservas_canal_check
  check (canal in ('directa', 'airbnb', 'booking', 'expedia', 'otro', 'bloqueo'));

-- Nombre del huésped de las reservas que llegan de Smoobu. No se guarda como
-- contacto: esos huéspedes no nos autorizaron a usar sus datos (Ley 1581).
-- En las reservas directas queda vacío; su nombre está en `contactos`.
alter table public.reservas add column huesped text;
