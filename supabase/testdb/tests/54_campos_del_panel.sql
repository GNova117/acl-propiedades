-- 0173: columnas y tablas nuevas, y el cambio de asesor de un prospecto queda anotado.
begin;
do $$
declare
  a uuid;
  p uuid;
begin
  assert (select count(*) from information_schema.columns where table_schema = 'public'
          and (table_name, column_name) in (('contact_messages','handled_by'), ('prospectos','tags'), ('remodel_projects','status'),
            ('remodel_progress_entries','stage'), ('developments','brochure_url'), ('secretaria_llaves','property_id'))) = 6, 'faltan columnas';
  assert (select relrowsecurity from pg_class where oid = 'visit_report_sends'::regclass), 'visit_report_sends sin RLS';
  assert (select relrowsecurity from pg_class where oid = 'prospecto_asesores'::regclass), 'prospecto_asesores sin RLS';
  assert not has_table_privilege('authenticated', 'prospecto_asesores', 'insert'), 'nadie escribe a mano el historial';

  insert into advisors (name) values ('Asesora de prueba 0170') returning id into a;
  insert into prospectos (name, phone, source, stage) values ('Prospecto 0170', '8710000170', 'manual', 'nuevo') returning id into p;
  update prospectos set advisor_id = a where id = p;
  update prospectos set name = 'Prospecto 0170 b' where id = p;
  assert (select count(*) from prospecto_asesores where prospecto_id = p and advisor_id = a) = 1, 'el cambio de asesor se anota una vez';
end $$;
rollback;
