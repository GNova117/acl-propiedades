-- «Nosotros» con historia, certificaciones y foto (0166).
begin;

do $$
declare ok boolean;
begin
  delete from site_settings where key in ('texts', 'about_photo');

  insert into site_settings (key, value) values ('texts', jsonb_build_object('es', jsonb_build_object(
    'about.history', repeat('x', 1500), 'about.credentials', E'Una\nOtra', 'about.photoCaption', 'El equipo', 'hero.title', 'Sigue valiendo')));
  delete from site_settings where key = 'texts';
  begin insert into site_settings (key, value) values ('texts', jsonb_build_object('es', jsonb_build_object('about.history', repeat('x', 1501)))); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'una historia más larga que su límite no se guarda';

  insert into site_settings (key, value) values ('about_photo', '{}'::jsonb);
  update site_settings set value = '{"url":"https://x.supabase.co/storage/v1/object/public/site-photos/a.jpg"}'::jsonb where key = 'about_photo';
  begin update site_settings set value = '{"url":"javascript:alert(1)"}'::jsonb where key = 'about_photo'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'la foto debe ser una dirección https';
  begin update site_settings set value = '{"otra":"cosa"}'::jsonb where key = 'about_photo'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'sin url no se guarda';
  begin update site_settings set value = '{"url":7}'::jsonb where key = 'about_photo'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'la url debe ser texto';

  assert (select public from storage.buckets where id = 'site-photos'), 'el bucket de fotos del sitio es público';
end $$;

-- Un visitante no puede subir ni borrar.
set local role anon;
do $$
declare ok boolean;
begin
  begin insert into storage.objects (bucket_id, name) values ('site-photos', 'x.jpg'); ok := true; exception when others then ok := false; end;
  assert not ok, 'un visitante no sube fotos del sitio';
end $$;

rollback;
