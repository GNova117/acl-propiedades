-- 0161: los locales comerciales tienen apartado propio (/locales-comerciales) y su tipo está en el catálogo. Si un local se
-- dio de alta con otra clave parecida (`locales`), al volver a correr la migración pasa a `local_comercial` y esa clave vacía
-- se quita del catálogo; una clave que no es de locales no se toca.
begin;
insert into property_types (key, label) values ('locales', 'Locales'), ('bodega', 'Bodega') on conflict (key) do nothing;
insert into properties (title, type, price, area_m2, zone, address, lat, lng, code, active) values
  ('Local en plaza', 'locales', 1, 1, 'Torreón', 'x', 25, -103, 'ACL-9101', true),
  ('Bodega chica', 'bodega', 1, 1, 'Torreón', 'x', 25, -103, 'ACL-9102', true);
\ir ../../migrations/0161_locales_comerciales_con_apartado_propio.sql
do $$
begin
  assert exists (select 1 from property_types where key = 'local_comercial'), 'falta el tipo local_comercial';
  assert (select type from properties where code = 'ACL-9101') = 'local_comercial', 'el local no pasó a local_comercial';
  assert not exists (select 1 from property_types where key = 'locales'), 'la clave vacía «locales» sigue en el catálogo';
  assert (select type from properties where code = 'ACL-9102') = 'bodega', 'se movió una propiedad que no es local';
  assert exists (select 1 from property_types where key = 'bodega'), 'se borró un tipo que no es de locales';
end $$;
rollback;
