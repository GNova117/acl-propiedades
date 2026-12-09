-- Formas de pago y apartados de desarrollos (0159): los planes y el apartado se validan en la base; un apartado mueve el
-- estatus de la unidad (apartada → vendida o de vuelta a disponible); solo uno vigente por unidad; no se aparta lo que no
-- existe ni lo vendido; solo quien tiene Propiedades ve y maneja los apartados (con nombre y teléfono), nunca el público;
-- la visita de solo lectura no escribe; y ARCO los encuentra por teléfono.
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-0000000004a1', 'jefa-dev@ejemplo.mx'),
  ('aaaaaaaa-0000-0000-0000-0000000004a2', 'visita-dev@ejemplo.mx'),
  ('aaaaaaaa-0000-0000-0000-0000000004a3', 'agenda-dev@ejemplo.mx');

insert into admin_roles (slug, name, sections) values ('solo_agenda_dev', 'Solo agenda', array['agenda']);
insert into admin_access (email, role_id) values
  ('jefa-dev@ejemplo.mx', (select id from admin_roles where slug = 'admin')),
  ('visita-dev@ejemplo.mx', (select id from admin_roles where slug = 'visita')),
  ('agenda-dev@ejemplo.mx', (select id from admin_roles where slug = 'solo_agenda_dev'));

insert into developments (id, slug, name, zone, developer_name, published, units, payment_plans, reservation_amount, reservation_days) values (
  '00000000-0000-0000-0000-0000000004d1', 'torre-apartados', 'Torre Apartados', 'Torreón', 'Constructora QA', true,
  '[{"number": "101", "status": "disponible", "price": 1800000},
    {"number": "102", "status": "disponible", "price": 1900000},
    {"number": "103", "status": "vendida", "price": 2000000}]'::jsonb,
  '[{"name": "Preventa", "down_pct": 20, "months": 12, "monthly_pct": 30, "discount_pct": 0}]'::jsonb,
  20000, 7
);

-- Validaciones de las formas de pago.
do $$
begin
  begin
    update developments set payment_plans = '{"name": "no es lista"}'::jsonb where id = '00000000-0000-0000-0000-0000000004d1';
    assert false, 'payment_plans que no es lista: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    update developments set payment_plans = (select jsonb_agg(jsonb_build_object('name', 'P' || g)) from generate_series(1, 6) g)
    where id = '00000000-0000-0000-0000-0000000004d1';
    assert false, 'más de 5 planes: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    update developments set reservation_amount = -1 where id = '00000000-0000-0000-0000-0000000004d1';
    assert false, 'apartado negativo: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    update developments set reservation_days = 0 where id = '00000000-0000-0000-0000-0000000004d1';
    assert false, 'apartado de 0 días: debe rechazarse';
  exception when check_violation then null;
  end;
end $$;

-- La jefa (con Propiedades) aparta, concreta y libera.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000004a1","email":"jefa-dev@ejemplo.mx","role":"authenticated"}', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

insert into development_holds (id, development_id, unit_number, buyer_name, buyer_phone, amount, due_date)
values ('00000000-0000-0000-0000-0000000004e1', '00000000-0000-0000-0000-0000000004d1', '101', 'Comprador QA', '871 555 0101', 20000, current_date + 7);

do $$
declare
  unit_status text;
begin
  select u ->> 'status' into unit_status from developments d, jsonb_array_elements(d.units) u
  where d.id = '00000000-0000-0000-0000-0000000004d1' and u ->> 'number' = '101';
  assert unit_status = 'apartada', 'al apartar, la unidad queda apartada (quedó ' || coalesce(unit_status, 'null') || ')';

  begin
    insert into development_holds (development_id, unit_number, buyer_name, amount, due_date)
    values ('00000000-0000-0000-0000-0000000004d1', '101', 'Otro', 10000, current_date + 3);
    assert false, 'un segundo apartado vigente de la misma unidad: debe rechazarse';
  exception when unique_violation then null;
  end;
  begin
    insert into development_holds (development_id, unit_number, buyer_name, amount, due_date)
    values ('00000000-0000-0000-0000-0000000004d1', '999', 'Otro', 10000, current_date + 3);
    assert false, 'una unidad que no existe: debe rechazarse';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into development_holds (development_id, unit_number, buyer_name, amount, due_date)
    values ('00000000-0000-0000-0000-0000000004d1', '103', 'Otro', 10000, current_date + 3);
    assert false, 'una unidad vendida: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into development_holds (development_id, unit_number, buyer_name, amount, due_date)
    values ('00000000-0000-0000-0000-0000000004d1', '102', '  ', 10000, current_date + 3);
    assert false, 'sin nombre: debe rechazarse';
  exception when check_violation then null;
  end;
  begin
    insert into development_holds (development_id, unit_number, buyer_name, amount, due_date)
    values ('00000000-0000-0000-0000-0000000004d1', '102', 'Otro', -5, current_date + 3);
    assert false, 'monto negativo: debe rechazarse';
  exception when check_violation then null;
  end;
