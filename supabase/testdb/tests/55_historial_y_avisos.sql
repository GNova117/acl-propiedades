-- 0171: precios de unidades anotados, reasignar no falla, y las tablas nuevas quedan cerradas.
begin;
do $$
declare
  d uuid;
  a uuid;
  p uuid;
begin
  assert (select relrowsecurity from pg_class where oid = 'property_trash_notes'::regclass), 'papelera sin RLS';
  assert (select relrowsecurity from pg_class where oid = 'property_publications'::regclass), 'publicaciones sin RLS';
  assert not has_table_privilege('authenticated', 'development_price_log', 'insert'), 'nadie escribe precios a mano';
  assert not has_function_privilege('anon', 'get_property_edits(uuid)', 'execute'), 'el historial no es público';
  assert not has_function_privilege('anon', 'visit_reports(uuid[])', 'execute'), 'los informes no son públicos';

  insert into developments (slug, name, zone, developer_name, units)
  values ('prueba-0171', 'Prueba 0171', 'Centro', 'Prueba', '[{"number":"1","price":100},{"number":"2","price":200}]') returning id into d;
  update developments set units = '[{"number":"1","price":150},{"number":"2","price":200}]' where id = d;
  assert (select count(*) from development_price_log where development_id = d and unit = '1' and new_price = 150) = 1, 'el cambio de precio se anota';
  assert (select count(*) from development_price_log where development_id = d) = 1, 'solo la unidad que cambió';

  insert into advisors (name) values ('Asesora de prueba 0171') returning id into a;
  insert into prospectos (name, phone, source, stage) values ('Prospecto 0171', '8710000171', 'manual', 'nuevo') returning id into p;
  update prospectos set advisor_id = a where id = p;
  assert (select advisor_id from prospectos where id = p) = a, 'la reasignación se guarda';
end $$;
rollback;
