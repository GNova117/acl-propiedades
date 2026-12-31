-- Cada mensaje del sitio se vuelve prospecto solo (migración 0180): asesor por propiedad y carga, sin duplicar a quien ya está abierto,
-- spam, canales que no aplican, y el formulario nunca falla por esto.
begin;

update advisors set active = false;
insert into advisors (id, name, active) values
  ('00000000-0000-0000-0000-0000000000a1', 'Ana QA', true),
  ('00000000-0000-0000-0000-0000000000a2', 'Beto QA', true),
  ('00000000-0000-0000-0000-0000000000a3', 'Caro QA', true),
  ('00000000-0000-0000-0000-0000000000a4', 'Dani Inactiva QA', false);
insert into properties (id, title, type, price, area_m2, zone, address, lat, lng) values
  ('00000000-0000-0000-0000-0000000000c1', 'Casa QA', 'casa', 1500000, 100, 'Lerdo', 'Calle 1', 25.5, -103.5);
insert into property_advisors values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a4');
-- Ana ya trae un prospecto abierto; Caro uno perdido (no cuenta como carga).
insert into prospectos (name, phone, stage, advisor_id, created_at) values
  ('Previo QA', '8710000001', 'contactado', '00000000-0000-0000-0000-0000000000a1', now() - interval '30 days'),
  ('Perdido QA', '8710000002', 'perdido', '00000000-0000-0000-0000-0000000000a3', now() - interval '30 days');
delete from net.http_calls;

-- Todo lo que sigue lo manda un visitante, sin sesión.
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true), set_config('request.headers', '{"x-forwarded-for":"10.9.8.7"}', true);
insert into contact_messages (name, email, phone, message, property_id, channel) values ('Luis Interesado QA', '', '(871) 555-0101', 'Quiero verla', '00000000-0000-0000-0000-0000000000c1', 'solicitud');
do $$
begin
  begin
    insert into contact_messages (name, email, message, prospecto_id) values ('X', 'x@x.mx', 'x', gen_random_uuid());
    assert false, 'el público no puede ligar un mensaje a un prospecto';
  exception when insufficient_privilege then null;
  end;
  begin
    perform promote_contact_message(gen_random_uuid());
    assert false, 'el público no puede llamar a la función';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
declare p prospectos; m contact_messages;
begin
  select * into p from prospectos where name = 'Luis Interesado QA';
  assert p.id is not null and p.stage = 'nuevo' and p.source = 'sitio' and p.created_by = 'sitio', 'se crea en «nuevo», del sitio';
  assert p.advisor_id = '00000000-0000-0000-0000-0000000000a2', 'de los activos de la propiedad, el de menos carga';
  assert p.property_id = '00000000-0000-0000-0000-0000000000c1' and p.notes = 'Quiero verla' and p.email is null, 'con la propiedad y lo que escribió';
  select * into m from contact_messages where name = 'Luis Interesado QA';
  assert m.prospecto_id = p.id and p.message_id = m.id, 'mensaje y prospecto quedan ligados';
  assert (select count(*) from net.http_calls where url like '%/enviar-push' and body ->> 'advisorId' = p.advisor_id::text and body ->> 'title' = 'Te tocó un prospecto: Luis Interesado QA') = 1, 'push a su asesor';
  assert promote_contact_message(m.id) = p.id, 'repetirlo devuelve el mismo';
  assert (select count(*) from prospectos where name = 'Luis Interesado QA') = 1, 'y no duplica';
end $$;

