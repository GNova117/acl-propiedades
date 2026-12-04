-- ─────────────────────────────────────────────
-- Ventas con fuente y precio de cierre (2026-12-02)
-- Auditoría 441 y «precio final de cierre».
-- · `source`: de dónde vino la venta (sitio, Facebook, portales, referido, letrero/QR u otro), para el reporte «Ventas por fuente».
-- · `final_price`: en cuánto se cerró de verdad (puede ser menos que el precio de lista); el reporte usa este monto cuando existe.
-- Las dos son opcionales: las ventas que ya estaban siguen sin fuente («sin dato») y con el precio de lista.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table ventas add column if not exists source text;
alter table ventas add column if not exists final_price numeric;

alter table ventas drop constraint if exists ventas_source_check;
alter table ventas add constraint ventas_source_check check (source is null or source in ('sitio', 'facebook', 'portal', 'referido', 'letrero_qr', 'otro'));

alter table ventas drop constraint if exists ventas_final_price_check;
alter table ventas add constraint ventas_final_price_check check (final_price is null or final_price >= 0);
