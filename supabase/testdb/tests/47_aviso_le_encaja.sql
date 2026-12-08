-- Aviso push de «le encaja»: property_match_pushes recuerda cada novedad avisada (no se repite), la borra con su propiedad, solo la
-- función con la service role key la ve (RLS activa sin políticas), y el cron queda programado con el secreto de las funciones.
begin;

insert into properties (id, title, type, operation_type, price, area_m2, zone, address, lat, lng, status, active) values
  ('22222222-2222-2222-2222-222222222222', 'Casa Lerdo', 'casa', 'compra', 1500000, 120, 'Lerdo', 'Calle 1', 25.5, -103.4, 'disponible', true);

insert into property_match_pushes (property_id, kind, event_at) values ('22222222-2222-2222-2222-222222222222', 'new', '2026-12-01 10:00:00+00');

do $$
begin
  -- La misma novedad no se registra dos veces; una rebaja posterior (otro tipo o instante) sí.
  begin
    insert into property_match_pushes (property_id, kind, event_at) values ('22222222-2222-2222-2222-222222222222', 'new', '2026-12-01 10:00:00+00');
    assert false, 'la misma novedad no debe registrarse dos veces';
  exception when unique_violation then null;
  end;
  insert into property_match_pushes (property_id, kind, event_at) values ('22222222-2222-2222-2222-222222222222', 'priceDrop', '2026-12-01 12:00:00+00');
  assert (select count(*) from property_match_pushes) = 2, 'una rebaja es otra novedad';

  -- Solo «new» y «priceDrop».
  begin
    insert into property_match_pushes (property_id, kind, event_at) values ('22222222-2222-2222-2222-222222222222', 'otra', now());
    assert false, 'un tipo desconocido no debe pasar';
  exception when check_violation then null;
  end;
end $$;

-- Con sesión (o anónimo) no se ve ni se escribe nada: no hay políticas.
set local role authenticated;
do $$
begin
  assert (select count(*) from property_match_pushes) = 0, 'el personal con sesión no la lee (solo la función con service role)';
end $$;
reset role;

-- Borrar la propiedad borra sus avisos recordados.
delete from properties where id = '22222222-2222-2222-2222-222222222222';
do $$
begin
  assert (select count(*) from property_match_pushes) = 0, 'los avisos se van con su propiedad';
end $$;

rollback;
