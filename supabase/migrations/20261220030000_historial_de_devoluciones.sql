-- Historial de cada devolución, y cómo se cierra cuando el huésped dice que no le llegó.

alter table public.reservas
  -- Qué usuario del panel la canceló. `cancelada_por` solo dice si fue por el
  -- huésped o por el anfitrión.
  add column cancelada_usuario text;

alter table public.devoluciones
  -- El banco devolvió la plata y alguien la dejó lista para mandarla otra vez.
  add column reabierta_por text,
  -- El huésped dijo que no le llegó, pero se revisó y sí le llegó.
  add column resuelta_por text,
  add column resuelta_en timestamptz,
  add column resuelta_nota text,
  add constraint devoluciones_resuelta_check check (
    resuelta_en is null or (resuelta_por is not null and resuelta_nota is not null)
  );

-- Una fila por cada cosa que le pasa a una devolución. La llena la base con el
-- trigger de abajo, y la API no puede cambiarla ni borrarla.
create table public.devoluciones_historial (
  id bigint generated always as identity primary key,
  devolucion_id uuid not null references public.devoluciones (id) on delete cascade,
  paso text not null check (
    paso in (
      'cuenta', 'aprobada', 'rechazada', 'hecha', 'hecha_a_mano',
      'no_llego', 'llego', 'reabierta', 'resuelta'
    )
  ),
  quien text,       -- usuario del panel; null si fue el huésped o el banco
  referencia text,  -- la del giro, o el comprobante si se hizo por fuera
  detalle text,
  destino jsonb,    -- la cuenta de ese momento, por si después se cambia
  creado_en timestamptz not null default now()
);

create index devoluciones_historial_devolucion_idx on public.devoluciones_historial (devolucion_id);

alter table public.devoluciones_historial enable row level security;
revoke all on public.devoluciones_historial from anon, authenticated, service_role;
grant select, insert on public.devoluciones_historial to service_role;

create function public.anotar_paso_devolucion()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v public.devoluciones_historial;
begin
  v.destino := new.destino;

  if new.estado <> old.estado then
    if new.estado = 'enviada' then
      v.paso := 'aprobada';
      v.quien := new.aprobada_por;
      v.referencia := new.pago_id;
    elsif new.estado = 'hecha' and old.estado = 'enviada' then
      v.paso := 'hecha';
      v.referencia := new.comprobante;
    elsif new.estado = 'hecha' then
      v.paso := 'hecha_a_mano';
      v.quien := new.aprobada_por;
      v.referencia := new.comprobante;
    elsif old.estado = 'enviada' then
      v.paso := 'rechazada';
      v.referencia := old.pago_id;
      v.detalle := new.ultimo_error;
      v.destino := old.destino;
    else
      v.paso := 'reabierta';
      v.quien := new.reabierta_por;
      v.referencia := old.comprobante;
      v.destino := old.destino;
    end if;
  elsif new.resuelta_en is not null and new.resuelta_en is distinct from old.resuelta_en then
    v.paso := 'resuelta';
    v.quien := new.resuelta_por;
    v.detalle := new.resuelta_nota;
  elsif new.huesped_confirma is not null
    and new.huesped_confirma is distinct from old.huesped_confirma then
    v.paso := new.huesped_confirma;
  elsif new.destino_en is not null and new.destino_en is distinct from old.destino_en then
    v.paso := 'cuenta';
  else
    return null;
  end if;

  insert into public.devoluciones_historial (devolucion_id, paso, quien, referencia, detalle, destino)
  values (new.id, v.paso, v.quien, v.referencia, v.detalle, v.destino);
  return null;
end;
$$;

create trigger devoluciones_anotar_paso
  after update on public.devoluciones
  for each row execute function public.anotar_paso_devolucion();

-- Lo que ya había pasado con las devoluciones de antes, hasta donde se sabe.
insert into public.devoluciones_historial
  (devolucion_id, paso, quien, referencia, destino, creado_en)
select id, paso, quien, referencia, destino, fecha
  from (
    select id, 1 as orden, 'cuenta' as paso, null as quien, null as referencia, destino,
           destino_en as fecha
      from public.devoluciones
    union all
    select id, 2, 'aprobada', aprobada_por, pago_id, destino, aprobada_en
      from public.devoluciones where pago_id is not null
    union all
    select id, 3, case when pago_id is null then 'hecha_a_mano' else 'hecha' end,
           case when pago_id is null then aprobada_por end, comprobante, destino, hecha_en
      from public.devoluciones where estado = 'hecha'
    union all
    select id, 4, huesped_confirma, null, null, destino, huesped_confirma_en
      from public.devoluciones where huesped_confirma is not null
  ) pasos
 where fecha is not null
 order by fecha, orden;

-- Igual que antes, más `p_usuario`. Es opcional para que siga sirviendo la API
-- que está publicada mientras se publica la nueva.
drop function public.cancelar_reserva_pagada(uuid, text, smallint, integer, integer, text, date);

create function public.cancelar_reserva_pagada(
  p_reserva uuid,
  p_por text,
  p_porcentaje smallint,
  p_comision integer,
  p_valor integer,
  p_motivo text,
  p_limite date,
  p_usuario text default null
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
         cancelada_usuario = p_usuario,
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

revoke execute on function
  public.cancelar_reserva_pagada(uuid, text, smallint, integer, integer, text, date, text)
  from public, anon, authenticated;
grant execute on function
  public.cancelar_reserva_pagada(uuid, text, smallint, integer, integer, text, date, text)
  to service_role;
