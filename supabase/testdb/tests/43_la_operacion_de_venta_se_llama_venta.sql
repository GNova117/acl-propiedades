-- La operación de venta se llama «venta» (0156): valor de fábrica, restricción y compatibilidad con el nombre viejo.
begin;

do $$
declare ok boolean; op text; stamped timestamptz;
begin
  -- Valor de fábrica: venta.
  insert into properties (id, title, type, price, status, active, main_image, zone, address, area_m2, code, lat, lng)
  values ('00000000-0000-0000-0000-0000000000f1', 'Casa Op', 'casa', 1500000, 'disponible', true, 'x', 'Lerdo', 'Calle 1', 200, 'ACL-9901', 25.5, -103.4);
  select operation_type into op from properties where id = '00000000-0000-0000-0000-0000000000f1';
  assert op = 'venta', 'sin decir la operación, la propiedad es de venta';

  -- La restricción solo acepta venta y renta.
  begin update properties set operation_type = 'alquiler' where id = '00000000-0000-0000-0000-0000000000f1'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'un tipo de operación inventado no se guarda';
  update properties set operation_type = 'renta' where id = '00000000-0000-0000-0000-0000000000f1';
  select operation_type into op from properties where id = '00000000-0000-0000-0000-0000000000f1';
  assert op = 'renta', 'renta sigue valiendo';

  -- Compatibilidad temporal: el sitio viejo escribe «compra» y queda como «venta».
  update properties set operation_type = 'compra' where id = '00000000-0000-0000-0000-0000000000f1';
  select operation_type into op from properties where id = '00000000-0000-0000-0000-0000000000f1';
  assert op = 'venta', 'lo que escriba «compra» queda como «venta»';

  insert into properties (id, title, type, operation_type, price, status, active, main_image, zone, address, area_m2, code, lat, lng)
  values ('00000000-0000-0000-0000-0000000000f2', 'Casa Op 2', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Lerdo', 'Calle 2', 200, 'ACL-9902', 25.5, -103.4);
  select operation_type into op from properties where id = '00000000-0000-0000-0000-0000000000f2';
  assert op = 'venta', 'insertar con «compra» también queda como «venta»';

  -- Cambiar solo el nombre de la operación no mueve updated_at (el disparador lo compara con la fila anterior).
  select updated_at into stamped from properties where id = '00000000-0000-0000-0000-0000000000f2';
  update properties set operation_type = 'compra' where id = '00000000-0000-0000-0000-0000000000f2';
  assert (select updated_at from properties where id = '00000000-0000-0000-0000-0000000000f2') = stamped, 'reescribir el mismo valor no marca la propiedad como modificada';
end $$;

rollback;
