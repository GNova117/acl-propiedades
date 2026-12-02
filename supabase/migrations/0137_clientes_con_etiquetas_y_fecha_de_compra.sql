
-- ─────────────────────────────────────────────
-- Clientes con etiquetas y fecha de compra (2026-12-02)
-- Auditoría 435 y 436.
-- · `tags`: etiquetas libres por cliente (inversionista, primera vivienda, reubicación…), hasta 8, para buscar y filtrar.
-- · `purchase_date`: cuándo compró (o rentó) con nosotros; sirve para recordar el aniversario de compra y dar seguimiento posventa.
--   El cumpleaños ya existía (`fecha_nacimiento`).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists tags text[] not null default '{}';
alter table clients add column if not exists purchase_date date;

alter table clients drop constraint if exists clients_tags_check;
alter table clients add constraint clients_tags_check check (coalesce(array_length(tags, 1), 0) <= 8);

create index if not exists idx_clients_tags on clients using gin (tags);
