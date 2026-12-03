-- Renombrar una zona de una sola vez (0146): arrastra propiedades, desarrollos, alertas y prospectos; respeta permisos y nombres únicos.
begin;

insert into zones (id, name, price_per_m2) values
  ('00000000-0000-0000-0000-0000000000c1', 'Zona Vieja', 10000),
  ('00000000-0000-0000-0000-0000000000c2', 'Zona Otra', 12000);
insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng) values
  ('00000000-0000-0000-0000-0000000000d1', 'En vieja', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Zona Vieja', 'Calle 1', 200, 'ACL-9701', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000d2', 'En otra', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Zona Otra', 'Calle 2', 200, 'ACL-9702', 25.5, -103.4);
insert into developments (slug, name, zone, address, developer_name) values ('torre-vieja', 'Torre', 'Zona Vieja', 'Av 1', 'Constructora');
insert into property_alerts (kind, name, phone, criteria) values
  ('search', 'Con zona vieja', '8711110001', '{"zone":"Zona Vieja","max_price":2000000}'),
  ('search', 'Con zona otra', '8711110002', '{"zone":"Zona Otra"}'),
  ('search', 'Sin zona', '8711110003', '{"max_price":900000}');
insert into prospectos (name, search_criteria, interest_zones) values
  ('Principal', '{"zone":"Zona Vieja","type":"casa"}', '{}'),
  ('De interés', '{}', array['Zona Otra', 'Zona Vieja']),
  ('Ajeno', '{"zone":"Zona Otra"}', array['Zona Otra']);
insert into admin_roles (id, name, slug, sections) values
  ('00000000-0000-0000-0000-0000000000f3', 'Con zonas', 'con-zonas', array['zonas']),
  ('00000000-0000-0000-0000-0000000000f4', 'Sin zonas', 'sin-zonas', array['propiedades']);
insert into admin_access (email, role_id) values
  ('zonas@acl.mx', '00000000-0000-0000-0000-0000000000f3'),
  ('nozonas@acl.mx', '00000000-0000-0000-0000-0000000000f4');

-- Sin el apartado zonas: no puede (ni anónimo).
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'nozonas@acl.mx', true);
do $$
declare ok boolean;
begin
  begin perform rename_zone('00000000-0000-0000-0000-0000000000c1', 'Zona Nueva'); ok := true; exception when insufficient_privilege then ok := false; end;
  assert not ok, 'sin el apartado zonas no se renombra';
end $$;
reset role;
set local role anon;
do $$
declare ok boolean;
begin
  begin perform rename_zone('00000000-0000-0000-0000-0000000000c1', 'Zona Nueva'); ok := true; exception when insufficient_privilege then ok := false; end;
  assert not ok, 'un visitante no renombra zonas';
end $$;
reset role;
do $$ begin assert (select name from zones where id = '00000000-0000-0000-0000-0000000000c1') = 'Zona Vieja', 'nada cambió sin permiso'; end $$;

-- Con el apartado: todo se mueve junto.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'zonas@acl.mx', true);
do $$
declare ok boolean; r jsonb;
begin
  -- Nombre repetido: falla y NO se mueve nada (ni siquiera la propiedad).
  begin perform rename_zone('00000000-0000-0000-0000-0000000000c1', 'Zona Otra'); ok := true; exception when unique_violation then ok := false; end;
  assert not ok, 'un nombre repetido no se acepta';
  assert (select zone from properties where id = '00000000-0000-0000-0000-0000000000d1') = 'Zona Vieja', 'tras el rechazo la propiedad conserva su zona';

  begin perform rename_zone('00000000-0000-0000-0000-0000000000c1', '   '); ok := true; exception when invalid_parameter_value then ok := false; end;
  assert not ok, 'un nombre vacío no se acepta';
  begin perform rename_zone('00000000-0000-0000-0000-0000000000ff', 'X'); ok := true; exception when no_data_found then ok := false; end;
  assert not ok, 'una zona inexistente avisa';

  r := rename_zone('00000000-0000-0000-0000-0000000000c1', '  Zona Nueva ');
  assert r ->> 'name' = 'Zona Nueva', 'devuelve el nombre sin espacios';
  assert (r ->> 'properties')::int = 1 and (r ->> 'developments')::int = 1 and (r ->> 'alerts')::int = 1 and (r ->> 'prospects')::int = 2, 'cuenta lo que movió: ' || r::text;
end $$;
reset role;

do $$
begin
  assert (select name from zones where id = '00000000-0000-0000-0000-0000000000c1') = 'Zona Nueva', 'la zona se renombró';
  assert (select zone from properties where id = '00000000-0000-0000-0000-0000000000d1') = 'Zona Nueva', 'la propiedad la sigue';
  assert (select zone from properties where id = '00000000-0000-0000-0000-0000000000d2') = 'Zona Otra', 'la propiedad de otra zona no cambia';
  assert (select zone from developments where slug = 'torre-vieja') = 'Zona Nueva', 'el desarrollo la sigue';
  assert (select criteria ->> 'zone' from property_alerts where name = 'Con zona vieja') = 'Zona Nueva', 'la alerta la sigue';
  assert (select criteria ->> 'max_price' from property_alerts where name = 'Con zona vieja') = '2000000', 'la alerta conserva el resto de su criterio';
  assert (select criteria ->> 'zone' from property_alerts where name = 'Con zona otra') = 'Zona Otra', 'la alerta de otra zona no cambia';
  assert not (select criteria ? 'zone' from property_alerts where name = 'Sin zona'), 'una alerta sin zona sigue sin zona';
  assert (select search_criteria ->> 'zone' from prospectos where name = 'Principal') = 'Zona Nueva', 'el prospecto con esa zona principal la sigue';
  assert (select search_criteria ->> 'type' from prospectos where name = 'Principal') = 'casa', 'el prospecto conserva el resto de su criterio';
  assert (select interest_zones from prospectos where name = 'De interés') = array['Zona Otra', 'Zona Nueva'], 'la zona de interés se reemplaza en su lugar';
  assert (select search_criteria ->> 'zone' from prospectos where name = 'Ajeno') = 'Zona Otra', 'otro prospecto no cambia';
end $$;

rollback;
