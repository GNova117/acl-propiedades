-- 0170: historial de tarifas, versiones de plantillas y antes/después en Actividad.
begin;

insert into expense_concepts (id, municipality, profile, name, kind, value) values ('00000000-0000-0000-0000-000000005401', 'Torreón', 'comprador', 'Notaría', 'percent', 2);
update expense_concepts set value = 3, vigente_desde = '2027-01-01' where id = '00000000-0000-0000-0000-000000005401';

insert into document_templates (id, name, body) values ('00000000-0000-0000-0000-000000005402', 'Contrato', 'v0');

insert into zones (id, name, price_per_m2) values ('00000000-0000-0000-0000-000000005403', 'Zona 54', 100);
update zones set price_per_m2 = 200 where id = '00000000-0000-0000-0000-000000005403';

do $$
declare
  t uuid := '00000000-0000-0000-0000-000000005402';
  i int;
begin
  assert (select count(*) = 1 and max(value) = 2 from expense_concept_history where concept_id = '00000000-0000-0000-0000-000000005401'), 'guarda la tarifa anterior';
  for i in 1..7 loop
    update document_templates set body = 'v' || i where id = t;
  end loop;
  assert (select jsonb_array_length(versions) = 5 from document_templates where id = t), 'solo cinco versiones';
  assert (select versions -> 0 ->> 'body' = 'v6' from document_templates where id = t), 'la más reciente primero';
  update document_templates set versions = '[]' where id = t;
  assert (select jsonb_array_length(versions) = 5 from document_templates where id = t), 'no se borran a mano';
  assert (select diff -> 'price_per_m2' = '[100, 200]'::jsonb from audit_log where row_id = '00000000-0000-0000-0000-000000005403' and action = 'UPDATE'), 'antes y después';
end $$;

rollback;
