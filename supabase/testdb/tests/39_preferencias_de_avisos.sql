-- Preferencias de avisos (0149): cada quien ve y escribe solo la suya; el correo va en minúsculas.
begin;

insert into notification_preferences (email, muted) values
  ('ana@acl.test', '{push_messages}'),
  ('beto@acl.test', '{digest_agenda,digest_followups}');

do $$
begin
  begin
    insert into notification_preferences (email, muted) values ('Mayus@acl.test', '{}');
    assert false, 'un correo con mayúsculas debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into notification_preferences (email, muted) values ('muchos@acl.test', array(select 'k' || g from generate_series(1, 21) g));
    assert false, 'más de 20 avisos silenciados debe rechazarse';
  exception when check_violation then null;
  end;
end $$;

-- Un visitante no ve nada.
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
begin
  assert (select count(*) from notification_preferences) = 0, 'un visitante no ve preferencias';
end $$;
reset role;

-- Ana ve solo la suya, la puede cambiar y no puede escribir la de Beto.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"role":"authenticated","email":"ana@acl.test"}', true);
do $$
begin
  assert (select count(*) from notification_preferences) = 1, 'Ana ve una sola fila';
  assert (select email from notification_preferences) = 'ana@acl.test', 'y es la suya';
  update notification_preferences set muted = '{push_messages,push_prospects}' where email = 'ana@acl.test';
  assert (select cardinality(muted) from notification_preferences) = 2, 'Ana actualiza la suya';
  update notification_preferences set muted = '{}' where email = 'beto@acl.test';
  begin
    insert into notification_preferences (email, muted) values ('beto2@acl.test', '{}');
    assert false, 'no puede crear la fila de otra persona';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
begin
  assert (select cardinality(muted) from notification_preferences where email = 'beto@acl.test') = 2, 'la fila de Beto no cambió';
end $$;

rollback;