end $$;

update development_holds set status = 'concretado' where id = '00000000-0000-0000-0000-0000000004e1';
insert into development_holds (id, development_id, unit_number, buyer_name, amount, due_date)
values ('00000000-0000-0000-0000-0000000004e2', '00000000-0000-0000-0000-0000000004d1', '102', 'Se arrepiente', 10000, current_date - 2);
update development_holds set status = 'cancelado' where id = '00000000-0000-0000-0000-0000000004e2';

do $$
declare
  statuses jsonb;
begin
  select jsonb_object_agg(u ->> 'number', u ->> 'status') into statuses
  from developments d, jsonb_array_elements(d.units) u where d.id = '00000000-0000-0000-0000-0000000004d1';
  assert statuses ->> '101' = 'vendida', 'concretar el apartado deja la unidad vendida';
  assert statuses ->> '102' = 'disponible', 'cancelar el apartado regresa la unidad a disponible';
  assert statuses ->> '103' = 'vendida', 'las demás unidades no cambian';
  assert (select jsonb_array_length(units) from developments where id = '00000000-0000-0000-0000-0000000004d1') = 3, 'no se pierde ninguna unidad';
  assert (select units -> 0 ->> 'price' from developments where id = '00000000-0000-0000-0000-0000000004d1') = '1800000', 'ni sus otros datos';
  assert (select count(*) from development_holds) = 2, 'la jefa ve los apartados';
end $$;
reset role;

-- Alguien con sesión pero sin Propiedades no ve los apartados.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000004a3","email":"agenda-dev@ejemplo.mx","role":"authenticated"}', true);
do $$
begin
  assert (select count(*) from development_holds) = 0, 'sin el apartado Propiedades no se ven los apartados';
end $$;
reset role;

-- La visita de solo lectura ve, pero no escribe.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000004a2","email":"visita-dev@ejemplo.mx","role":"authenticated"}', true);
do $$
declare
  n int;
begin
  assert (select count(*) from development_holds) = 2, 'la visita (con Propiedades) ve los apartados';
  begin
    insert into development_holds (development_id, unit_number, buyer_name, amount, due_date)
    values ('00000000-0000-0000-0000-0000000004d1', '102', 'Visita', 1, current_date + 1);
    assert false, 'la visita no debe poder apartar';
  exception when insufficient_privilege then null;
  end;
  update development_holds set note = 'x' where id = '00000000-0000-0000-0000-0000000004e2';
  get diagnostics n = row_count;
  assert n = 0, 'la visita no debe poder modificar apartados';
end $$;
reset role;

-- El público no ve los apartados (ni el nombre ni el teléfono), pero sí las formas de pago del desarrollo publicado.
set local role anon;
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.role', 'anon', true);
do $$
declare
  n bigint;
begin
  begin
    select count(*) into n from development_holds;
  exception when insufficient_privilege then
    n := 0;
  end;
  assert n = 0, 'el público no ve apartados';
  assert (select payment_plans -> 0 ->> 'name' from developments where slug = 'torre-apartados') = 'Preventa', 'el público ve las formas de pago';
  assert (select reservation_amount from developments where slug = 'torre-apartados') = 20000, 'y lo que cuesta apartar';
end $$;
reset role;
select set_config('request.jwt.claim.role', '', true);

-- ARCO: el apartado se encuentra por teléfono y se anonimiza sin tocar el estatus de la unidad.
do $$
declare
  found jsonb;
begin
  found := arco_buscar('8715550101');
  assert jsonb_array_length(found -> 'development_holds' -> 'filas') = 1, 'ARCO encuentra el apartado del desarrollo por teléfono';
  perform arco_cancelar('8715550101', true);
  assert (select buyer_name from development_holds where id = '00000000-0000-0000-0000-0000000004e1') = 'Anonimizado', 'ARCO anonimiza el nombre';
  assert (select buyer_phone from development_holds where id = '00000000-0000-0000-0000-0000000004e1') is null, 'y quita el teléfono';
  assert (select u ->> 'status' from developments d, jsonb_array_elements(d.units) u
          where d.id = '00000000-0000-0000-0000-0000000004d1' and u ->> 'number' = '101') = 'vendida', 'la unidad sigue vendida';
end $$;

-- Borrar el desarrollo borra sus apartados.
delete from developments where id = '00000000-0000-0000-0000-0000000004d1';
do $$
begin
  assert (select count(*) from development_holds) = 0, 'borrar el desarrollo borra sus apartados';
end $$;

rollback;
