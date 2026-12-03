-- Enlace de avance de obra (0151): validaciones del token y la vigencia, y que el público no lo lea.
begin;

insert into remodel_projects (id, name, area_m2) values ('00000000-0000-0000-0000-0000000000f1', 'Remodelación QA', 80);

insert into remodel_share_links (token, remodel_project_id, expires_at) values
  ('0123456789abcdef0123456789abcdef', '00000000-0000-0000-0000-0000000000f1', now() + interval '30 days');

do $$
begin
  begin
    insert into remodel_share_links (token, remodel_project_id, expires_at) values ('corto', '00000000-0000-0000-0000-0000000000f1', now() + interval '1 day');
    assert false, 'un token que no es de 32 hex debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into remodel_share_links (token, remodel_project_id, expires_at) values ('ABCDEF0123456789abcdef0123456789', '00000000-0000-0000-0000-0000000000f1', now() + interval '1 day');
    assert false, 'un token con mayúsculas debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into remodel_share_links (token, remodel_project_id, expires_at) values ('fedcba9876543210fedcba9876543210', '00000000-0000-0000-0000-0000000000f1', now() - interval '1 day');
    assert false, 'una vigencia ya vencida al crearse debe rechazarse';
  exception when check_violation then null;
  end;
end $$;

-- El público no ve los enlaces (la función edge usa la service role).
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
begin
  assert (select count(*) from remodel_share_links) = 0, 'un visitante no ve enlaces';
end $$;
reset role;

-- Alguien con sesión pero sin el apartado Remodelaciones tampoco.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"role":"authenticated","email":"sin-permiso@acl.test"}', true);
do $$
begin
  assert (select count(*) from remodel_share_links) = 0, 'sin el apartado no se ven';
end $$;
reset role;

-- Borrar el proyecto borra sus enlaces.
delete from remodel_projects where id = '00000000-0000-0000-0000-0000000000f1';
do $$
begin
  assert (select count(*) from remodel_share_links) = 0, 'borrar el proyecto borra sus enlaces';
end $$;

rollback;
