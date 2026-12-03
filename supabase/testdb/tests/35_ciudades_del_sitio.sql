-- Ciudades del sitio editables (0147): la base cuida la forma de la lista.
begin;

do $$
declare ok boolean;
begin
  insert into site_settings (key, value) values ('cities', '{"list":["Torreón","Gómez Palacio","Lerdo","Matamoros"]}'::jsonb);
  assert (select jsonb_array_length(value -> 'list') from site_settings where key = 'cities') = 4, 'se guarda una lista válida de ciudades';

  begin update site_settings set value = '{"list":[]}' where key = 'cities'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'una lista vacía no se guarda';
  begin update site_settings set value = '{"list":"Torreón"}' where key = 'cities'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'la lista debe ser un arreglo';
  begin update site_settings set value = '{"list":["Torreón",5]}' where key = 'cities'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'cada ciudad es texto';
  begin update site_settings set value = jsonb_build_object('list', jsonb_build_array(repeat('x', 41))) where key = 'cities'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'un nombre de más de 40 caracteres no se guarda';
  begin update site_settings set value = jsonb_build_object('list', (select jsonb_agg('c' || g) from generate_series(1, 13) g)) where key = 'cities'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'más de 12 ciudades no se guardan';
  assert (select jsonb_array_length(value -> 'list') from site_settings where key = 'cities') = 4, 'lo guardado antes no cambió';
end $$;

rollback;
