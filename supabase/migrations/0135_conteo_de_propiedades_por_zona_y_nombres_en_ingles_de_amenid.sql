
-- ─────────────────────────────────────────────
-- Conteo de propiedades por zona y nombres en inglés de amenidades y tipos (2026-12-02)
-- Auditoría 401 y 172.
-- · 401 `public_zone_counts()`: cuántas propiedades ofrecidas (activas, disponibles o apartadas) hay en cada zona y de cada tipo —
--   { zona: { casa: 2, nave_industrial: 1 } }— para el filtro («Senderos (4)»). Por tipo porque cada sección del sitio (propiedades,
--   naves, terrenos) lista solo los suyos y el número debe coincidir con lo que se ve. Es un conteo en la base: sin esto cada número
--   pediría el catálogo completo. Solo devuelve nombres de zona, tipos y totales, nada de las propiedades.
-- · 172 `label_en`: el nombre en inglés de cada amenidad y de cada tipo de propiedad que da de alta el equipo (los cuatro tipos de fábrica
--   ya se traducen en el sitio). Vacío = se muestra el nombre en español en inglés también.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table amenities_catalog add column if not exists label_en text;
alter table property_types add column if not exists label_en text;

create or replace function public_zone_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(zone, by_type), '{}'::jsonb)
  from (
    select zone, jsonb_object_agg(type, n) as by_type
    from (
      select zone, type, count(*)::int as n
      from properties
      where active and status in ('disponible', 'apartada')
      group by zone, type
    ) per_type
    group by zone
  ) per_zone;
$$;

revoke all on function public_zone_counts() from public;
grant execute on function public_zone_counts() to anon, authenticated;
