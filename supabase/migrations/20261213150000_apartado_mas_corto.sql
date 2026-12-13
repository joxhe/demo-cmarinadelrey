-- Los apartados duran menos (15 minutos, en la API) y vencen 2 minutos después
-- del límite en vez de 5. Si un pago se aprueba después de vencido, la API
-- igual confirma la reserva cuando la cabaña sigue libre.
-- `create or replace` conserva los permisos que ya tenía la función.
create or replace function public.vencer_reservas_apartadas()
returns integer
language sql
set search_path = ''
as $$
  with vencidas as (
    update public.reservas
       set estado = 'vencida',
           actualizada_en = now()
     where estado = 'apartada'
       and apartada_hasta < now() - interval '2 minutes'
    returning 1
  )
  select count(*)::integer from vencidas;
$$;
