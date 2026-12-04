
-- ─────────────────────────────────────────────
-- Testimonios con foto, video, fecha, origen y propiedad (2026-12-02)
-- Auditoría 374 y 419.
-- · `photo_url`: foto de quien da el testimonio (bucket público `testimonial-photos`; solo el equipo con el apartado «testimonios» sube y borra).
-- · `video_url`: enlace al video (YouTube, Vimeo, Facebook… o un archivo de video). Es solo un enlace: el sitio no sube videos.
-- · `source`: de dónde viene (directo, Google, WhatsApp, Facebook, Instagram).
-- · `testimonial_date`: cuándo lo dijo; el sitio muestra mes y año.
-- · `property_id`: la propiedad que compró o rentó. Si la propiedad se borra, el testimonio se queda sin ese dato.
-- · Lectura pública: antes se podía leer TODO (también los desactivados, que el sitio ya ocultaba). Ahora solo los activos; el equipo con
--   el apartado «testimonios» sigue viéndolos todos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table testimonials add column if not exists photo_url text;
alter table testimonials add column if not exists video_url text;
alter table testimonials add column if not exists source text not null default 'directo';
alter table testimonials add column if not exists testimonial_date date;
alter table testimonials add column if not exists property_id uuid references properties(id) on delete set null;

alter table testimonials drop constraint if exists testimonials_source_check;
alter table testimonials add constraint testimonials_source_check check (source in ('directo', 'google', 'whatsapp', 'facebook', 'instagram'));

alter table testimonials drop constraint if exists testimonials_video_url_check;
alter table testimonials add constraint testimonials_video_url_check check (video_url is null or video_url ~* '^https://');

create index if not exists idx_testimonials_property on testimonials (property_id) where property_id is not null;

drop policy if exists "Public can read testimonials" on testimonials;
create policy "Public can read testimonials" on testimonials for select using (active = true);

insert into storage.buckets (id, name, public)
values ('testimonial-photos', 'testimonial-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public can view testimonial photos" on storage.objects;
create policy "Public can view testimonial photos" on storage.objects
  for select using (bucket_id = 'testimonial-photos');

drop policy if exists "Rol con apartado testimonios sube fotos de testimonios" on storage.objects;
create policy "Rol con apartado testimonios sube fotos de testimonios" on storage.objects
  for insert with check (bucket_id = 'testimonial-photos' and has_admin_section('testimonios'));

drop policy if exists "Rol con apartado testimonios borra fotos de testimonios" on storage.objects;
create policy "Rol con apartado testimonios borra fotos de testimonios" on storage.objects
  for delete using (bucket_id = 'testimonial-photos' and has_admin_section('testimonios'));
