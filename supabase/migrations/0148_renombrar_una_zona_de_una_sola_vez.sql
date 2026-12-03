
-- ─────────────────────────────────────────────
-- Renombrar una zona de una sola vez, con todo lo que la nombra (2026-12-03)
-- Auditoría 504: la zona se guarda como texto en cada propiedad. Renombrarla desde el panel hacía dos peticiones sueltas (sin
-- transacción: si la segunda fallaba, quedaba a medias) y no tocaba las alertas de los clientes ni las zonas de interés de los
-- prospectos, que dejaban de coincidir con las propiedades.
-- · `rename_zone(p_id, p_name)`: cambia el nombre de la zona y, en la MISMA transacción, el de sus propiedades, desarrollos, alertas
--   de búsqueda (criterio «zona») y prospectos (criterio «zona» y zonas de interés). Devuelve cuántos registros movió.
-- · Solo la ejecuta quien tiene el apartado `zonas`. Si ya existe otra zona con ese nombre, no cambia nada.
-- · Lo histórico no se toca: las valuaciones guardadas y las fotos del mercado conservan el nombre que tenían ese día.
-- Sin correr esto el panel sigue renombrando como antes (en dos pasos, sin alertas ni prospectos).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function rename_zone(p_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  old_name text;
  new_name text := btrim(coalesce(p_name, ''));
  n_properties int := 0;
  n_developments int := 0;
  n_alerts int := 0;
  n_prospects int := 0;
  n int;
begin
  if not has_admin_section('zonas') then
    raise exception 'Sin permiso para renombrar zonas' using errcode = '42501';
  end if;
  if new_name = '' or char_length(new_name) > 120 then
    raise exception 'El nombre de la zona no es válido' using errcode = '22023';
  end if;

  select name into old_name from zones where id = p_id for update;
  if not found then
    raise exception 'Zona no encontrada' using errcode = 'P0002';
  end if;
  if old_name = new_name then
    return jsonb_build_object('name', new_name, 'properties', 0, 'developments', 0, 'alerts', 0, 'prospects', 0);
  end if;

  -- El índice único de nombre avisa (23505) si ya existe otra zona así; nada se ha movido todavía.
  update zones set name = new_name, updated_at = now() where id = p_id;

  update properties set zone = new_name where zone = old_name;
  get diagnostics n_properties = row_count;
  update developments set zone = new_name where zone = old_name;
  get diagnostics n_developments = row_count;

  update property_alerts set criteria = jsonb_set(criteria, '{zone}', to_jsonb(new_name)) where criteria ->> 'zone' = old_name;
  get diagnostics n_alerts = row_count;

  update prospectos
  set search_criteria = case when search_criteria ->> 'zone' = old_name then jsonb_set(search_criteria, '{zone}', to_jsonb(new_name)) else search_criteria end,
      interest_zones = array_replace(interest_zones, old_name, new_name)
  where search_criteria ->> 'zone' = old_name or old_name = any(interest_zones);
  get diagnostics n_prospects = row_count;

  return jsonb_build_object('name', new_name, 'properties', n_properties, 'developments', n_developments, 'alerts', n_alerts, 'prospects', n_prospects);
end;
$$;

revoke all on function rename_zone(uuid, text) from public, anon;
grant execute on function rename_zone(uuid, text) to authenticated;
