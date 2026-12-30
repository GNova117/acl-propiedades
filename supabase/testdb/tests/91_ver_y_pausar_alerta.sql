-- La página de baja: con el token se ve qué alerta es y se pausa 30 días; sin él, nada.
begin;

insert into property_alerts (kind, name, phone, criteria, unsubscribe_token) values
  ('search', 'Ana', '528710000000', '{"type":"casa"}', 'token-prueba-91');

set local role anon;
do $$
begin
  assert alert_describe('token-prueba-91')->'criteria'->>'type' = 'casa', 'dice qué se buscaba';
  assert not (alert_describe('token-prueba-91') ? 'phone'), 'sin teléfono';
  assert alert_describe('otro') is null, 'un token que no existe no da nada';
  assert (alert_pause('token-prueba-91')->>'ok')::boolean, 'se pausa';
  assert not (alert_pause('otro')->>'ok')::boolean, 'un token que no existe no pausa';
  assert (alert_describe('token-prueba-91')->>'paused_until')::timestamptz > now() + interval '29 days', 'queda pausada 30 días';
end $$;
reset role;

rollback;
