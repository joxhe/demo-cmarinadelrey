-- La disponibilidad pública se calcula sola a partir de las reservas.
--
-- La API solo guarda reservas (las que avisa Smoobu y las directas). Cada vez
-- que una reserva se crea, cambia de fechas, de cabaña o de estado, o se borra,
-- este disparador recalcula sus noches en `disponibilidad`, y Supabase le manda
-- el cambio a la página en tiempo real.

-- Recalcula las noches [p_desde, p_hasta) de una cabaña. Una noche está ocupada
-- si alguna reserva apartada o confirmada la cubre. Solo escribe las noches que
-- cambian, para no mandar avisos de más a la página.
create function public.sincronizar_disponibilidad(p_cabana smallint, p_desde date, p_hasta date)
returns void
language sql
set search_path = ''
as $$
  insert into public.disponibilidad as d (cabana_id, noche, libre, actualizada_en)
  select
    p_cabana,
    n.noche::date,
    not exists (
      select 1
      from public.reservas r
      where r.cabana_id = p_cabana
        and r.estado in ('apartada', 'confirmada')
        and n.noche::date >= r.llegada
        and n.noche::date < r.salida
    ),
    now()
  from generate_series(p_desde, p_hasta - 1, interval '1 day') as n (noche)
  on conflict (cabana_id, noche) do update
    set libre = excluded.libre,
        actualizada_en = excluded.actualizada_en
    where d.libre is distinct from excluded.libre;
$$;

create function public.reservas_actualizan_disponibilidad()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.sincronizar_disponibilidad(old.cabana_id, old.llegada, old.salida);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.sincronizar_disponibilidad(new.cabana_id, new.llegada, new.salida);
  end if;
  return null;
end;
$$;

create trigger reservas_actualizan_disponibilidad
  after insert or update of cabana_id, llegada, salida, estado or delete
  on public.reservas
  for each row execute function public.reservas_actualizan_disponibilidad();

-- Nadie las puede llamar desde el navegador; la API (service_role) sí.
revoke execute on function public.sincronizar_disponibilidad(smallint, date, date)
  from public, anon, authenticated;
revoke execute on function public.reservas_actualizan_disponibilidad()
  from public, anon, authenticated;
grant execute on function public.sincronizar_disponibilidad(smallint, date, date)
  to service_role;
