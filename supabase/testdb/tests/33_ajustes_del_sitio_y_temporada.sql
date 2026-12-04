-- Ajustes del sitio con interruptor de temporada (0145).
begin;

insert into site_settings (key, value) values ('season', '{"mode":"off"}'::jsonb);
insert into admin_roles (id, name, slug, sections) values
  ('00000000-0000-0000-0000-0000000000f1', 'Con sitio', 'con-sitio', array['sitio']),
  ('00000000-0000-0000-0000-0000000000f2', 'Sin sitio', 'sin-sitio', array['propiedades']);
insert into admin_access (email, role_id) values
  ('con@acl.mx', '00000000-0000-0000-0000-0000000000f1'),
  ('sin@acl.mx', '00000000-0000-0000-0000-0000000000f2');

do $$
declare ok boolean;
begin
  assert (select 'sitio' = any(sections) from admin_roles where slug = 'admin'), 'el rol Administrador recibe el apartado sitio';
  begin insert into site_settings (key, value) values ('season', '{"mode":"Navidad!"}'::jsonb); ok := true; exception when check_violation or unique_violation then ok := false; end;
  assert not ok, 'un modo de temporada inválido o repetido no se guarda';
  begin insert into site_settings (key, value) values ('Mala Clave', '{}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'la clave solo lleva minúsculas y guion bajo';
end $$;

-- El público lee, pero no escribe.
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
declare ok boolean;
begin
  assert (select value ->> 'mode' from site_settings where key = 'season') = 'off', 'cualquiera lee los ajustes';
  begin update site_settings set value = '{"mode":"auto"}' where key = 'season'; exception when insufficient_privilege then null; end;
  assert (select value ->> 'mode' from site_settings where key = 'season') = 'off', 'anon no puede cambiar ajustes';
end $$;
reset role;

-- Con sesión pero sin el apartado: lee, pero no cambia (la política no deja la fila).
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'sin@acl.mx', true);
do $$
declare ok boolean;
begin
  update site_settings set value = '{"mode":"auto"}' where key = 'season';
  assert (select value ->> 'mode' from site_settings where key = 'season') = 'off', 'sin el apartado sitio no se cambia el ajuste';
  begin insert into site_settings (key, value) values ('otro', '{}'); ok := true; exception when insufficient_privilege then ok := false; end;
  assert not ok, 'sin el apartado sitio no se crean ajustes';
end $$;
reset role;

-- Con el apartado sitio sí.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'con@acl.mx', true);
do $$
begin
  update site_settings set value = '{"mode":"halloween"}', updated_by = 'con@acl.mx' where key = 'season';
  assert (select value ->> 'mode' from site_settings where key = 'season') = 'halloween', 'con el apartado sitio se cambia el ajuste';
  insert into site_settings (key, value) values ('otro', '{"x":1}');
  assert exists (select 1 from site_settings where key = 'otro'), 'con el apartado sitio se crean ajustes';
end $$;
reset role;

rollback;
