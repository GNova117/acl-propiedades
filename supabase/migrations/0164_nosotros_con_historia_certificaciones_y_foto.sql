-- ─────────────────────────────────────────────
-- «Nosotros» con historia, certificaciones y foto (2026-12-23)
--
-- Se capturan en /admin/sitio y, mientras estén vacías, el sitio no muestra su espacio:
-- · Tres textos más en la lista de la 0157: `about.history`, `about.credentials` (una por renglón) y `about.photoCaption`.
--   La función es la misma de la 0157 con esas tres llaves; la lista y los límites son los de src/lib/siteTexts.js.
-- · La foto: `site_settings`, clave `about_photo` ({ "url": "https://…" } o {} si no hay), en el bucket público `site-photos`.
--   Solo sube y borra el equipo con el apartado `sitio`.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function site_texts_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  limits constant jsonb := jsonb_build_object(
    'hero.title', 120, 'hero.subtitle', 300,
    'home.tools.eyebrow', 60, 'home.tools.title', 120,
    'home.sell.eyebrow', 60, 'home.sell.title', 120, 'home.sell.text', 400, 'home.sell.cta', 60, 'home.sell.ctaSecondary', 60,
    'home.seoTitle', 70, 'home.seoDescription', 200,
    'about.title', 80, 'about.intro', 800, 'about.mission', 600, 'about.vision', 600, 'about.values', 300, 'about.paymentMethodsBody', 500,
    'about.history', 1500, 'about.credentials', 600, 'about.photoCaption', 140
  );
  lang record;
  item record;
begin
  if jsonb_typeof(p_value) <> 'object' then return false; end if;
  for lang in select key, value from jsonb_each(p_value) loop
    if lang.key not in ('es', 'en') or jsonb_typeof(lang.value) <> 'object' then return false; end if;
    for item in select key, value from jsonb_each(lang.value) loop
      if not limits ? item.key then return false; end if;
      if jsonb_typeof(item.value) <> 'string' then return false; end if;
      if length(item.value #>> '{}') > (limits ->> item.key)::int then return false; end if;
      if (item.value #>> '{}') ~ '(\{\{|\}\}|\$t\()' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table site_settings drop constraint if exists site_settings_about_photo_check;
alter table site_settings add constraint site_settings_about_photo_check check (
  key <> 'about_photo'
  or value = '{}'::jsonb
  or coalesce(jsonb_typeof(value -> 'url') = 'string' and value ->> 'url' ~ '^https://' and length(value ->> 'url') <= 500, false)
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view site photos" on storage.objects;
create policy "Public can view site photos" on storage.objects
  for select using (bucket_id = 'site-photos');

drop policy if exists "Personal con sitio sube fotos del sitio" on storage.objects;
create policy "Personal con sitio sube fotos del sitio" on storage.objects
  for insert with check (bucket_id = 'site-photos' and has_admin_section('sitio'));

drop policy if exists "Personal con sitio borra fotos del sitio" on storage.objects;
create policy "Personal con sitio borra fotos del sitio" on storage.objects
  for delete using (bucket_id = 'site-photos' and has_admin_section('sitio'));
