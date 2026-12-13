-- Pago del anticipo con Wompi.
--
-- Una reserva directa nace 'apartada' por 30 minutos. Si el huésped paga el
-- anticipo, pasa a 'confirmada'. Si no paga, una tarea de la API la pasa a
-- 'vencida' y sus noches vuelven a quedar libres en el calendario.

-- Cada reserva directa tiene un código para el huésped y el anfitrión, p. ej.
-- MDR-7K3P9Q. Wompi no acepta dos pagos con la misma referencia, así que cada
-- intento de pago usa el código más un sufijo (MDR-7K3P9Q-4XZ2). Por eso la
-- columna deja de llamarse wompi_referencia.
alter table public.reservas rename column wompi_referencia to codigo;
alter table public.reservas rename constraint reservas_wompi_referencia_key to reservas_codigo_key;

alter table public.reservas
  -- Id de la transacción de Wompi que pagó el anticipo.
  add column wompi_transaccion text unique,
  add column pagada_en timestamptz;

-- Pasa a 'vencida' las reservas apartadas que no se pagaron a tiempo y devuelve
-- cuántas fueron. El disparador de reservas libera sus noches.
-- Se dejan 5 minutos de gracia por si un pago se aprueba justo al final.
create function public.vencer_reservas_apartadas()
returns integer
language sql
set search_path = ''
as $$
  with vencidas as (
    update public.reservas
       set estado = 'vencida',
           actualizada_en = now()
     where estado = 'apartada'
       and apartada_hasta < now() - interval '5 minutes'
    returning 1
  )
  select count(*)::integer from vencidas;
$$;

revoke execute on function public.vencer_reservas_apartadas() from public, anon, authenticated;
grant execute on function public.vencer_reservas_apartadas() to service_role;
