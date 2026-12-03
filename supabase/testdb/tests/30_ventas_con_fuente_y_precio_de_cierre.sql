-- Ventas con fuente y precio de cierre (0142).
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values ('00000000-0000-0000-0000-0000000000d1', 'Casa Fuente', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Lerdo', 'Calle 1', 200, 'ACL-9401', 25.5, -103.4);

do $$
declare ok boolean; pid constant uuid := '00000000-0000-0000-0000-0000000000d1';
begin
  insert into ventas (property_id, fecha_venta) values (pid, date '2026-11-20');
  assert (select source is null and final_price is null from ventas where property_id = pid), 'parten vacíos (ventas viejas = sin dato)';

  update ventas set source = 'facebook', final_price = 1425000 where property_id = pid;
  assert (select source = 'facebook' and final_price = 1425000 from ventas where property_id = pid), 'guarda fuente y precio de cierre';
  assert (select count(*) from ventas where source = 'facebook') = 1, 'se agrupa por fuente';

  begin update ventas set source = 'tiktok' where property_id = pid; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'solo las fuentes conocidas';
  begin update ventas set final_price = -1 where property_id = pid; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el precio de cierre no puede ser negativo';
end $$;

rollback;
