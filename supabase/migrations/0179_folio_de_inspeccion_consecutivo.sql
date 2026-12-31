-- ─────────────────────────────────────────────
-- 1060: el folio de cada inspección nueva es consecutivo (INSP-00001) y ya no cambia.
-- Los folios que ya se emitieron se quedan como están.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create sequence if not exists property_inspection_folio_seq;
revoke all on sequence property_inspection_folio_seq from public, anon, authenticated;

create or replace function property_inspection_set_folio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n bigint;
begin
  if tg_op = 'UPDATE' then
    new.folio := old.folio;
    return new;
  end if;
  if coalesce(trim(new.folio), '') = '' then
    loop
      n := nextval('property_inspection_folio_seq');
      new.folio := 'INSP-' || case when n < 100000 then lpad(n::text, 5, '0') else n::text end;
      exit when not exists (select 1 from property_inspections where folio = new.folio);
    end loop;
  elsif new.folio ~ '^INSP-[0-9]{5,9}$' then
    -- Al restaurar un respaldo llegan folios ya emitidos: el contador sigue desde el mayor.
    n := substring(new.folio from 6)::bigint;
    perform setval('property_inspection_folio_seq', greatest(n, (select last_value from property_inspection_folio_seq)));
  end if;
  return new;
end $$;

revoke all on function property_inspection_set_folio() from public, anon, authenticated;

drop trigger if exists property_inspection_folio on property_inspections;
create trigger property_inspection_folio before insert or update on property_inspections
  for each row execute function property_inspection_set_folio();
