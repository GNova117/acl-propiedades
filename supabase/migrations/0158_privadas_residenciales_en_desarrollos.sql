
-- ─────────────────────────────────────────────
-- Privadas residenciales en desarrollos (2026-12-07)
-- Un desarrollo ahora puede ser una «torre» (edificio de departamentos, como hasta hoy) o una «privada» (fraccionamiento
-- residencial con casas y lotes). Cambia solo cómo se presenta: en una privada cada unidad es un lote con manzana, número,
-- m² de terreno, frente, fondo, orientación, esquina y área verde, y el modelo de casa que lleva (o ninguno: solo terreno).
-- Esos datos van en el mismo `units` jsonb, así que no hace falta otra tabla ni tocar políticas: el rol de solo lectura y la
-- lectura pública de desarrollos publicados siguen igual. Las filas que ya existían quedan como «torre».
-- Una privada puede traer además su plano de lotificación (`site_plan`: la imagen que da la constructora, en el bucket
-- `property-images` bajo `desarrollos/`); la posición de cada lote sobre esa imagen va en el mismo `units` (plan_x, plan_y,
-- en % del ancho y alto), así que tampoco hace falta otra tabla.
-- Si este bloque no se ha corrido, el panel sigue guardando torres; solo una privada pide correrlo primero.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists kind text not null default 'torre';

alter table developments drop constraint if exists developments_kind_check;
alter table developments add constraint developments_kind_check check (kind in ('torre', 'privada'));

alter table developments add column if not exists site_plan text;
