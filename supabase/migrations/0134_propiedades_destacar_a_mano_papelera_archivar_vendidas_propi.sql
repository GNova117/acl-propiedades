
-- ─────────────────────────────────────────────
-- Propiedades: destacar a mano, papelera, archivar vendidas, propietario ligado y preguntas propias (2026-12-02)
-- Auditoría 455, 454, 412, 426 y 311.
-- · 455 `featured_at`: una propiedad «fijada» sale primero en las destacadas del inicio (las demás siguen eligiéndose solas).
-- · 454 `deleted_at`: borrar manda a la papelera (queda inactiva, así que el público no la ve) y se puede restaurar; el borrado
--   definitivo sigue existiendo, pero desde la papelera.
-- · 412 `archived_at` y la regla `property_archive_rule`: las vendidas con más de N días se archivan solas (inactivas, con marca). Viene
--   APAGADA: el equipo la activa cuando quiera. Un archivo no borra nada; se restaura desde el panel.
-- · 426 `property_owners`: el cliente vendedor ligado a la propiedad. Tabla aparte, solo para el personal: la API pública lee
--   `properties` completa y no debe saber quién es el dueño.
-- · 311 `faqs`: preguntas y respuestas propias de la propiedad (hasta 10), que la ficha suma a las que arma sola.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists featured_at timestamptz;
alter table properties add column if not exists deleted_at timestamptz;
alter table properties add column if not exists archived_at timestamptz;
alter table properties add column if not exists faqs jsonb not null default '[]'::jsonb;

alter table properties drop constraint if exists properties_faqs_check;
alter table properties add constraint properties_faqs_check
  check (jsonb_typeof(faqs) = 'array' and jsonb_array_length(faqs) <= 10);

create index if not exists idx_properties_featured on properties (featured_at desc) where featured_at is not null;
create index if not exists idx_properties_deleted on properties (deleted_at) where deleted_at is not null;
create index if not exists idx_properties_archived on properties (archived_at) where archived_at is not null;

-- Propietario (cliente vendedor) de cada propiedad. Una propiedad, un propietario.
create table if not exists property_owners (
  property_id uuid primary key references properties(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists idx_property_owners_client on property_owners (client_id);

alter table property_owners enable row level security;
revoke all on property_owners from anon;
drop policy if exists "Rol con apartado propiedades o clientes maneja property_owners" on property_owners;
create policy "Rol con apartado propiedades o clientes maneja property_owners" on property_owners for all to authenticated
  using (has_admin_section('propiedades') or has_admin_section('clientes'))
  with check (has_admin_section('propiedades') or has_admin_section('clientes'));

-- Regla de archivo automático de vendidas (una sola fila).
create table if not exists property_archive_rule (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  days integer not null default 180 check (days between 30 and 3650),
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into property_archive_rule (id) values (true) on conflict (id) do nothing;

alter table property_archive_rule enable row level security;
revoke all on property_archive_rule from anon;
drop policy if exists "Rol con apartado propiedades maneja property_archive_rule" on property_archive_rule;
create policy "Rol con apartado propiedades maneja property_archive_rule" on property_archive_rule for all to authenticated
  using (has_admin_section('propiedades')) with check (has_admin_section('propiedades'));

-- Qué propiedades vendidas ya cumplieron el plazo (para el aviso «se archivarían N» y para la corrida).
-- La fecha es la de la venta registrada; sin venta registrada, la última vez que cambió la propiedad.
create or replace function ventas_por_archivar(p_days integer)
returns table (id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from properties p
  left join ventas v on v.property_id = p.id
  where p.status = 'vendida'
    and p.active
    and p.deleted_at is null
    and coalesce(v.fecha_venta, p.updated_at::date) < (now() - make_interval(days => p_days))::date;
$$;

revoke all on function ventas_por_archivar(integer) from public, anon;
grant execute on function ventas_por_archivar(integer) to authenticated, service_role;

-- La corrida diaria: archiva (inactiva y marca) las vencidas, solo si la regla está encendida. Solo la service role o el dueño de la base.
create or replace function archivar_vendidas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  rule property_archive_rule;
  n integer := 0;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  select * into rule from property_archive_rule where id;
  if not found or not rule.enabled then
    return 0;
  end if;
  update properties set active = false, archived_at = now()
  where id in (select v.id from ventas_por_archivar(rule.days) v);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function archivar_vendidas() from public, anon, authenticated;
grant execute on function archivar_vendidas() to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'archivar-vendidas') then
    perform cron.unschedule('archivar-vendidas');
  end if;
  perform cron.schedule('archivar-vendidas', '10 8 * * *', 'select archivar_vendidas()');
end $$;
