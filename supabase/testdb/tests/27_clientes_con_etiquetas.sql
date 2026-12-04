-- Clientes con etiquetas y fecha de compra (0139).
begin;

insert into clients (id, name, type) values ('00000000-0000-0000-0000-0000000000c9', 'Cliente Etiquetas', 'comprador');

do $$
declare ok boolean;
begin
  assert (select tags = '{}' and purchase_date is null from clients where id = '00000000-0000-0000-0000-0000000000c9'), 'parten vacíos';
  update clients set tags = array['inversionista', 'primera vivienda'], purchase_date = date '2025-06-15' where id = '00000000-0000-0000-0000-0000000000c9';
  assert (select 'inversionista' = any(tags) and purchase_date = date '2025-06-15' from clients where id = '00000000-0000-0000-0000-0000000000c9'), 'guarda etiquetas y fecha de compra';
  assert (select count(*) from clients where tags @> array['inversionista']) = 1, 'se busca por etiqueta';
  begin
    update clients set tags = array['a','b','c','d','e','f','g','h','i'] where id = '00000000-0000-0000-0000-0000000000c9'; ok := true;
  exception when check_violation then ok := false; end;
  assert not ok, 'no más de 8 etiquetas';
end $$;

rollback;
