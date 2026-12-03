-- ─────────────────────────────────────────────
-- Datos del negocio editables, validados en la base (2026-12-03)
--
-- Auditoría 456: el teléfono, el correo, la dirección, el Facebook y el horario de la oficina se editan en /admin/sitio y se guardan
-- en `site_settings` con la clave `office`. No hace falta tabla nueva (la 0145 ya sirve y su escritura ya exige el apartado `sitio`);
-- esto solo agrega la misma revisión que hace la pantalla, para que una escritura directa a la API tampoco meta un teléfono roto, un
-- enlace «javascript:» en el icono de Facebook o un horario que no es una lista. Cada dato es opcional (lo que falta se queda con el
-- valor de fábrica del sitio); si está, debe ser válido.
-- (bloque re-ejecutable: «drop constraint if exists» y luego «add constraint»)
-- ─────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_office_check;
alter table site_settings add constraint site_settings_office_check check (
  key <> 'office'
  or (
    jsonb_typeof(value) = 'object'
    and (not value ? 'phone' or (value ->> 'phone') ~ '^[0-9]{10}$')
    and (not value ? 'postalCode' or (value ->> 'postalCode') ~ '^[0-9]{5}$')
    -- Vacío (sin página de Facebook) o una dirección https.
    and (not value ? 'facebook' or (value ->> 'facebook') ~ '^(https://[^[:space:]]{1,190})?$')
    and (not value ? 'email' or ((value ->> 'email') ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' and length(value ->> 'email') <= 120))
    and (not value ? 'addressShort' or length(value ->> 'addressShort') between 1 and 100)
    and (not value ? 'streetAddress' or length(value ->> 'streetAddress') between 1 and 140)
    and (not value ? 'days' or jsonb_typeof(value -> 'days') = 'array')
    and (not value ? 'shifts' or jsonb_typeof(value -> 'shifts') = 'array')
  )
);
