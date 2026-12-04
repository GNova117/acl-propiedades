-- Datos del negocio editables validados en la base (0155).
begin;

do $$
declare ok boolean;
begin
  insert into site_settings (key, value) values ('office', '{}'::jsonb);
  delete from site_settings where key = 'office';

  insert into site_settings (key, value) values ('office', jsonb_build_object(
    'phone', '8715550100', 'email', 'contacto@ejemplo.mx', 'addressShort', 'Calle Uno 5', 'streetAddress', 'Calle Uno 5, Colonia Tres',
    'postalCode', '27000', 'facebook', 'https://www.facebook.com/ejemplo', 'days', jsonb_build_array(1, 2, 3),
    'shifts', jsonb_build_array(jsonb_build_array('09:00', '13:00'))));
  assert exists (select 1 from site_settings where key = 'office'), 'datos válidos se guardan';
  delete from site_settings where key = 'office';

  insert into site_settings (key, value) values ('office', '{"facebook":""}'::jsonb);
  assert exists (select 1 from site_settings where key = 'office'), 'un Facebook vacío (sin página) es válido';
  delete from site_settings where key = 'office';

  begin insert into site_settings (key, value) values ('office', '{"phone":"871555"}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'un teléfono que no son 10 dígitos no se guarda';
  begin insert into site_settings (key, value) values ('office', '{"postalCode":"2700"}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el código postal son 5 dígitos';
  begin insert into site_settings (key, value) values ('office', '{"facebook":"javascript:alert(1)"}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el enlace de Facebook debe ser https';
  begin insert into site_settings (key, value) values ('office', '{"facebook":"http://facebook.com/x"}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el enlace de Facebook no puede ser http';
  begin insert into site_settings (key, value) values ('office', '{"email":"no es correo"}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el correo debe ser válido';
  begin insert into site_settings (key, value) values ('office', '{"shifts":"8 a 2"}'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'los turnos son una lista';
  begin insert into site_settings (key, value) values ('office', '[]'::jsonb); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el valor debe ser un objeto';

  -- Las demás claves no se ven afectadas.
  insert into site_settings (key, value) values ('otra_cosa', '{"phone":"abc"}'::jsonb);
  assert exists (select 1 from site_settings where key = 'otra_cosa'), 'la revisión es solo de la clave office';
end $$;

rollback;
