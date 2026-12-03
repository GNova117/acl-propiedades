
-- ─────────────────────────────────────────────
-- Prospectos con tipo de crédito, monto preaprobado, urgencia y varias zonas (2026-12-02)
-- Auditoría 413. Cuatro datos nuevos y opcionales del prospecto:
-- · `credit_type`: cómo piensa pagar (infonavit, fovissste, bancario, contado, mixto).
-- · `preapproved_amount`: el monto que ya le autorizaron (MXN).
-- · `purchase_urgency`: en cuánto tiempo quiere comprar (inmediata, 1 a 3 meses, 3 a 6 meses, sin prisa).
-- · `interest_zones`: otras zonas que le interesan además de la principal de «qué busca» (hasta 6).
-- Van como columnas aparte (no dentro de `search_criteria`) para que un prospecto con solo uno de estos datos no cuente como «con criterios
-- de búsqueda» y empiece a coincidir con todas las propiedades.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists credit_type text;
alter table prospectos add column if not exists preapproved_amount numeric;
alter table prospectos add column if not exists purchase_urgency text;
alter table prospectos add column if not exists interest_zones text[] not null default '{}';

alter table prospectos drop constraint if exists prospectos_credit_type_check;
alter table prospectos add constraint prospectos_credit_type_check
  check (credit_type is null or credit_type in ('infonavit', 'fovissste', 'bancario', 'contado', 'mixto'));

alter table prospectos drop constraint if exists prospectos_preapproved_amount_check;
alter table prospectos add constraint prospectos_preapproved_amount_check check (preapproved_amount is null or preapproved_amount >= 0);

alter table prospectos drop constraint if exists prospectos_purchase_urgency_check;
alter table prospectos add constraint prospectos_purchase_urgency_check
  check (purchase_urgency is null or purchase_urgency in ('inmediata', '1_3_meses', '3_6_meses', 'sin_prisa'));

alter table prospectos drop constraint if exists prospectos_interest_zones_check;
alter table prospectos add constraint prospectos_interest_zones_check check (coalesce(array_length(interest_zones, 1), 0) <= 6);

create index if not exists idx_prospectos_urgency on prospectos (purchase_urgency) where purchase_urgency is not null;
