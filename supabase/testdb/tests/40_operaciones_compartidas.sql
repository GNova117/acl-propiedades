-- Operaciones compartidas (0150): validaciones de la tabla y acceso solo con el apartado Reportes.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng) values
  ('00000000-0000-0000-0000-0000000000d1', 'Casa Compartida', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Lerdo', 'Calle 1', 200, 'ACL-9801', 25.5, -103.4);

insert into shared_operations (id, property_id, partner_name, role, partner_pct) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000d1', 'Inmobiliaria Norte', 'traen_comprador', 50);

do $$
begin
  begin
    insert into shared_operations (property_label, partner_name, role, partner_pct) values ('Casa externa', 'X', 'otro', 50);
    assert false, 'un rol desconocido debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into shared_operations (property_label, partner_name, role, partner_pct) values ('Casa externa', 'X', 'traen_comprador', 0);
    assert false, '0 % debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into shared_operations (property_label, partner_name, role, partner_pct) values ('Casa externa', 'X', 'traen_comprador', 101);
    assert false, 'más de 100 % debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into shared_operations (partner_name, role, partner_pct) values ('Sin propiedad', 'traen_comprador', 50);
    assert false, 'sin propiedad ni descripción debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into shared_operations (property_label, partner_name, role, partner_pct, status) values ('Casa externa', 'X', 'traen_comprador', 50, 'cerrada');
    assert false, 'cerrada sin monto de comisión debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into shared_operations (property_label, partner_name, role, partner_pct, status, commission_amount) values ('Casa externa', 'X', 'traen_comprador', 50, 'pagada', 1000);
    assert false, 'pagada sin fecha de pago debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into shared_operations (property_label, partner_name, role, partner_pct, paid_on) values ('Casa externa', 'X', 'traen_comprador', 50, current_date);
    assert false, 'una fecha de pago sin estar pagada debe rechazarse';
  exception when check_violation then null;
  end;
  insert into shared_operations (property_label, partner_name, role, partner_pct, status, commission_amount, paid_on)
    values ('Casa externa', 'Asesor Sur', 'traen_propiedad', 40, 'pagada', 30000, current_date);
end $$;

-- Un visitante no ve nada.
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
begin
  assert (select count(*) from shared_operations) = 0, 'un visitante no ve operaciones compartidas';
end $$;
reset role;

-- Alguien con sesión pero sin el apartado Reportes tampoco.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"role":"authenticated","email":"sin-permiso@acl.test"}', true);
do $$
begin
  assert (select count(*) from shared_operations) = 0, 'sin apartado reportes no se ven';
end $$;
reset role;

rollback;
