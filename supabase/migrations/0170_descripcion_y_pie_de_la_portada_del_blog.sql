
-- ─────────────────────────────────────────────
-- Portada del blog: descripción y pie de foto (2026-12-29)
-- La descripción la leen los lectores de pantalla y Google; el pie sale debajo de la foto. (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table blog_posts add column if not exists cover_alt text;
alter table blog_posts add column if not exists cover_caption text;
