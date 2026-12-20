-- El huésped dice si la devolución le llegó. Si dice que no, el panel lo alerta.
alter table public.devoluciones
  add column huesped_confirma text check (huesped_confirma in ('llego', 'no_llego')),
  add column huesped_confirma_en timestamptz;

-- Los giros simulados llevan SIM- en la referencia, para no confundirlos con uno
-- de verdad. Todos los que hay hasta ahora son simulados.
update public.devoluciones
   set pago_id = 'SIM-' || substr(pago_id, 5),
       comprobante = case when comprobante = pago_id then 'SIM-' || substr(pago_id, 5) else comprobante end
 where pago_id like 'DEV-%';
