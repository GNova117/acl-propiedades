-- Testimonios (0138): campos nuevos, enlace de video solo https, y lectura pública solo de los activos.
begin;

insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values ('00000000-0000-0000-0000-0000000000f9', 'Casa vendida', 'casa', 'compra', 1, 'vendida', true, 'x', 'Centro', 'c1', 100, 'ACL-9701', 25.5, -103.4);

insert into testimonials (id, name, quote, rating, active, source, testimonial_date, property_id, video_url)
values
  ('00000000-0000-0000-0000-0000000000f1', 'Activo', 'q', 5, true, 'google', '2026-03-10', '00000000-0000-0000-0000-0000000000f9', 'https://youtu.be/abc'),
  ('00000000-0000-0000-0000-0000000000f2', 'Desactivado', 'q', 5, false, 'directo', null, null, null);

do $$
declare ok boolean;
begin
  assert (select source = 'google' and testimonial_date = date '2026-03-10' and property_id is not null from testimonials where id = '00000000-0000-0000-0000-0000000000f1'), 'guarda los campos nuevos';
  assert (select source = 'directo' from testimonials where id = '00000000-0000-0000-0000-0000000000f2'), 'el origen por omisión es directo';
  begin update testimonials set source = 'tiktok' where id = '00000000-0000-0000-0000-0000000000f1'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'origen desconocido se rechaza';
  begin update testimonials set video_url = 'http://inseguro.example/v.mp4' where id = '00000000-0000-0000-0000-0000000000f1'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el enlace de video debe ser https';
  -- Si se borra la propiedad, el testimonio se queda (sin propiedad).
  delete from properties where id = '00000000-0000-0000-0000-0000000000f9';
  assert (select property_id is null from testimonials where id = '00000000-0000-0000-0000-0000000000f1'), 'el testimonio sobrevive a la propiedad';
  assert exists (select 1 from storage.buckets where id = 'testimonial-photos' and public), 'existe el bucket público de fotos';
end $$;

-- El público lee solo los activos.
set local role anon;
do $$
begin
  assert (select count(*) from testimonials where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')) = 1, 'anon ve solo el activo';
  assert (select name = 'Activo' from testimonials where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')), 'y es el activo';
end $$;

rollback;
