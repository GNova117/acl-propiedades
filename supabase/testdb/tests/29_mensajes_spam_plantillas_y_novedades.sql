-- Mensajes: spam y bloqueo, plantillas editables y novedades sin leer (0139).
begin;

do $$
declare ok boolean; v_status text; v_hits int;
begin
  -- Normalización: correo en minúsculas, teléfono por sus últimos 10 dígitos.
  assert normalize_contact_email('  Spam@Correo.COM ') = 'spam@correo.com', 'correo en minúsculas';
  assert normalize_contact_phone('+52 (871) 123-4567') = '8711234567', 'teléfono: últimos 10 dígitos';
  assert normalize_contact_phone('12345') is null, 'menos de 7 dígitos no es teléfono';

  insert into blocked_contacts (kind, value, reason) values ('email', 'spam@correo.com', 'publicidad'), ('phone', '8711234567', null);

  -- Un mensaje de un correo bloqueado entra como spam y se cuenta el intento.
  insert into contact_messages (name, email, message) values ('Bot', 'SPAM@correo.com', 'compra seguidores') returning status into v_status;
  assert v_status = 'spam', 'correo bloqueado → spam';
  select hits into v_hits from blocked_contacts where kind = 'email';
  assert v_hits = 1, 'se cuenta el intento';

  -- También por teléfono, con otro formato.
  insert into contact_messages (name, email, phone, message) values ('Bot 2', 'otro@correo.com', '871 123 45 67', 'hola') returning status into v_status;
  assert v_status = 'spam', 'teléfono bloqueado → spam';

  -- Un contacto normal sigue entrando como nuevo.
  insert into contact_messages (name, email, phone, message) values ('Ana', 'ana@correo.com', '8719999999', 'Quiero ver la casa') returning status into v_status;
  assert v_status = 'nuevo', 'un contacto normal entra como nuevo';

  -- Plantillas: una sola fila por clave, con texto.
  insert into message_templates (key, body) values ('thanks', 'Gracias {{name}}');
  begin insert into message_templates (key, body) values ('thanks', 'otra'); ok := true; exception when unique_violation then ok := false; end;
  assert not ok, 'una fila por plantilla';
  begin insert into message_templates (key, body) values ('vacia', '   '); ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'el texto no puede ir vacío';

  -- Novedades leídas: una fila por persona.
  insert into site_updates_seen (email) values ('asesor@correo.com');
  begin insert into site_updates_seen (email) values ('asesor@correo.com'); ok := true; exception when unique_violation then ok := false; end;
  assert not ok, 'una fila por persona';
end $$;

-- Con sesión de asesor sin el apartado «mensajes» no se ve ni se edita la lista de bloqueados.
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"sinacceso@correo.com"}', true);
do $$
begin
  assert (select count(*) from blocked_contacts) = 0, 'sin el apartado mensajes no se ven los bloqueados';
  assert (select count(*) from message_templates) = 0, 'sin el apartado mensajes no se ven las plantillas';
end $$;
reset role;

rollback;
