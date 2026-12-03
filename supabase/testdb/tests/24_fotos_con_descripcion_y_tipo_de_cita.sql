-- Descripción y espacio por foto (image_meta) y tipo de cita (kind), migración 0136.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values ('00000000-0000-0000-0000-0000000000d1', 'Casa', 'casa', 'compra', 1, 'disponible', true, 'x', 'Centro', 'c1', 100, 'ACL-9601', 25.5, -103.4);

insert into advisors (id, name) values ('00000000-0000-0000-0000-0000000000d2', 'Asesor Prueba') on conflict (id) do nothing;

do $$
declare ok boolean;
begin
  assert (select image_meta = '{}'::jsonb from properties where id = '00000000-0000-0000-0000-0000000000d1'), 'image_meta parte vacío';
  update properties set image_meta = '{"a1b2c3d4": {"alt": "Cocina", "space": "cocina"}}'::jsonb where id = '00000000-0000-0000-0000-0000000000d1';
  assert (select image_meta -> 'a1b2c3d4' ->> 'space' = 'cocina' from properties where id = '00000000-0000-0000-0000-0000000000d1'), 'guarda la descripción de la foto';
  begin update properties set image_meta = '[]'::jsonb where id = '00000000-0000-0000-0000-0000000000d1'; ok := true;
  exception when check_violation then ok := false; end;
  assert not ok, 'image_meta es un objeto';

  -- Tipo de cita: una cita nueva sin tipo es «visita»; solo los cinco tipos.
  insert into agenda_citas (id, advisor_id, titulo, fecha) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d2', 'Cita', current_date);
  assert (select kind = 'visita' from agenda_citas where id = '00000000-0000-0000-0000-0000000000d3'), 'por omisión es visita';
  update agenda_citas set kind = 'firma' where id = '00000000-0000-0000-0000-0000000000d3';
  begin update agenda_citas set kind = 'cumpleaños' where id = '00000000-0000-0000-0000-0000000000d3'; ok := true;
  exception when check_violation then ok := false; end;
  assert not ok, 'un tipo de cita desconocido se rechaza';
end $$;

rollback;
