
-- ─────────────────────────────────────────────
-- Historial y avisos que faltaban en el panel (2026-12-29)
-- Quién editó una propiedad, por qué se mandó a la papelera, dónde está publicada, historial de precios de unidades, segunda
-- búsqueda de un prospecto, aviso al nuevo asesor, registro de exportaciones, resultado de las alertas, nombre del personal,
-- informes mensuales en una sola consulta y captura de pantalla al reportar un problema.
-- Sin correr esto el panel sigue funcionando; solo faltan esos datos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists second_search jsonb;
alter table property_alerts add column if not exists last_send_at timestamptz;
alter table property_alerts add column if not exists last_send_error text;
alter table admin_access add column if not exists display_name text;

create table if not exists property_trash_notes (
  property_id uuid primary key references properties(id) on delete cascade,
  reason text not null,
  actor text default auth.email(),
  at timestamptz not null default now()
);
alter table property_trash_notes enable row level security;
drop policy if exists "Quien maneja propiedades anota la papelera" on property_trash_notes;
create policy "Quien maneja propiedades anota la papelera" on property_trash_notes for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on property_trash_notes;
create policy "Solo lectura: no inserta" on property_trash_notes as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_trash_notes;
create policy "Solo lectura: no modifica" on property_trash_notes as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_trash_notes;
create policy "Solo lectura: no borra" on property_trash_notes as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create table if not exists property_publications (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  channel text not null,
  url text,
  since date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists idx_property_publications_property on property_publications(property_id);
alter table property_publications enable row level security;
drop policy if exists "Quien maneja propiedades anota dónde está publicada" on property_publications;
create policy "Quien maneja propiedades anota dónde está publicada" on property_publications for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on property_publications;
create policy "Solo lectura: no inserta" on property_publications as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_publications;
create policy "Solo lectura: no modifica" on property_publications as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_publications;
create policy "Solo lectura: no borra" on property_publications as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create table if not exists development_price_log (
  id bigint generated always as identity primary key,
  development_id uuid not null references developments(id) on delete cascade,
  unit text not null,
  old_price numeric,
  new_price numeric,
  actor text,
  at timestamptz not null default now()
);
create index if not exists idx_development_price_log on development_price_log(development_id, at desc);
alter table development_price_log enable row level security;
drop policy if exists "Quien maneja propiedades ve precios de unidades" on development_price_log;
create policy "Quien maneja propiedades ve precios de unidades" on development_price_log for select using (has_admin_section('propiedades'));
revoke insert, update, delete, truncate on development_price_log from anon, authenticated;

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on development_price_log;
create policy "Solo lectura: no inserta" on development_price_log as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on development_price_log;
create policy "Solo lectura: no modifica" on development_price_log as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on development_price_log;
create policy "Solo lectura: no borra" on development_price_log as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function log_development_prices() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into development_price_log (development_id, unit, old_price, new_price, actor)
  select new.id, n.u ->> 'number', (o.u ->> 'price')::numeric, (n.u ->> 'price')::numeric, auth.email()
  from jsonb_array_elements(coalesce(new.units, '[]'::jsonb)) n(u)
  join jsonb_array_elements(coalesce(old.units, '[]'::jsonb)) o(u) on o.u ->> 'number' = n.u ->> 'number'
  where (o.u ->> 'price') is distinct from (n.u ->> 'price');
  return new;
end $$;
revoke execute on function log_development_prices() from public, anon, authenticated;
drop trigger if exists trg_log_development_prices on developments;
create trigger trg_log_development_prices after update of units on developments
for each row execute function log_development_prices();

-- Quién cambió qué en una propiedad (sale del registro de actividad, que solo ve el apartado Roles).
create or replace function get_property_edits(p_id uuid)
returns table (at timestamptz, actor text, action text, changed text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_admin_section('propiedades') or has_admin_section('naves_industriales')) then
    raise exception 'Sin acceso al apartado Propiedades' using errcode = '42501';
  end if;
  return query
    select a.at, a.actor, a.action, a.changed from audit_log a
    where a.table_name in ('properties', 'property_advisors') and a.row_id = p_id::text
    order by a.at desc limit 200;
end $$;
revoke all on function get_property_edits(uuid) from public, anon;
grant execute on function get_property_edits(uuid) to authenticated;

-- Descargas de datos personales en Actividad.
alter table audit_log drop constraint if exists audit_log_action_check;
alter table audit_log add constraint audit_log_action_check check (action in ('INSERT', 'UPDATE', 'DELETE', 'EXPORT'));
create or replace function log_data_export(p_table text, p_count int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_table <> 'clients' or not has_admin_section('clientes') or is_read_only_admin() then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  insert into audit_log (actor, table_name, action, label) values (auth.email(), p_table, 'EXPORT', greatest(p_count, 0)::text || ' registros');
end $$;
revoke all on function log_data_export(text, int) from public, anon;
grant execute on function log_data_export(text, int) to authenticated;

-- Los informes del mes en una sola consulta.
create or replace function visit_reports(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_admin_section('visitas') then
    raise exception 'Sin acceso al apartado Visitas' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(i, _visit_report_payload(i)) from unnest(p_ids) i), '{}'::jsonb);
end $$;
revoke all on function visit_reports(uuid[]) from public, anon;
grant execute on function visit_reports(uuid[]) to authenticated;

-- Al reasignar un prospecto, el nuevo asesor recibe el aviso en su teléfono con los últimos contactos.
create or replace function notify_prospect_reassigned() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  recent text;
begin
  if new.advisor_id is not null and new.advisor_id is distinct from old.advisor_id then
    begin
      select string_agg(concat_ws(': ', c.channel, c.note), ' · ' order by c.at desc) into recent
      from (select channel, note, at from prospecto_contactos where prospecto_id = new.id order by at desc limit 2) c;
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object(
          'advisorId', new.advisor_id,
          'title', 'Te asignaron un prospecto: ' || new.name,
          'body', left(coalesce(recent, new.looking_for, 'Todavía sin contactos anotados.'), 150),
          'url', '/admin/prospectos/' || new.id
        )
      );
    exception when others then
      raise warning 'No se pudo avisar la reasignación: %', sqlerrm; -- el cambio de asesor se guarda igual
    end;
  end if;
  return new;
end $$;
revoke execute on function notify_prospect_reassigned() from public, anon, authenticated;
drop trigger if exists trg_notify_prospect_reassigned on prospectos;
create trigger trg_notify_prospect_reassigned after update of advisor_id on prospectos
for each row execute function notify_prospect_reassigned();

-- Capturas al reportar un problema: las sube cualquiera del equipo y solo las ve el apartado Roles.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('problem-screenshots', 'problem-screenshots', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "El equipo sube capturas de problemas" on storage.objects;
create policy "El equipo sube capturas de problemas" on storage.objects for insert to authenticated
  with check (bucket_id = 'problem-screenshots' and exists (select 1 from admin_access a where a.email = lower(auth.email())));
drop policy if exists "El apartado roles ve capturas de problemas" on storage.objects;
create policy "El apartado roles ve capturas de problemas" on storage.objects for select to authenticated
  using (bucket_id = 'problem-screenshots' and has_admin_section('roles'));
