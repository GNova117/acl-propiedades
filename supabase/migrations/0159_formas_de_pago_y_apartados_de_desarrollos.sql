-- ─────────────────────────────────────────────
-- Formas de pago y apartados de desarrollos (2026-12-08)
-- Dos piezas para vender en preventa:
-- · Formas de pago: cada desarrollo puede traer sus planes (`payment_plans`, jsonb: nombre, % de enganche, número de
--   mensualidades, % en mensualidades y % de descuento; lo demás se paga a la entrega), lo que cuesta apartar una unidad
--   (`reservation_amount`, se abona al enganche) y cuántos días dura el apartado (`reservation_days`). Es información
--   pública, como los precios: el sitio la muestra en la página y en la ficha de cada departamento o lote.
-- · Apartados (`development_holds`): quién apartó qué unidad, cuánto dio y hasta cuándo tiene para dar el enganche. Es una
--   tabla aparte porque `developments` se lee en público y aquí hay nombre y teléfono. Solo quien tiene el apartado
--   Propiedades la ve y la maneja (igual que los desarrollos). A lo mucho un apartado vigente por unidad.
--   Al registrar un apartado la unidad pasa a «apartada»; al concretarlo, a «vendida»; al cancelarlo (liberarlo), vuelve a
--   «disponible». Lo hace la base (trigger), así la disponibilidad que ve el público nunca queda desfasada del apartado.
--   Entra a los derechos ARCO igual que los apartados de propiedades: al cancelar se anonimiza.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists payment_plans jsonb not null default '[]'::jsonb;
alter table developments drop constraint if exists developments_payment_plans_check;
alter table developments add constraint developments_payment_plans_check
  check (jsonb_typeof(payment_plans) = 'array' and jsonb_array_length(payment_plans) <= 5);

alter table developments add column if not exists reservation_amount numeric;
alter table developments drop constraint if exists developments_reservation_amount_check;
alter table developments add constraint developments_reservation_amount_check check (reservation_amount is null or reservation_amount >= 0);

alter table developments add column if not exists reservation_days integer;
alter table developments drop constraint if exists developments_reservation_days_check;
alter table developments add constraint developments_reservation_days_check check (reservation_days is null or reservation_days between 1 and 90);

create table if not exists development_holds (
  id uuid primary key default gen_random_uuid(),
  development_id uuid not null references developments(id) on delete cascade,
  unit_number text not null check (char_length(btrim(unit_number)) between 1 and 40),
  advisor_id uuid references advisors(id) on delete set null default my_advisor_id(),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  buyer_phone text check (buyer_phone is null or char_length(buyer_phone) <= 30),
  amount numeric not null check (amount >= 0),
  due_date date not null,
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'vigente' check (status in ('vigente', 'concretado', 'cancelado')),
  created_by text default auth.email(),
  created_at timestamptz not null default now()
);

create index if not exists idx_development_holds_development on development_holds(development_id, created_at desc);
create index if not exists idx_development_holds_due on development_holds(due_date) where status = 'vigente';
create unique index if not exists uniq_development_holds_vigente on development_holds(development_id, unit_number) where status = 'vigente';

alter table development_holds enable row level security;

drop policy if exists "Rol con apartado propiedades maneja development_holds" on development_holds;
create policy "Rol con apartado propiedades maneja development_holds" on development_holds for all
  using (has_admin_section('propiedades'))
  with check (has_admin_section('propiedades'));

-- El rol de visita (solo lectura) no escribe aquí: mismas políticas restrictivas que el resto de las tablas (0118, 0154).
drop policy if exists "Solo lectura: no inserta" on development_holds;
create policy "Solo lectura: no inserta" on development_holds as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on development_holds;
create policy "Solo lectura: no modifica" on development_holds as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on development_holds;
create policy "Solo lectura: no borra" on development_holds as restrictive for delete to authenticated using (not (select is_read_only_admin()));

revoke all on development_holds from anon;
grant select, insert, update, delete on development_holds to authenticated;

-- Un apartado solo se registra para una unidad que existe en el desarrollo y que no está vendida.
create or replace function development_hold_check_unit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  unit_status text;
begin
  select u ->> 'status' into unit_status
  from developments d, jsonb_array_elements(d.units) as u
  where d.id = new.development_id and u ->> 'number' = new.unit_number
  limit 1;
  if unit_status is null then
    raise exception 'La unidad % no existe en este desarrollo', new.unit_number using errcode = '23503';
  end if;
  if unit_status = 'vendida' then
    raise exception 'La unidad % ya está vendida', new.unit_number using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists development_holds_check_unit on development_holds;
create trigger development_holds_check_unit before insert on development_holds
  for each row execute function development_hold_check_unit();

-- El estatus de la unidad sigue al apartado: nuevo → «apartada» (si estaba disponible); concretado → «vendida»;
-- cancelado → «disponible» (si seguía apartada). Corre con los permisos de quien registra el apartado (sin security definer).
create or replace function development_hold_unit_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  from_status text;
  next_status text;
begin
  if tg_op = 'INSERT' and new.status = 'vigente' then
    from_status := 'disponible';
    next_status := 'apartada';
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'concretado' then
      next_status := 'vendida';
    elsif new.status = 'cancelado' then
      from_status := 'apartada';
      next_status := 'disponible';
    end if;
  end if;

  if next_status is not null then
    update developments d
    set units = (
          select coalesce(jsonb_agg(
            case
              when e.u ->> 'number' = new.unit_number and (from_status is null or e.u ->> 'status' = from_status)
                then jsonb_set(e.u, '{status}', to_jsonb(next_status))
              else e.u
            end
            order by e.ord), '[]'::jsonb)
          from jsonb_array_elements(d.units) with ordinality as e(u, ord)
        ),
        updated_at = now()
    where d.id = new.development_id;
  end if;
  return new;
end;
$$;

drop trigger if exists development_holds_unit_status on development_holds;
create trigger development_holds_unit_status after insert or update of status on development_holds
  for each row execute function development_hold_unit_status();

-- Derechos ARCO: los apartados de desarrollos se buscan por teléfono y al cancelar se anonimizan (como los de propiedades).
create or replace function arco_sources()
returns table (tbl text, ecol text, pcol text, act text, scrub text)
language sql
immutable
as $$
  select * from (values
    ('agenda_citas',      'contact_email', 'contact_phone', 'scrub',    'contact_name = null, contact_phone = null, contact_email = null'),
    ('property_visits',   null,            'prospect_phone', 'scrub',   'prospect_name = null, prospect_phone = null'),
    ('property_holds',    null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('development_holds', null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('contact_messages',  'email',         'phone',         'delete',   null),
    ('prospectos',        'email',         'phone',         'delete',   null),
    ('property_alerts',   'email',         'phone',         'delete',   null),
    ('clients',           'email',         'phone',         'retain',   null)
  ) as s(tbl, ecol, pcol, act, scrub)
$$;

revoke execute on function arco_sources() from public, anon, authenticated;
