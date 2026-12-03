
-- ─────────────────────────────────────────────
-- Ciudades del sitio editables desde el panel (2026-12-02)
-- Auditoría 506: las ciudades del pie, de las páginas por zona y de los grupos de zonas estaban fijas en código; una ciudad nueva
-- (p. ej. Matamoros o Francisco I. Madero) pedía programador.
-- · Se guardan en `site_settings` con la clave `cities`: { "list": ["Torreón", "Gómez Palacio", "Lerdo"] } (en /admin/sitio).
-- · La base solo cuida la forma: de 1 a 12 nombres de texto de hasta 40 caracteres. El sitio normaliza el resto (repetidos, « - »).
-- Sin correr esto el sitio sigue con las tres de siempre (Torreón, Gómez Palacio y Lerdo).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_cities_check;
alter table site_settings add constraint site_settings_cities_check
  check (
    key <> 'cities'
    or (
      jsonb_typeof(value -> 'list') = 'array'
      and jsonb_array_length(value -> 'list') between 1 and 12
      and not jsonb_path_exists(value, '$.list[*] ? (@.type() != "string" || !(@ like_regex "^.{1,40}$"))')
    )
  );