-- Vuelve a escribir, con el teléfono de otra forma y ya atendido por su asesor.
update prospectos set stage = 'negociacion', last_contact_at = now(), next_followup_at = current_date + 20 where name = 'Luis Interesado QA';
insert into contact_messages (name, email, phone, message, channel) values ('Luis I.', 'luis@qa.mx', '+52 871 555 0101', '¿Sigue disponible?', 'whatsapp');
do $$
declare p prospectos;
begin
  assert (select count(*) from prospectos where normalize_contact_phone(phone) = '8715550101') = 1, 'la misma persona no se duplica';
  select * into p from prospectos where name = 'Luis Interesado QA';
  assert p.stage = 'negociacion' and p.advisor_id = '00000000-0000-0000-0000-0000000000a2', 'no cambia de etapa ni de asesor';
  assert p.notes like 'Quiero verla%Volvió a escribir el %: ¿Sigue disponible?', 'el mensaje se suma a las notas';
  assert p.email = 'luis@qa.mx', 'se completa el correo que faltaba';
  assert p.next_followup_at = (now() at time zone 'America/Mexico_City')::date, 'toca seguimiento hoy';
  assert (select prospecto_id from contact_messages where name = 'Luis I.') = p.id, 'el segundo mensaje también queda ligado';
end $$;

-- Un prospecto abierto que no tenía asesor recibe uno, con un solo aviso (el de la reasignación, 0174).
insert into prospectos (name, phone, stage) values ('Sin Asesor QA', '8715550909', 'contactado');
delete from net.http_calls;
insert into contact_messages (name, email, phone, message) values ('Sin Asesor QA', '', '8715550909', 'Hola otra vez');
do $$
declare a uuid := (select advisor_id from prospectos where name = 'Sin Asesor QA');
begin
  assert a is not null, 'se le asigna asesor';
  assert (select count(*) from net.http_calls where body ->> 'advisorId' = a::text) = 1, 'y le llega un solo aviso';
end $$;
delete from prospectos where name = 'Sin Asesor QA';

-- Uno cerrado no cuenta como abierto; sin propiedad toca al de menos carga de todos (Caro); una ausencia hoy se salta.
update prospectos set stage = 'cerrado' where name = 'Luis Interesado QA';
insert into contact_messages (name, email, phone, message) values ('Luis Regresa QA', '', '8715550101', 'Ahora busco terreno');
insert into advisor_time_off (advisor_id, fecha_inicio, fecha_fin)
select '00000000-0000-0000-0000-0000000000a2', d, d from (select (now() at time zone 'America/Mexico_City')::date as d) t;
insert into contact_messages (name, email, phone, message, property_id) values ('Con Ausencia QA', 'aus@qa.mx', null, 'Info', '00000000-0000-0000-0000-0000000000c1');
do $$
begin
  assert (select count(*) from prospectos where normalize_contact_phone(phone) = '8715550101') = 2, 'quien ya cerró vuelve a entrar como nuevo';
  assert (select advisor_id from prospectos where name = 'Luis Regresa QA') in ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3'), 'sin propiedad, a quien menos carga tiene';
  assert (select advisor_id from prospectos where name = 'Con Ausencia QA') = '00000000-0000-0000-0000-0000000000a1', 'se salta al ausente';
end $$;

select set_config('request.headers', '{"x-forwarded-for":"10.9.8.8"}', true); -- otra conexión: el freno es de 10 por hora
-- Fusionar pasa también los mensajes.
insert into admin_roles (slug, name, sections) values ('t-prosp', 'Prueba prospectos', array['prospectos']);
insert into admin_access (email, role_id) select 'oficina@qa.mx', id from admin_roles where slug = 't-prosp';
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'oficina@qa.mx', true);
do $$
declare keep uuid := (select id from prospectos where name = 'Luis Interesado QA'); gone uuid := (select id from prospectos where name = 'Luis Regresa QA');
begin
  assert (merge_prospects(keep, gone) ->> 'ok')::boolean, 'se fusionan';
  assert (select prospecto_id from contact_messages where name = 'Luis Regresa QA') = keep, 'el mensaje queda en el que se conserva';
end $$;
select set_config('request.jwt.claim.email', '', true);

