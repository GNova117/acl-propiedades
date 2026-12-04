
-- ─────────────────────────────────────────────
-- Blog: categoría, etiquetas, autor, SEO, versión en inglés y publicación programada (2026-12-02)
-- Auditoría 200 y 418.
-- · `category`, `tags` y `author_name`: para filtrar el blog, mostrar quién lo escribió y sugerir artículos parecidos.
-- · `meta_title` y `meta_description`: el título y la descripción que ve Google (si están vacíos se usan el título y el extracto).
-- · `title_en`, `excerpt_en` y `body_en`: la versión en inglés; sin ella el artículo se muestra en español.
-- · Publicación programada: un artículo publicado con `published_at` en el futuro NO se ve en el sitio hasta esa fecha. La política de
--   lectura pública ahora exige `published_at <= now()` además de `published`; el formulario del panel ya guarda la fecha elegida.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table blog_posts add column if not exists category text;
alter table blog_posts add column if not exists tags text[] not null default '{}';
alter table blog_posts add column if not exists author_name text;
alter table blog_posts add column if not exists meta_title text;
alter table blog_posts add column if not exists meta_description text;
alter table blog_posts add column if not exists title_en text;
alter table blog_posts add column if not exists excerpt_en text;
alter table blog_posts add column if not exists body_en text;

alter table blog_posts drop constraint if exists blog_posts_tags_check;
alter table blog_posts add constraint blog_posts_tags_check check (coalesce(array_length(tags, 1), 0) <= 8);

create index if not exists idx_blog_posts_category on blog_posts (category) where published;

drop policy if exists "Public lee blog publicado" on blog_posts;
create policy "Public lee blog publicado" on blog_posts for select
  using (published = true and (published_at is null or published_at <= now()));
