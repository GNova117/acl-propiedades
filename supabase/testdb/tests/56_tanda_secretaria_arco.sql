-- 0175: correcciones de Secretaría con constancia, fecha límite ARCO y accesos.
begin;

insert into secretaria_llaves (id, address, key_label, receiver_name) values ('00000000-0000-0000-0000-000000005301', 'Calle 1', 'P-01', 'Ana');

do $$
declare
  k uuid := '00000000-0000-0000-0000-000000005301';
begin
  update secretaria_llaves set returned_at = now(), signed_reception = true where id = k;
  assert (select jsonb_array_length(edits) = 0 from secretaria_llaves where id = k), 'devolver no es corregir';
  update secretaria_llaves set receiver_name = 'Ana López' where id = k;
  assert (select edits -> 0 -> 'before' ->> 'receiver_name' = 'Ana' from secretaria_llaves where id = k), 'se guarda cómo estaba';
  update secretaria_llaves set edits = '[]' where id = k;
  assert (select jsonb_array_length(edits) = 1 from secretaria_llaves where id = k), 'la constancia no se borra';

  -- 20 días hábiles desde el martes 29-12-2026: martes 26-01-2027.
  assert arco_fecha_limite(date '2026-12-29') = date '2027-01-26', 'fecha límite';
end $$;

insert into admin_access (email, role_id) values ('jefa53@ejemplo.mx', (select id from admin_roles where slug = 'admin'));
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'jefa53@ejemplo.mx', true),
       set_config('request.jwt.claims', '{"role":"authenticated","email":"jefa53@ejemplo.mx"}', true);
do $$
declare
  nuevo uuid;
begin
  nuevo := arco_registrar('ana@ejemplo.mx', 'rectificacion');
  assert (select status = 'abierta' and due_on > current_date from arco_requests where id = nuevo), 'queda abierta con fecha';
  perform arco_atender(nuevo);
  assert (select status = 'atendida' from arco_requests where id = nuevo), 'se marca atendida';
  perform * from admin_last_sign_ins();
end $$;
reset role;

rollback;
