-- Historial de precios de materiales (0147): el disparador registra el alta y cada cambio de precio, y solo eso.
begin;

insert into materials_catalog (id, name, unit_price_internal, unit_price_external) values
  ('00000000-0000-0000-0000-0000000000e1', 'Cemento', 200, 250),
  ('00000000-0000-0000-0000-0000000000e2', 'Sin precio', null, null);

do $$
declare n int;
begin
  assert (select count(*) from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1') = 1, 'el alta con precio deja una fila';
  assert (select count(*) from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e2') = 0, 'un alta sin precio no deja fila';

  update materials_catalog set name = 'Cemento gris' where id = '00000000-0000-0000-0000-0000000000e1';
  assert (select count(*) from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1') = 1, 'cambiar el nombre no registra un cambio de precio';

  update materials_catalog set unit_price_internal = 230 where id = '00000000-0000-0000-0000-0000000000e1';
  select count(*) into n from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1';
  assert n = 2, 'cambiar el precio interno registra una fila';
  assert (select previous_internal from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1' and previous_internal is not null) = 200, 'guarda el precio anterior';
  assert (select unit_price_internal from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1' and previous_internal = 200) = 230, 'y el nuevo';
  assert (select previous_external from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1' and previous_internal = 200) = 250, 'el externo anterior queda igual en la misma fila';

  update materials_catalog set unit_price_external = 300 where id = '00000000-0000-0000-0000-0000000000e1';
  assert (select count(*) from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1') = 3, 'cambiar el externo también registra';

  update materials_catalog set unit_price_internal = 230 where id = '00000000-0000-0000-0000-0000000000e1';
  assert (select count(*) from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1') = 3, 'guardar el mismo precio no registra nada';

  delete from materials_catalog where id = '00000000-0000-0000-0000-0000000000e1';
  assert (select count(*) from material_price_history where material_id = '00000000-0000-0000-0000-0000000000e1') = 0, 'borrar el material borra su historial';
end $$;

-- Quien no tiene sesión no lo lee.
insert into materials_catalog (id, name, unit_price_internal) values ('00000000-0000-0000-0000-0000000000e3', 'Arena', 100);
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
begin
  assert (select count(*) from material_price_history) = 0, 'un visitante no ve el historial (la política no le deja filas)';
end $$;
reset role;

rollback;
