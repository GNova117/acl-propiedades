-- Destacar a mano, papelera, archivo automático de vendidas, propietario ligado y preguntas propias (0132).
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values
  ('00000000-0000-0000-0000-0000000000a1', 'Vendida vieja', 'casa', 'compra', 900000, 'vendida', true, 'x', 'Centro', 'Calle 1', 100, 'ACL-9401', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000a2', 'Vendida reciente', 'casa', 'compra', 900000, 'vendida', true, 'x', 'Centro', 'Calle 2', 100, 'ACL-9402', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000a3', 'Disponible', 'casa', 'compra', 900000, 'disponible', true, 'x', 'Centro', 'Calle 3', 100, 'ACL-9403', 25.5, -103.4);

insert into ventas (property_id, fecha_venta) values
  ('00000000-0000-0000-0000-0000000000a1', current_date - 400),
  ('00000000-0000-0000-0000-0000000000a2', current_date - 10);

insert into clients (id, name, type) values ('00000000-0000-0000-0000-0000000000c1', 'Dueño Demo', 'vendedor');

-- La corrida diaria solo la hace la service role (o el dueño de la base, desde pg_cron).
select set_config('request.jwt.claim.role', 'service_role', true);

do $$
declare ok boolean; n integer; ids uuid[];
begin
  -- Lo nuevo parte vacío.
  assert (select featured_at is null and deleted_at is null and archived_at is null and faqs = '[]'::jsonb
          from properties where id = '00000000-0000-0000-0000-0000000000a3'), 'lo nuevo parte vacío';

  -- Preguntas propias: arreglo, hasta 10.
  update properties set faqs = '[{"q":"¿Acepta crédito?","a":"Sí"}]'::jsonb where id = '00000000-0000-0000-0000-0000000000a3';
  begin update properties set faqs = '{"q":"x"}'::jsonb where id = '00000000-0000-0000-0000-0000000000a3'; ok := true;
  exception when check_violation then ok := false; end;
  assert not ok, 'faqs debe ser un arreglo';
  begin
    update properties set faqs = (select jsonb_agg(jsonb_build_object('q', i, 'a', i)) from generate_series(1, 11) i) where id = '00000000-0000-0000-0000-0000000000a3';
    ok := true;
  exception when check_violation then ok := false; end;
  assert not ok, 'no más de 10 preguntas';

  -- Vencidas: solo la vendida con venta de hace más de N días.
  select array_agg(id) into ids from ventas_por_archivar(180);
  assert ids = array['00000000-0000-0000-0000-0000000000a1']::uuid[], 'solo la vendida vieja vence a 180 días';
  select array_agg(id order by id) into ids from ventas_por_archivar(30);
  assert ids = array['00000000-0000-0000-0000-0000000000a1']::uuid[], 'a 30 días la de hace 10 días no vence';

  -- Apagada (por omisión): la corrida no archiva nada.
  assert (select not enabled and days = 180 from property_archive_rule), 'la regla parte apagada, a 180 días';
  assert archivar_vendidas() = 0, 'apagada no archiva';
  assert (select active from properties where id = '00000000-0000-0000-0000-0000000000a1'), 'sigue activa';

  -- Encendida: archiva la vencida y deja marca; la reciente y la disponible no se tocan.
  update property_archive_rule set enabled = true;
  n := archivar_vendidas();
  assert n = 1, 'archiva una';
  assert (select not active and archived_at is not null from properties where id = '00000000-0000-0000-0000-0000000000a1'), 'la vieja queda archivada';
  assert (select active and archived_at is null from properties where id = '00000000-0000-0000-0000-0000000000a2'), 'la reciente no se toca';
  assert (select active from properties where id = '00000000-0000-0000-0000-0000000000a3'), 'la disponible no se toca';
  assert archivar_vendidas() = 0, 'una segunda corrida no vuelve a archivar';

  -- El plazo mínimo es de 30 días.
  begin update property_archive_rule set days = 5; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'plazo mínimo de 30 días';

  -- Propietario: uno por propiedad; se va con el cliente.
  insert into property_owners (property_id, client_id) values ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c1');
  begin insert into property_owners (property_id, client_id) values ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c1'); ok := true;
  exception when unique_violation then ok := false; end;
  assert not ok, 'un solo propietario por propiedad';
  delete from clients where id = '00000000-0000-0000-0000-0000000000c1';
  assert not exists (select 1 from property_owners where property_id = '00000000-0000-0000-0000-0000000000a3'), 'sin cliente no hay propietario';
end $$;

-- El público no ve al propietario ni la regla.
set local role anon;
do $$
declare denied boolean;
begin
  begin perform 1 from property_owners limit 1; denied := false; exception when insufficient_privilege then denied := true; end;
  assert denied, 'anon no lee property_owners';
  begin perform 1 from property_archive_rule limit 1; denied := false; exception when insufficient_privilege then denied := true; end;
  assert denied, 'anon no lee property_archive_rule';
end $$;

rollback;
