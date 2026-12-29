
-- ─────────────────────────────────────────────
-- Campos que faltaban en el panel (2026-12-29)
-- Quién atendió un mensaje, etiquetas de prospectos, estado y fechas de una remodelación, etapa de sus fotos, video y folleto
-- de un desarrollo, informes del mes ya enviados, cambios de asesor de un prospecto y la casa de cada llave.
-- Sin correr esto el panel sigue funcionando; solo no se guardan esos datos nuevos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table contact_messages add column if not exists handled_by text;
alter table contact_messages add column if not exists handled_at timestamptz;
alter table contact_messages add column if not exists handled_note text;

alter table prospectos add column if not exists tags text[] not null default '{}';

alter table remodel_projects add column if not exists status text check (status in ('por_iniciar', 'en_obra', 'pausado', 'terminado'));
alter table remodel_projects add column if not exists start_date date;
alter table remodel_projects add column if not exists end_date date;
alter table remodel_projects add column if not exists contractor text;

alter table remodel_progress_entries add column if not exists stage text check (stage in ('antes', 'durante', 'despues'));

-- Se muestran en el sitio: son enlaces que entrega la constructora.
alter table developments add column if not exists video_url text;
alter table developments add column if not exists tour_url text;
alter table developments add column if not exists brochure_url text;

alter table secretaria_llaves add column if not exists property_id uuid references properties(id) on delete set null;

create table if not exists visit_report_sends (
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  property_id uuid not null references properties(id) on delete cascade,
  sent_by text default auth.email(),
  sent_at timestamptz not null default now(),
  primary key (month, property_id)
);
alter table visit_report_sends enable row level security;
drop policy if exists "Rol con apartado visitas maneja informes enviados" on visit_report_sends;
create policy "Rol con apartado visitas maneja informes enviados" on visit_report_sends for all
  using (has_admin_section('visitas')) with check (has_admin_section('visitas'));

create table if not exists prospecto_asesores (
  id bigint generated always as identity primary key,
  prospecto_id uuid not null references prospectos(id) on delete cascade,
  advisor_id uuid references advisors(id) on delete set null,
  at timestamptz not null default now(),
  actor text
);
create index if not exists idx_prospecto_asesores_prospecto on prospecto_asesores(prospecto_id, at);
alter table prospecto_asesores enable row level security;
drop policy if exists "Ver cambios de asesor de mis prospectos" on prospecto_asesores;
create policy "Ver cambios de asesor de mis prospectos" on prospecto_asesores for select
  using (exists (select 1 from prospectos p where p.id = prospecto_asesores.prospecto_id));
revoke insert, update, delete, truncate on prospecto_asesores from anon, authenticated;

create or replace function log_prospect_advisor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.advisor_id is distinct from old.advisor_id then
    insert into prospecto_asesores (prospecto_id, advisor_id, actor) values (new.id, new.advisor_id, auth.email());
  end if;
  return new;
end $$;
revoke execute on function log_prospect_advisor() from public, anon, authenticated;

drop trigger if exists trg_log_prospect_advisor on prospectos;
create trigger trg_log_prospect_advisor
after update of advisor_id on prospectos
for each row execute function log_prospect_advisor();

-- Rol de «solo lectura» (migración 0118): toda tabla nueva lleva sus tres políticas restrictivas.
drop policy if exists "Solo lectura: no inserta" on visit_report_sends;
create policy "Solo lectura: no inserta" on visit_report_sends as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on visit_report_sends;
create policy "Solo lectura: no modifica" on visit_report_sends as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on visit_report_sends;
create policy "Solo lectura: no borra" on visit_report_sends as restrictive for delete to authenticated using (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no inserta" on prospecto_asesores;
create policy "Solo lectura: no inserta" on prospecto_asesores as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on prospecto_asesores;
create policy "Solo lectura: no modifica" on prospecto_asesores as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on prospecto_asesores;
create policy "Solo lectura: no borra" on prospecto_asesores as restrictive for delete to authenticated using (not (select is_read_only_admin()));
