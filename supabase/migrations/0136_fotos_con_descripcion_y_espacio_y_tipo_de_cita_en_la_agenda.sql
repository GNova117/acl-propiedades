
-- ─────────────────────────────────────────────
-- Fotos con descripción y espacio, y tipo de cita en la agenda (2026-12-02)
-- Auditoría 256, 468 y 433.
-- · 256/468 `properties.image_meta`: { «clave de la foto»: { alt, space } } con la descripción (texto alternativo) y el espacio
--   (fachada, cocina, recámara…) de cada foto. La clave es una huella corta de la dirección de la foto, no la dirección entera.
-- · 433 `agenda_citas.kind`: visita, firma, avalúo, entrega u otro, para ponerle color a cada cita. Las que ya existen quedan como
--   «visita» si traen propiedad y como «otro» si no; las nuevas que crean las funciones de visitas son «visita» (el valor por omisión)
--   y las que captura el equipo eligen su tipo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists image_meta jsonb not null default '{}'::jsonb;
alter table properties drop constraint if exists properties_image_meta_check;
alter table properties add constraint properties_image_meta_check check (jsonb_typeof(image_meta) = 'object');

do $$
begin
  if not exists (select 1 from information_schema.columns where table_name = 'agenda_citas' and column_name = 'kind') then
    alter table agenda_citas add column kind text not null default 'visita';
    -- Lo que ya existía sin propiedad es de otro tipo (firma, reunión…): se marca «otro» una sola vez, al crear la columna.
    update agenda_citas set kind = 'otro' where property_id is null;
  end if;
end $$;

alter table agenda_citas drop constraint if exists agenda_citas_kind_check;
alter table agenda_citas add constraint agenda_citas_kind_check check (kind in ('visita', 'firma', 'avaluo', 'entrega', 'otro'));
