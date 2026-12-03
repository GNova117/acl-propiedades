-- Citas en serie y «no avisar» la baja de precio (0144).
begin;

insert into advisors (id, name, phone, email, whatsapp, bio, active, show_in_team)
values ('00000000-0000-0000-0000-0000000000e1', 'Asesor Serie', '8711111111', 'serie@acl.mx', '528711111111', 'x', true, true);
insert into properties (id, title, type, operation_type, price, status, active, description, zone, address, area_m2, code, lat, lng)
values ('00000000-0000-0000-0000-0000000000e2', 'Casa Alerta', 'casa', 'compra', 1000000, 'disponible', true, 'x', 'Lerdo', 'Calle 1', 200, 'ACL-9501', 25.5, -103.4);

do $$
declare pid constant uuid := '00000000-0000-0000-0000-0000000000e2'; sid constant uuid := '00000000-0000-0000-0000-0000000000e3';
begin
  -- Citas en serie: comparten serie_id y se cuentan juntas.
  insert into agenda_citas (advisor_id, titulo, fecha, hora, serie_id) values
    ('00000000-0000-0000-0000-0000000000e1', 'Junta semanal', date '2026-12-07', time '10:00', sid),
    ('00000000-0000-0000-0000-0000000000e1', 'Junta semanal', date '2026-12-14', time '10:00', sid),
    ('00000000-0000-0000-0000-0000000000e1', 'Cita suelta', date '2026-12-08', time '12:00', null);
  assert (select count(*) from agenda_citas where serie_id = sid) = 2, 'la serie junta sus citas';
  assert (select count(*) from agenda_citas where serie_id is null and titulo = 'Cita suelta') = 1, 'una cita normal no trae serie';

  -- «No avisar»: se guarda el precio nuevo; si el precio sube, se limpia solo.
  assert (select price_alert_muted_price is null from properties where id = pid), 'parte sin silenciar';
  update properties set price = 900000 where id = pid;
  assert (select previous_price = 1000000 from properties where id = pid), 'la rebaja sigue guardando el precio anterior';
  update properties set price_alert_muted_price = 900000 where id = pid;
  assert (select price_alert_muted_price = 900000 from properties where id = pid), 'guarda el precio silenciado';
  update properties set price = 850000 where id = pid;
  assert (select price_alert_muted_price = 900000 from properties where id = pid), 'una baja posterior no borra el silencio (la función avisa porque baja de 900 mil)';
  update properties set price = 950000 where id = pid;
  assert (select price_alert_muted_price is null and previous_price is null from properties where id = pid), 'al subir el precio se limpia el silencio';
end $$;

rollback;
