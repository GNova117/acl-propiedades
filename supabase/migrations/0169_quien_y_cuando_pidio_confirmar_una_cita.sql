
-- ─────────────────────────────────────────────
-- Quién y cuándo pidió confirmar una cita (2026-12-29)
-- Desde «Mi día» se pide la confirmación por WhatsApp y no quedaba marca: dos personas podían escribirle al mismo cliente.
-- Sin correr esto se sigue escribiendo igual; solo no se ve quién ya lo hizo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas add column if not exists confirm_asked_at timestamptz;
alter table agenda_citas add column if not exists confirm_asked_by text;

