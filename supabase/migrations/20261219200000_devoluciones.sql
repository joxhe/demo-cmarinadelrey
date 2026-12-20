-- Cancelaciones y devoluciones del anticipo de las reservas directas.

alter table public.reservas
  -- Política de cancelación que el huésped aceptó al reservar. Se guarda completa
  -- para que un cambio posterior de las reglas no afecte las reservas viejas.
  add column politica jsonb,
  add column politica_aceptada_en timestamptz,
  -- Se llenan solo cuando la cancelación pasa por nuestro sistema, que calcula la
  -- devolución. Si una directa pagada está cancelada y `cancelada_por` está vacío,
  -- la cancelaron en Smoobu y falta definir cuánto se devuelve.
  add column cancelada_en timestamptz,
  add column cancelada_por text check (cancelada_por in ('huesped', 'anfitrion'));

-- Una fila por cada pago que hay que devolver. La plata la transfiere el
-- anfitrión por su cuenta: aquí queda cuánto, por qué y hasta cuándo.
create table public.devoluciones (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null references public.reservas (id) on delete cascade,
  -- El pago que se devuelve. Único, para no devolver dos veces el mismo.
  wompi_transaccion text not null unique,
  pagado integer not null check (pagado > 0),                   -- COP
  porcentaje smallint not null check (porcentaje between 0 and 100),
  comision integer not null default 0 check (comision >= 0),    -- COP que se descuentan
  valor integer not null check (valor > 0 and valor <= pagado), -- COP que se devuelven
  motivo text not null check (
    motivo in ('politica', 'retracto', 'cancela_anfitrion', 'pago_sin_cabana', 'pago_repetido')
  ),
  limite date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'hecha')),
  comprobante text,
  hecha_en timestamptz,
  creada_en timestamptz not null default now()
);

create index devoluciones_pendientes_idx on public.devoluciones (limite) where estado = 'pendiente';

-- Privada: solo la API, con la llave secreta.
alter table public.devoluciones enable row level security;
revoke all on public.devoluciones from anon, authenticated;
grant select, insert, update, delete on public.devoluciones to service_role;

-- Cancela una reserva pagada y deja anotada su devolución: las dos cosas o
-- ninguna. Devuelve false si el sistema ya la había cancelado.
create function public.cancelar_reserva_pagada(
  p_reserva uuid,
  p_por text,
  p_porcentaje smallint,
  p_comision integer,
  p_valor integer,
  p_motivo text,
  p_limite date
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_reserva public.reservas;
begin
  update public.reservas
     set estado = 'cancelada',
         cancelada_en = now(),
         cancelada_por = p_por,
         actualizada_en = now()
   where id = p_reserva
     and wompi_transaccion is not null
     and (estado = 'confirmada' or (estado = 'cancelada' and cancelada_por is null))
  returning * into v_reserva;

  if not found then
    return false;
  end if;

  if p_valor > 0 then
    insert into public.devoluciones
      (reserva_id, wompi_transaccion, pagado, porcentaje, comision, valor, motivo, limite)
    values
      (p_reserva, v_reserva.wompi_transaccion, v_reserva.anticipo, p_porcentaje, p_comision,
       p_valor, p_motivo, p_limite);
  end if;
  return true;
end;
$$;

revoke execute on function public.cancelar_reserva_pagada(uuid, text, smallint, integer, integer, text, date)
  from public, anon, authenticated;
grant execute on function public.cancelar_reserva_pagada(uuid, text, smallint, integer, integer, text, date)
  to service_role;
