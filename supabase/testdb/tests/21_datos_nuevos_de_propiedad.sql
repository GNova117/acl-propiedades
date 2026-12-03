-- Datos nuevos de la propiedad (0133): opcionales, con validaciones y un precio por m² que calcula la base.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values
  ('00000000-0000-0000-0000-0000000000f1', 'Casa', 'casa', 'compra', 2000000, 'disponible', true, 'x', 'Centro', 'Calle 1', 200, 'ACL-9301', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000f2', 'Terreno', 'terreno', 'compra', 1500000, 'disponible', true, 'x', 'Centro', 'Calle 2', 300, 'ACL-9302', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000f3', 'Sin superficie útil', 'casa', 'compra', 1000000, 'disponible', true, 'x', 'Centro', 'Calle 3', 0, 'ACL-9303', 25.5, -103.4);

do $$
declare v numeric; ok boolean;
begin
  -- Una propiedad existente no cambia: todo lo nuevo viene vacío.
  assert (select land_m2 is null and built_m2 is null and credit_types = '{}' and gated_community = false and has_elevator is null
          from properties where id = '00000000-0000-0000-0000-0000000000f1'), 'lo nuevo parte vacío';

  -- Precio por m²: con construcción captura usa la construcción; sin ella, la superficie principal.
  select price_per_m2 into v from properties where id = '00000000-0000-0000-0000-0000000000f1';
  assert v = 10000, 'casa sin construcción capturada: precio / area_m2';
  update properties set built_m2 = 160 where id = '00000000-0000-0000-0000-0000000000f1';
  select price_per_m2 into v from properties where id = '00000000-0000-0000-0000-0000000000f1';
  assert v = 12500, 'casa con construcción: precio / built_m2, % ', v;

  -- En un terreno cuenta el terreno, no la construcción.
  update properties set land_m2 = 250, built_m2 = 10 where id = '00000000-0000-0000-0000-0000000000f2';
  select price_per_m2 into v from properties where id = '00000000-0000-0000-0000-0000000000f2';
  assert v = 6000, 'terreno: precio / land_m2';

  -- Sin superficie no hay precio por m² (y no truena por dividir entre cero).
  assert (select price_per_m2 is null from properties where id = '00000000-0000-0000-0000-0000000000f3'), 'sin superficie, precio por m² nulo';

  -- Nadie lo escribe a mano.
  begin
    update properties set price_per_m2 = 1 where id = '00000000-0000-0000-0000-0000000000f1';
    ok := true;
  exception when others then ok := false;
  end;
  assert not ok, 'price_per_m2 es calculado: no se puede escribir';

  -- Créditos: solo los cuatro conocidos.
  update properties set credit_types = array['infonavit', 'contado'] where id = '00000000-0000-0000-0000-0000000000f1';
  begin
    update properties set credit_types = array['infonavit', 'otro'] where id = '00000000-0000-0000-0000-0000000000f1';
    ok := true;
  exception when check_violation then ok := false;
  end;
  assert not ok, 'un crédito desconocido se rechaza';

  -- Validaciones de rango.
  begin update properties set maintenance_fee = -1 where id = '00000000-0000-0000-0000-0000000000f1'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el mantenimiento no puede ser negativo';
  begin update properties set land_m2 = 0 where id = '00000000-0000-0000-0000-0000000000f1'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'los m² de terreno son positivos';
  begin update properties set min_lease_months = 0 where id = '00000000-0000-0000-0000-0000000000f1'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el plazo mínimo es de al menos un mes';

  -- Lo demás se guarda tal cual.
  update properties set gated_community = true, maintenance_fee = 1800, floor_number = 3, has_elevator = true,
    parking_assignment = 'Cajones 12 y 13', pets_allowed = false, furnished = true, rent_deposit = 15000, min_lease_months = 12,
    available_from = '2027-01-15', power_kva = 500, highway_distance_km = 2.5, customs_distance_km = 40, industrial_park = 'Parque Norte',
    lot_front_m = 10, lot_depth_m = 25, zoning = 'Habitacional', topography = 'Plano'
    where id = '00000000-0000-0000-0000-0000000000f1';
  assert (select gated_community and has_elevator and pets_allowed = false and available_from = date '2027-01-15' from properties where id = '00000000-0000-0000-0000-0000000000f1'), 'se guardan los datos nuevos';
end $$;

rollback;
