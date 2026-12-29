-- job_runs: la escribe la función con la service role key; con sesión sin el apartado «roles» no se ve ni se cambia nada.
begin;

insert into job_runs (job) values ('alertas-propiedades');

set local role authenticated;
do $$
begin
  assert (select count(*) from job_runs) = 0, 'sin el apartado roles no se lee';
  begin
    insert into job_runs (job) values ('otra');
    assert false, 'con sesión no se escribe';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
begin
  begin
    insert into job_runs (job) values ('Nombre raro');
    assert false, 'el nombre del trabajo va en minúsculas y guiones';
  exception when check_violation then null;
  end;
end $$;

rollback;
