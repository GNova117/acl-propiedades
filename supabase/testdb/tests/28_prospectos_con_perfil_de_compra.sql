-- Prospectos con tipo de crédito, monto preaprobado, urgencia y varias zonas (0140).
begin;

insert into prospectos (id, name, phone) values ('00000000-0000-0000-0000-0000000000b9', 'Prospecto Perfil', '8711112222');

do $$
declare ok boolean;
begin
  assert (select credit_type is null and preapproved_amount is null and purchase_urgency is null and interest_zones = '{}'
          from prospectos where id = '00000000-0000-0000-0000-0000000000b9'), 'parten vacíos';
  update prospectos set credit_type = 'infonavit', preapproved_amount = 1450000, purchase_urgency = '1_3_meses', interest_zones = array['Senderos', 'Las Villas']
    where id = '00000000-0000-0000-0000-0000000000b9';
  assert (select credit_type = 'infonavit' and preapproved_amount = 1450000 and purchase_urgency = '1_3_meses' and array_length(interest_zones, 1) = 2
          from prospectos where id = '00000000-0000-0000-0000-0000000000b9'), 'guarda el perfil';
  begin update prospectos set credit_type = 'cripto' where id = '00000000-0000-0000-0000-0000000000b9'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'tipo de crédito desconocido';
  begin update prospectos set purchase_urgency = 'ayer' where id = '00000000-0000-0000-0000-0000000000b9'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'urgencia desconocida';
  begin update prospectos set preapproved_amount = -1 where id = '00000000-0000-0000-0000-0000000000b9'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'monto negativo';
  begin update prospectos set interest_zones = array['a','b','c','d','e','f','g'] where id = '00000000-0000-0000-0000-0000000000b9'; ok := true; exception when check_violation then ok := false; end;
  assert not ok, 'no más de 6 zonas';
end $$;

rollback;
