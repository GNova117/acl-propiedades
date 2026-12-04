-- ─────────────────────────────────────────────
-- La operación de venta se llama «venta» y no «compra» (2026-12-03)
--
-- Auditoría 481: `properties.operation_type` guardaba `compra` para las ventas (la 0012 lo había pasado de «venta» a «compra» y la 0013
-- lo dejó así). Desde el punto de vista del cliente que ve la ficha eso es una venta; el nombre viejo confundía al leer la base y los
-- reportes. Esta migración renombra el valor en las tres partes donde vive y deja una compatibilidad TEMPORAL para el momento de la
-- publicación del sitio:
--
--   1. properties.operation_type: 'compra' → 'venta' (restricción nueva y valor de fábrica 'venta').
--   2. property_alerts.criteria y prospectos.search_criteria (jsonb): operation_type 'compra' → 'venta'.
--   3. Disparador de compatibilidad: mientras haya una versión vieja del sitio abierta o sin actualizar, lo que escriba `compra` en una
--      propiedad se guarda como `venta` en lugar de fallar contra la restricción. Se puede quitar con `drop trigger` +
--      `drop function` cuando ya no queden pestañas viejas (basta con unos días).
--
-- ORDEN AL PUBLICAR: primero esta migración, después el sitio (el sitio nuevo ya manda `venta`, que la restricción vieja NO aceptaría)
-- y se vuelve a desplegar la función alertas-propiedades. La coincidencia de alertas del sitio y de la función acepta los dos nombres.
-- (re-ejecutable: ya no habrá filas con 'compra' la segunda vez)
-- ─────────────────────────────────────────────

-- 1. Propiedades. El cambio de `operation_type` no cuenta como «se modificó la propiedad» (no mueve `updated_at`, que alimenta
--    «sin movimiento» y el orden del panel), así que se apaga un momento el disparador que lo estampa.
alter table properties drop constraint if exists properties_operation_type_check;
alter table properties disable trigger trg_properties_touch_updated_at;
update properties set operation_type = 'venta' where operation_type = 'compra';
alter table properties enable trigger trg_properties_touch_updated_at;
alter table properties add constraint properties_operation_type_check check (operation_type in ('venta', 'renta'));
alter table properties alter column operation_type set default 'venta';

-- 2. Criterios guardados (alertas del sitio y «qué busca» del prospecto).
update property_alerts set criteria = jsonb_set(criteria, '{operation_type}', '"venta"') where criteria ->> 'operation_type' = 'compra';
update prospectos set search_criteria = jsonb_set(search_criteria, '{operation_type}', '"venta"') where search_criteria ->> 'operation_type' = 'compra';

-- 3. Compatibilidad temporal con el sitio anterior (ver arriba). Corre antes de la revisión de la restricción.
create or replace function properties_operation_venta_compat()
returns trigger
language plpgsql
as $$
begin
  if new.operation_type = 'compra' then
    new.operation_type := 'venta';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_a_operation_venta on properties;
create trigger trg_properties_a_operation_venta
  before insert or update of operation_type on properties
  for each row execute function properties_operation_venta_compat();
