
-- ─────────────────────────────────────────────
-- Historial de precios de materiales (2026-12-03)
-- Auditoría 452: avisar cuando un material sube más de X % respecto a su precio anterior.
-- El catálogo solo guardaba el precio vigente y cada cambio pisaba el anterior; no había con qué comparar.
-- · `material_price_history`: una fila cada vez que cambia el precio interno o el externo de un material (con el precio de antes y el
--   de ahora, quién y cuándo), más una fila al dar de alta el material. La llena un disparador del catálogo: no depende de la pantalla.
-- · La ven y la manejan los usuarios con sesión (igual que el catálogo). Borrar un material borra su historial.
-- No es un registro de compras (el sistema no captura compras): compara cada precio nuevo con el anterior del catálogo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists material_price_history (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials_catalog(id) on delete cascade,
  unit_price_internal numeric,
  unit_price_external numeric,
  previous_internal numeric,
  previous_external numeric,
  changed_at timestamptz not null default now(),
  changed_by text default auth.email()
);

create index if not exists idx_material_price_history_material on material_price_history(material_id, changed_at desc);
create index if not exists idx_material_price_history_recent on material_price_history(changed_at desc);

alter table material_price_history enable row level security;

drop policy if exists "Authenticated read material_price_history" on material_price_history;
create policy "Authenticated read material_price_history" on material_price_history for select using (auth.role() = 'authenticated');

grant select on material_price_history to authenticated;

create or replace function log_material_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.unit_price_internal is not null or new.unit_price_external is not null then
      insert into material_price_history (material_id, unit_price_internal, unit_price_external)
      values (new.id, new.unit_price_internal, new.unit_price_external);
    end if;
  elsif new.unit_price_internal is distinct from old.unit_price_internal
     or new.unit_price_external is distinct from old.unit_price_external then
    insert into material_price_history (material_id, unit_price_internal, unit_price_external, previous_internal, previous_external)
    values (new.id, new.unit_price_internal, new.unit_price_external, old.unit_price_internal, old.unit_price_external);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_log_material_price_change on materials_catalog;
create trigger trg_log_material_price_change after insert or update on materials_catalog
  for each row execute function log_material_price_change();
