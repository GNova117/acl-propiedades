-- Conteo por zona para el filtro (0133) y nombres en inglés de amenidades y tipos.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values
  ('00000000-0000-0000-0000-0000000000b1', 'A', 'casa', 'compra', 1, 'disponible', true, 'x', 'Zona Prueba Uno', 'c1', 100, 'ACL-9501', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b2', 'B', 'casa', 'compra', 1, 'apartada', true, 'x', 'Zona Prueba Uno', 'c2', 100, 'ACL-9502', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b3', 'C', 'casa', 'compra', 1, 'vendida', true, 'x', 'Zona Prueba Uno', 'c3', 100, 'ACL-9503', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b4', 'D', 'casa', 'compra', 1, 'disponible', false, 'x', 'Zona Prueba Uno', 'c4', 100, 'ACL-9504', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b5', 'E', 'casa', 'compra', 1, 'disponible', true, 'x', 'Zona Prueba Dos', 'c5', 100, 'ACL-9505', 25.5, -103.4),
  ('00000000-0000-0000-0000-0000000000b6', 'F', 'nave_industrial', 'compra', 1, 'disponible', true, 'x', 'Zona Prueba Dos', 'c6', 100, 'ACL-9506', 25.5, -103.4);

do $$
declare counts jsonb;
begin
  counts := public_zone_counts();
  assert (counts -> 'Zona Prueba Uno' ->> 'casa')::int = 2, 'solo cuentan las activas disponibles o apartadas (no la vendida ni la inactiva)';
  assert (counts -> 'Zona Prueba Dos' ->> 'casa')::int = 1, 'otra zona, su propio total';
  assert (counts -> 'Zona Prueba Dos' ->> 'nave_industrial')::int = 1, 'cada tipo por separado, para que cada sección sume los suyos';
  assert counts ->> 'Zona Que No Existe' is null, 'una zona sin propiedades no sale';

  update amenities_catalog set label_en = 'Pool' where key = (select key from amenities_catalog limit 1);
  assert exists (select 1 from amenities_catalog where label_en = 'Pool'), 'la amenidad guarda su nombre en inglés';
end $$;

-- El conteo es público.
set local role anon;
do $$
begin
  assert (public_zone_counts() -> 'Zona Prueba Dos' ->> 'casa')::int = 1, 'anon puede pedir el conteo';
end $$;

rollback;