-- Alertas: se copia «qué busca».
insert into property_alerts (kind, name, phone, criteria) values ('search', 'Alerta QA', '528715550303', '{"type":"casa","zone":"Lerdo"}');
insert into contact_messages (name, email, phone, message, channel) values ('Alerta QA', '', '871 555 0303', 'Pidió avisos', 'alerta');
-- Lo que NO se vuelve prospecto: visitas, canal desconocido, sin contacto y spam.
insert into blocked_contacts (kind, value) values ('email', 'bot@spam.mx');
insert into contact_messages (name, email, phone, message, channel) values
  ('No visita QA', 'v@qa.mx', null, 'x', 'visita'), ('No cambio QA', 'v2@qa.mx', null, 'x', 'visita_cambio'), ('No canal QA', 'v3@qa.mx', null, 'x', 'testimonio'),
  ('No contacto QA', '', '', 'x', 'formulario'), ('No spam QA', 'bot@spam.mx', null, 'x', 'formulario');
do $$
begin
  assert (select search_criteria ->> 'zone' from prospectos where name = 'Alerta QA') = 'Lerdo' and (select source from prospectos where name = 'Alerta QA') = 'alerta', 'la alerta trae qué busca';
  assert (select count(*) from prospectos where name like 'No % QA') = 0, 'los demás no entran';
end $$;

-- Marcar como spam quita al prospecto intacto y «No es spam» lo regresa; uno que alguien ya tocó se queda.
update contact_messages set status = 'spam' where name = 'Con Ausencia QA';
do $$ begin assert not exists (select 1 from prospectos where name = 'Con Ausencia QA'), 'el spam se lleva su prospecto'; end $$;
update contact_messages set status = 'nuevo' where name = 'Con Ausencia QA';
do $$ begin assert (select count(*) from prospectos where name = 'Con Ausencia QA') = 1, '«No es spam» lo vuelve a crear'; end $$;
update prospectos set notes = 'Llamar por la tarde', updated_at = clock_timestamp() where name = 'Con Ausencia QA';
update contact_messages set status = 'spam' where name = 'Con Ausencia QA';
do $$ begin assert (select count(*) from prospectos where name = 'Con Ausencia QA') = 1, 'uno que alguien editó no se borra'; end $$;
update contact_messages set status = 'nuevo' where name = 'Con Ausencia QA';
update prospectos set last_contact_at = now() where name = 'Con Ausencia QA';
update contact_messages set status = 'spam' where name = 'Con Ausencia QA';
do $$ begin assert (select count(*) from prospectos where name = 'Con Ausencia QA') = 1, 'uno ya atendido no se borra'; end $$;
update contact_messages set status = 'atendido' where name = 'Alerta QA';
do $$ begin assert (select count(*) from prospectos where name = 'Alerta QA') = 1, 'marcar atendido no cambia nada'; end $$;

select set_config('request.headers', '{"x-forwarded-for":"10.9.8.9"}', true); -- otra conexión: el freno es de 10 por hora
-- Si solo falla el push, el prospecto se queda.
create or replace function cron_secret_for(p_function text) returns text language plpgsql as $$ begin raise exception 'sin secreto'; end $$;
alter table contact_messages disable trigger trg_notify_new_contact_message_push;
alter table contact_messages disable trigger trg_notify_new_contact_message;
insert into contact_messages (name, email, message) values ('Sin Push QA', 'sinpush@qa.mx', 'hola');
do $$ begin assert (select count(*) from prospectos where name = 'Sin Push QA' and advisor_id is not null) = 1, 'sin push, el prospecto se crea igual'; end $$;

-- Si algo falla por dentro, el mensaje se guarda igual.
create or replace function pick_prospect_advisor(p_property_id uuid) returns uuid language plpgsql as $$ begin raise exception 'falla de prueba'; end $$;
insert into contact_messages (name, email, message) values ('Con Falla QA', 'falla@qa.mx', 'hola');
do $$
begin
  assert (select count(*) from contact_messages where name = 'Con Falla QA') = 1, 'el mensaje se guardó';
  assert (select count(*) from prospectos where name = 'Con Falla QA') = 0, 'sin prospecto a medias';
end $$;

rollback;
