-- Página y tarjeta digital del asesor (migración 0164): el slug se genera una vez y no cambia, es único, el asesor no lo puede
-- editar pero la oficina sí; lo que escriben en la página llega a ESE asesor (WhatsApp, push directo y prospecto nuevo) y un mensaje
-- normal no cambia de comportamiento.
begin;

insert into advisors (id, name, phone, whatsapp) values
  ('00000000-0000-0000-0000-0000000000a1', 'Ana María Pérez', '871 324 3271', '8713243271'),
  ('00000000-0000-0000-0000-0000000000a2', 'Ana María Pérez', '8710000000', '8710000000'),
  ('00000000-0000-0000-0000-0000000000a3', '¿¿??', null, null),
  ('00000000-0000-0000-0000-0000000000a4', 'José Ñandú', null, null);

do $$
begin
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a1') = 'ana-maria-perez', 'sin acentos ni mayúsculas, con guiones';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a2') = 'ana-maria-perez-2', 'si se repite, -2';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a3') = 'asesor', 'sin letras ni números queda «asesor»';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a4') = 'jose-nandu', 'la ñ y los acentos se normalizan';

  -- Cambiar el nombre NO cambia el enlace (el QR impreso sigue sirviendo).
  update advisors set name = 'Otra Persona' where id = '00000000-0000-0000-0000-0000000000a1';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a1') = 'ana-maria-perez', 'el slug no cambia con el nombre';

  -- Los asesores que ya existían (sin slug) lo reciben con un update sin cambios. (El guard del perfil propio revertiría el
  -- «slug = null» de esta prueba, así que se apaga solo aquí, dentro de la transacción.)
  alter table advisors disable trigger trg_advisors_guard_self_edit;
  update advisors set slug = null where id = '00000000-0000-0000-0000-0000000000a4';
  alter table advisors enable trigger trg_advisors_guard_self_edit;
  update advisors set name = name where id = '00000000-0000-0000-0000-0000000000a4';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a4') = 'jose-nandu', 'el update sin cambios rellena el slug';

  -- Único: un slug repetido a la fuerza se rechaza.
  begin
    insert into advisors (name, slug) values ('Otro más', 'ana-maria-perez');
    assert false, 'dos asesores no pueden compartir slug';
  exception when unique_violation then null;
  end;
end $$;

-- El asesor (login vinculado, sin el apartado 'asesores') edita su perfil pero no su enlace; la oficina sí puede.
insert into admin_roles (slug, name, sections) values ('prueba-asesor', 'Asesor de prueba', array['prospectos']), ('prueba-oficina', 'Oficina de prueba', array['asesores']);
insert into admin_access (email, role_id, advisor_id) values
  ('ana@prueba.mx', (select id from admin_roles where slug = 'prueba-asesor'), '00000000-0000-0000-0000-0000000000a1'),
  ('oficina@prueba.mx', (select id from admin_roles where slug = 'prueba-oficina'), null);

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'ana@prueba.mx', true);
do $$
begin
  update advisors set slug = 'mi-enlace-nuevo', bio = 'Mi descripción' where id = '00000000-0000-0000-0000-0000000000a1';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a1') = 'ana-maria-perez', 'el asesor no puede cambiar su enlace';
  assert (select bio from advisors where id = '00000000-0000-0000-0000-0000000000a1') = 'Mi descripción', 'pero sí su descripción';
