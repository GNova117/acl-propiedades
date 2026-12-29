-- 0168: papelera de clientes y documentos, precio congelado al vender y «siempre queda un administrador».
begin;

insert into clients (id, name, type, phone) values ('00000000-0000-0000-0000-000000005201', 'Ana Prueba', 'comprador', '8711234567');
insert into client_documents (id, client_id, doc_type, file_path) values
  ('00000000-0000-0000-0000-000000005202', '00000000-0000-0000-0000-000000005201', 'ine', 'x/ine.jpg');
insert into client_portal_tokens (client_id, token, expires_at)
  values ('00000000-0000-0000-0000-000000005201', repeat('a', 32), now() + interval '1 day');

do $$
declare
  c uuid := '00000000-0000-0000-0000-000000005201';
  d uuid := '00000000-0000-0000-0000-000000005202';
begin
  update clients set deleted_at = now() where id = c;
  assert (select deleted_at is not null from clients_decrypted where id = c), 'la vista trae deleted_at';
  assert not (select bool_or(active) from client_portal_tokens where client_id = c), 'mandar a la papelera apaga el portal';
  assert exists (select 1 from client_documents where id = d), 'los documentos se conservan';
end $$;

-- Un documento va a la papelera y regresa igual.
insert into admin_access (email, role_id) values ('jefa52@ejemplo.mx', (select id from admin_roles where slug = 'admin'));
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'jefa52@ejemplo.mx', true),
       set_config('request.jwt.claims', '{"role":"authenticated","email":"jefa52@ejemplo.mx"}', true);
do $$
declare
  d uuid := '00000000-0000-0000-0000-000000005202';
begin
  perform trash_client_document(d);
  assert not exists (select 1 from client_documents where id = d), 'sale de la lista';
  assert exists (select 1 from client_documents_trash where id = d), 'queda en la papelera';
  perform restore_client_document(d);
  assert (select file_path = 'x/ine.jpg' and doc_type = 'ine' from client_documents where id = d), 'regresa completo';
  assert not exists (select 1 from client_documents_trash where id = d), 'sale de la papelera';
end $$;
reset role;

-- El precio de lista se queda como estaba al vender.
insert into properties (id, title, type, price, zone, area_m2, address, lat, lng)
  values ('00000000-0000-0000-0000-000000005203', 'Casa 52', 'casa', 1000000, 'Centro', 100, 'Calle 1', 25.5, -103.4);
insert into ventas (property_id, fecha_venta) values ('00000000-0000-0000-0000-000000005203', current_date);
update properties set price = 1500000 where id = '00000000-0000-0000-0000-000000005203';
do $$
begin
  assert (select precio_lista = 1000000 from ventas where property_id = '00000000-0000-0000-0000-000000005203'), 'precio congelado';
end $$;

-- No se puede dejar al panel sin administrador.
do $$
begin
  begin
    delete from admin_access where role_id in (select id from admin_roles where 'roles' = any(sections));
    assert false, 'no se puede borrar al último administrador';
  exception when check_violation then null;
  end;
  begin
    update admin_roles set sections = array_remove(sections, 'roles') where 'roles' = any(sections);
    assert false, 'no se le puede quitar el permiso al último rol administrador';
  exception when check_violation then null;
  end;
  delete from admin_access where email = 'jefa52@ejemplo.mx';
  assert not exists (select 1 from admin_access where email = 'jefa52@ejemplo.mx'), 'habiendo otro, sí se puede quitar';
end $$;

rollback;
