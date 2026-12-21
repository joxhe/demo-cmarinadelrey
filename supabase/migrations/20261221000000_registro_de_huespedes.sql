-- Registro de huéspedes antes de llegar (pre-check-in), para la Tarjeta de
-- Registro Hotelero (TRA) del Ministerio de Comercio, Industria y Turismo.
--
-- Todo alojamiento tiene que registrar a cada huésped en la TRA (Ley 2068 de
-- 2020, art. 22). El huésped llena los datos de todos con un enlace que recibe
-- al pagar, y puede corregirlos hasta que se reportan, la noche de la llegada.
-- Por ahora el reporte es simulado: para el de verdad falta el token que da el
-- Ministerio con el RNT de las cabañas.

-- La tabla del esquema inicial nunca se usó: se rehace con los campos del
-- formulario oficial.
drop table public.huespedes;

create table public.huespedes (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null references public.reservas (id) on delete cascade,
  -- 1 es el huésped principal; los demás, sus acompañantes.
  orden smallint not null check (orden between 1 and 12),
  -- Cédula de ciudadanía, tarjeta de identidad, cédula de extranjería, pasaporte
  -- o registro civil. El registro civil solo para acompañantes.
  tipo_documento text not null check (tipo_documento in ('CC', 'TI', 'CE', 'PA', 'RC')),
  numero_documento text not null,
  nombres text not null,
  apellidos text not null,
  -- Se pregunta con pasaporte o cédula de extranjería. Con los demás, Colombia.
  nacionalidad text not null default 'Colombia',
  -- Para la edad de los menores y para Migración Colombia. Con cédula no se pide.
  fecha_nacimiento date,
  -- Del menor de edad (TI o RC) con el huésped principal.
  parentesco text,
  -- Dónde vive y la última ciudad en la que estuvo antes de llegar.
  ciudad_residencia text not null,
  ciudad_procedencia text not null,
  creado_en timestamptz not null default now(),
  unique (reserva_id, orden),
  check (orden > 1 or tipo_documento <> 'RC')
);

-- Privada: solo la API, con la llave secreta.
alter table public.huespedes enable row level security;
revoke all on public.huespedes from anon, authenticated;
grant select, insert, update, delete on public.huespedes to service_role;

alter table public.reservas
  -- El principal motivo del viaje, como lo pide la TRA.
  add column motivo_viaje text
    check (motivo_viaje in ('vacaciones', 'negocios', 'eventos', 'salud', 'otro')),
  -- La última vez que el huésped guardó el registro.
  add column registro_en timestamptz,
  -- Cuándo se reportó a la TRA y el número que dio. Después ya no se corrige.
  add column tra_enviada_en timestamptz,
  add column tra_referencia text;

-- Las que esperan el reporte de la noche de llegada.
create index reservas_por_reportar_idx on public.reservas (llegada)
  where registro_en is not null and tra_enviada_en is null;

-- Guarda el registro de una reserva de una sola vez: borra el anterior, si lo
-- había, y escribe el nuevo. Devuelve null si quedó guardado, o por qué no.
-- La reserva queda bloqueada mientras tanto, para no cruzarse con el reporte.
create function public.guardar_registro(p_reserva uuid, p_motivo text, p_huespedes jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  r public.reservas%rowtype;
begin
  select * into r from public.reservas where id = p_reserva for update;
  if not found then return 'no_existe'; end if;
  if r.estado <> 'confirmada' then return 'no_confirmada'; end if;
  if r.tra_enviada_en is not null then return 'ya_reportada'; end if;
  if jsonb_array_length(p_huespedes) not between 1 and r.huespedes then return 'cuantos'; end if;

  delete from public.huespedes where reserva_id = p_reserva;
  insert into public.huespedes (
    reserva_id, orden, tipo_documento, numero_documento, nombres, apellidos,
    nacionalidad, fecha_nacimiento, parentesco, ciudad_residencia, ciudad_procedencia
  )
  select p_reserva, e.orden, e.h ->> 'tipo_documento', e.h ->> 'numero_documento',
         e.h ->> 'nombres', e.h ->> 'apellidos', e.h ->> 'nacionalidad',
         (e.h ->> 'fecha_nacimiento')::date, e.h ->> 'parentesco',
         e.h ->> 'ciudad_residencia', e.h ->> 'ciudad_procedencia'
    from jsonb_array_elements(p_huespedes) with ordinality as e(h, orden);

  update public.reservas
     set motivo_viaje = p_motivo, registro_en = now(), actualizada_en = now()
   where id = p_reserva;
  return null;
end;
$$;

revoke execute on function public.guardar_registro(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_registro(uuid, text, jsonb) to service_role;