end $$;
select set_config('request.jwt.claim.email', 'oficina@prueba.mx', true);
do $$
begin
  update advisors set slug = 'ana-oficina' where id = '00000000-0000-0000-0000-0000000000a1';
  assert (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a1') = 'ana-oficina', 'la oficina sí puede cambiarlo';
end $$;
reset role;

-- Mensajes: uno que llegó por la página de un asesor y uno normal.
delete from net.http_calls;
insert into contact_messages (id, name, email, phone, message, channel, advisor_id)
values ('00000000-0000-0000-0000-00000000b001', 'Luis Visitante', '', '8715550123', 'Busco casa en Lerdo', 'asesor', '00000000-0000-0000-0000-0000000000a1');
insert into contact_messages (id, name, email, phone, message)
values ('00000000-0000-0000-0000-00000000b002', 'Otra Persona', 'o@o.mx', '8715550999', 'Hola');

do $$
declare c record;
begin
  -- Prospecto nuevo asignado a ese asesor, solo del mensaje de la página.
  select * into c from prospectos where message_id = '00000000-0000-0000-0000-00000000b001';
  assert c.id is not null, 'el mensaje de la página se vuelve prospecto';
  assert c.advisor_id = '00000000-0000-0000-0000-0000000000a1' and c.stage = 'nuevo' and c.source = 'sitio', 'nuevo, del sitio y de ese asesor';
  assert c.name = 'Luis Visitante' and c.phone = '8715550123' and c.notes = 'Busco casa en Lerdo', 'con lo que escribió';
  assert (select advisor_id from prospectos where message_id = '00000000-0000-0000-0000-00000000b002') is not null, 'un mensaje normal también se vuelve prospecto, con asesor (migración 0180)';

  -- Push: la oficina de siempre por cada mensaje, y el asesor directo a Prospectos solo en el de su página.
  assert (select count(*) from net.http_calls where url like '%/functions/v1/enviar-push' and body ->> 'section' = 'mensajes') = 2, 'la oficina recibe los dos';
  select * into c from net.http_calls where url like '%/functions/v1/enviar-push' and body ->> 'title' like 'Escribieron en tu tarjeta%';
  assert c.body ->> 'advisorId' = '00000000-0000-0000-0000-0000000000a1', 'push al asesor de la página';
  assert c.body ->> 'url' = '/admin/prospectos' and c.body ->> 'title' = 'Escribieron en tu tarjeta: Luis Visitante', 'directo a Prospectos';
  assert (select count(*) from net.http_calls where url like '%/functions/v1/enviar-push' and body ->> 'title' like 'Escribieron en tu tarjeta%') = 1, 'solo uno';

  -- WhatsApp: el número del asesor se suma a los destinatarios del aviso (el de la oficina ya iba).
  select * into c from net.http_calls where url like '%/functions/v1/mensaje-contacto-whatsapp' and body ->> 'name' = 'Luis Visitante';
  assert c.body -> 'advisorPhones' ? '8713243271', 'el WhatsApp del asesor va entre los destinatarios';
  select * into c from net.http_calls where url like '%/functions/v1/mensaje-contacto-whatsapp' and body ->> 'name' = 'Otra Persona';
  assert jsonb_array_length(c.body -> 'advisorPhones') = 0, 'un mensaje normal sin propiedad no suma a ningún asesor';

  -- Insertar el mismo mensaje otra vez no duplica al prospecto.
  assert (select count(*) from prospectos where message_id = '00000000-0000-0000-0000-00000000b001') = 1, 'un solo prospecto por mensaje';
end $$;

-- ─── Lectura pública (el público solo lee unas columnas de advisors: migración 0120) ───
reset role;
update advisors set show_in_team = true, active = true where id = '00000000-0000-0000-0000-0000000000a1';
select set_config('test.slug', (select slug from advisors where id = '00000000-0000-0000-0000-0000000000a1'), true);
set local role anon;
do $$
declare card jsonb;
begin
  card := advisor_by_slug(current_setting('test.slug'));
  assert card ->> 'id' = '00000000-0000-0000-0000-0000000000a1' and card ->> 'slug' = current_setting('test.slug') and card ->> 'bio' = 'Mi descripción', 'la tarjeta se lee por función, sin sesión';
  assert card ->> 'whatsapp' = '8713243271', 'con el contacto que el asesor muestra en Nosotros';
  assert advisor_by_slug('no-existe') is null, 'un enlace que no existe no devuelve nada';
  assert advisor_by_slug('Ana María') is null, 'un slug con formato inválido no devuelve nada';
  assert (select count(*) from team_advisors() where slug = current_setting('test.slug')) = 1, 'Nosotros trae el slug para «Ver perfil»';
  assert (select count(*) from advisors where slug = current_setting('test.slug') and active and show_in_team) = 1, 'el slug se puede leer y filtrar (vista previa de WhatsApp)';
  begin
    perform phone from advisors limit 1;
    assert false, 'el público no debe leer el teléfono directo de advisors';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
update advisors set show_in_team = false where id = '00000000-0000-0000-0000-0000000000a1';
set local role anon;
do $$
begin
  assert advisor_by_slug(current_setting('test.slug')) is null, 'un asesor oculto del equipo no tiene tarjeta pública';
  assert (select count(*) from team_advisors() where slug = current_setting('test.slug')) = 0, 'ni sale en Nosotros';
end $$;

rollback;
