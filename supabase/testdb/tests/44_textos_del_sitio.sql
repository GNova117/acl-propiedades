-- Textos del sitio editables validados en la base (0157).
begin;

do $$
declare ok boolean;
begin
  insert into site_settings (key, value) values ('texts', '{}'::jsonb);
  delete from site_settings where key = 'texts';

  insert into site_settings (key, value) values ('texts', jsonb_build_object(
    'es', jsonb_build_object('hero.title', 'Tu próxima casa', 'about.mission', E'Primera línea\n\nSegunda'),
    'en', jsonb_build_object('hero.title', 'Your next home')));
  assert exists (select 1 from site_settings where key = 'texts'), 'textos válidos se guardan';
  delete from site_settings where key = 'texts';

  begin insert into site_settings (key, value) values ('texts', '{"es":{"nav.about":"no está en la lista"}}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'un texto que no está en la lista no se guarda';
  begin insert into site_settings (key, value) values ('texts', jsonb_build_object('es', jsonb_build_object('hero.title', repeat('x', 121)))); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'un texto más largo que su límite no se guarda';
  begin insert into site_settings (key, value) values ('texts', '{"es":{"hero.title":"Hola {{name}}"}}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'las llaves de i18next no se guardan';
  begin insert into site_settings (key, value) values ('texts', '{"es":{"hero.title":"Hola $t(nav.home)"}}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, '$t( no se guarda';
  begin insert into site_settings (key, value) values ('texts', '{"fr":{"hero.title":"Bonjour"}}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'solo español e inglés';
  begin insert into site_settings (key, value) values ('texts', '{"es":{"hero.title":42}}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'un texto debe ser texto';
  begin insert into site_settings (key, value) values ('texts', '[]'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'debe ser un objeto';

  -- Las demás claves de site_settings no se ven afectadas.
  insert into site_settings (key, value) values ('otra_cosa', '[1,2]'::jsonb);
  assert exists (select 1 from site_settings where key = 'otra_cosa'), 'otras claves siguen libres';
end $$;

rollback;
