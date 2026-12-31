-- 0179: folio consecutivo, fijo, y los ya emitidos se respetan.
begin;
do $$
declare
  a text;
  b text;
  i uuid;
begin
  insert into property_inspections (folio, direccion, inspector, estatus) values ('', 'Calle 1', 'QA', 'verde') returning folio, id into a, i;
  insert into property_inspections (folio, direccion, inspector, estatus) values ('', 'Calle 2', 'QA', 'verde') returning folio into b;
  assert a ~ '^INSP-[0-9]{5}$', 'formato';
  assert substring(b from 6)::int = substring(a from 6)::int + 1, 'consecutivo';
  update property_inspections set folio = 'OTRO' where id = i;
  assert (select folio from property_inspections where id = i) = a, 'no cambia';
  insert into property_inspections (folio, direccion, inspector, estatus) values ('INSP-20260101-AB12', 'Calle 3', 'QA', 'verde') returning folio into b;
  assert b = 'INSP-20260101-AB12', 'un folio anterior se respeta';
  insert into property_inspections (folio, direccion, inspector, estatus) values ('INSP-00900', 'Calle 4', 'QA', 'verde');
  insert into property_inspections (folio, direccion, inspector, estatus) values ('', 'Calle 5', 'QA', 'verde') returning folio into b;
  assert b = 'INSP-00901', 'sigue desde el mayor restaurado';
end $$;
rollback;
