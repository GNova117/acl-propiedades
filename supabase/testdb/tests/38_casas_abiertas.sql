-- Casas abiertas (0150): el público solo ve las próximas de propiedades activas y disponibles; el horario se valida.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng) values
  ('00000000-0000-0000-0000-0000000000b1', 'Casa Libre', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Lerdo', 'Calle 1', 200, 'ACL-9701', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b2', 'Casa Apartada', 'casa', 'compra', 1500000, 'apartada', true, 'x', 'Lerdo', 'Calle 2', 200, 'ACL-9702', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b3', 'Casa Borrador', 'casa', 'compra', 1500000, 'disponible', false, 'x', 'Lerdo', 'Calle 3', 200, 'ACL-9703', 25.5, -103.4);

insert into open_houses (id, property_id, starts_at, ends_at, notes) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', now() + interval '2 days', now() + interval '2 days 3 hours', 'Entrada por el portón azul'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', now() - interval '3 days', now() - interval '3 days' + interval '3 hours', null),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b2', now() + interval '1 day', now() + interval '1 day 2 hours', null),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b3', now() + interval '1 day', now() + interval '1 day 2 hours', null);

-- Validaciones del horario.
do $$
begin
  begin
    insert into open_houses (property_id, starts_at, ends_at) values ('00000000-0000-0000-0000-0000000000b1', now(), now() - interval '1 hour');
    assert false, 'termina antes de empezar: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into open_houses (property_id, starts_at, ends_at) values ('00000000-0000-0000-0000-0000000000b1', now(), now() + interval '13 hours');
    assert false, 'más de 12 horas: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into open_houses (property_id, starts_at, ends_at, notes) values ('00000000-0000-0000-0000-0000000000b1', now(), now() + interval '1 hour', repeat('x', 201));
    assert false, 'nota de más de 200 caracteres: debe rechazarse';
  exception when check_violation then null;
  end;
end $$;

-- El público: solo la próxima de la propiedad disponible y activa.
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
begin
  assert (select count(*) from open_houses) = 1, 'el público ve una sola: la próxima de una propiedad disponible';
  assert (select id from open_houses) = '00000000-0000-0000-0000-0000000000c1', 'y es la correcta';
end $$;
reset role;

-- El personal con sesión ve todas, también las pasadas y las de borradores.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
do $$
begin
  assert (select count(*) from open_houses) = 4, 'el personal con sesión ve todas';
end $$;
reset role;

-- Borrar la propiedad borra sus casas abiertas.
delete from properties where id = '00000000-0000-0000-0000-0000000000b1';
do $$
begin
  assert (select count(*) from open_houses where property_id = '00000000-0000-0000-0000-0000000000b1') = 0, 'borrar la propiedad borra sus casas abiertas';
end $$;

rollback;
