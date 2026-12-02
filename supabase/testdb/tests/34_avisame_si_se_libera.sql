-- «Avísame si se libera» (0144): alertas de tipo 'available' solo para propiedades apartadas.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng) values
  ('00000000-0000-0000-0000-0000000000a1', 'Casa Apartada', 'casa', 'compra', 1500000, 'apartada', true, 'x', 'Lerdo', 'Calle 1', 200, 'ACL-9601', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000a2', 'Casa Libre', 'casa', 'compra', 1500000, 'disponible', true, 'x', 'Lerdo', 'Calle 2', 200, 'ACL-9602', 25.5, -103.4);

set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
do $$
declare r jsonb;
begin
  r := alert_subscribe('available', 'Ana', '8711112222', '{}'::jsonb, '00000000-0000-0000-0000-0000000000a1');
  assert r ->> 'ok' = 'true', 'se suscribe a una propiedad apartada: ' || r::text;
  r := alert_subscribe('available', 'Ana', '8711112222', '{}'::jsonb, '00000000-0000-0000-0000-0000000000a1');
  assert r ->> 'duplicate' = 'true', 'la misma persona no se suscribe dos veces';
  r := alert_subscribe('available', 'Ana', '8711112222', '{}'::jsonb, '00000000-0000-0000-0000-0000000000a2');
  assert r ->> 'error' = 'property_unavailable', 'una propiedad disponible no ofrece «si se libera»';
  r := alert_subscribe('price', 'Ana', '8711112222', '{}'::jsonb, '00000000-0000-0000-0000-0000000000a1');
  assert r ->> 'error' = 'property_unavailable', 'una apartada no ofrece alerta de precio (como antes)';
  r := alert_subscribe('price', 'Ana', '8711112222', '{}'::jsonb, '00000000-0000-0000-0000-0000000000a2');
  assert r ->> 'ok' = 'true', 'la alerta de precio de una disponible sigue igual';
  r := alert_subscribe('otra', 'Ana', '8711112222', '{}'::jsonb, null);
  assert r ->> 'error' = 'bad_kind', 'un tipo desconocido se rechaza';
end $$;
reset role;

do $$
begin
  assert (select count(*) from property_alerts where kind = 'available' and property_id = '00000000-0000-0000-0000-0000000000a1' and price_at_subscribe is null) = 1, 'la alerta queda ligada a la propiedad, sin precio';
end $$;

rollback;
