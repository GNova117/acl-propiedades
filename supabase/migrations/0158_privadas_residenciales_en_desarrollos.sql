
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
-- Cualquier desarrollo (torre o privada) puede traer también su cuota de mantenimiento mensual (`maintenance_fee`, en pesos)
-- y los créditos que acepta (`accepted_credits`: infonavit, fovissste, bancario, cofinavit). La etapa o sección de cada
-- lote («Etapa 1», «Etapa 2») va en el mismo `units` (section).
-- Si este bloque no se ha corrido, el panel sigue guardando torres sin esos datos; una privada, un plano, una cuota o
-- créditos piden correrlo primero.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists kind text not null default 'torre';

alter table developments drop constraint if exists developments_kind_check;
alter table developments add constraint developments_kind_check check (kind in ('torre', 'privada'));

alter table developments add column if not exists site_plan text;

alter table developments add column if not exists maintenance_fee numeric;
alter table developments drop constraint if exists developments_maintenance_fee_check;
alter table developments add constraint developments_maintenance_fee_check check (maintenance_fee is null or maintenance_fee >= 0);

alter table developments add column if not exists accepted_credits text[] not null default '{}';
alter table developments drop constraint if exists developments_accepted_credits_check;
alter table developments add constraint developments_accepted_credits_check
  check (accepted_credits <@ array['infonavit', 'fovissste', 'bancario', 'cofinavit']::text[]);
