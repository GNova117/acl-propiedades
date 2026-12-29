
-- ─────────────────────────────────────────────
-- Tarifas, plantillas, metas, reporte semanal, actividad y trámites (2026-12-29)
-- Auditoría 1074, 1086, 1095, 1115, 1120, 1132, 1145, 1148 y 1188.
-- Solo agrega columnas, una tabla y permisos de lectura: nada se borra ni cambia lo ya capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Gastos: desde cuándo aplica cada tarifa y su historial (1074) ──
alter table expense_concepts add column if not exists vigente_desde date;
alter table expense_concepts add column if not exists updated_by text;

create table if not exists expense_concept_history (
  id bigint generated always as identity primary key,
  concept_id uuid not null,
  municipality text not null,
  profile text not null,
  name text not null,
  kind text not null,
  value numeric not null,
  vigente_desde date,
  changed_at timestamptz not null default now(),
  changed_by text
);
create index if not exists idx_expense_concept_history on expense_concept_history (concept_id, changed_at desc);
alter table expense_concept_history enable row level security;
drop policy if exists "Rol con apartado gastos ve el historial de tarifas" on expense_concept_history;
create policy "Rol con apartado gastos ve el historial de tarifas" on expense_concept_history for select using (has_admin_section('gastos'));
revoke insert, update, delete, truncate on expense_concept_history from anon, authenticated;
grant select on expense_concept_history to authenticated;
drop policy if exists "Solo lectura: no inserta" on expense_concept_history;
create policy "Solo lectura: no inserta" on expense_concept_history as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on expense_concept_history;
create policy "Solo lectura: no modifica" on expense_concept_history as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on expense_concept_history;
create policy "Solo lectura: no borra" on expense_concept_history as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function expense_concept_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_by := auth.email();
  if tg_op = 'UPDATE' and (new.value, new.kind, new.name, new.vigente_desde) is distinct from (old.value, old.kind, old.name, old.vigente_desde) then
    insert into expense_concept_history (concept_id, municipality, profile, name, kind, value, vigente_desde, changed_by)
    values (old.id, old.municipality, old.profile, old.name, old.kind, old.value, old.vigente_desde, auth.email());
  end if;
  return new;
end;
$$;
revoke execute on function expense_concept_keep_history() from public, anon, authenticated;
drop trigger if exists trg_expense_concept_history on expense_concepts;
create trigger trg_expense_concept_history before insert or update on expense_concepts
  for each row execute function expense_concept_keep_history();

-- ── Valuación: ajustes por estado, antigüedad y esquina (1086) ──
alter table valuation_estimates add column if not exists adjustments jsonb;

-- ── Materiales: el porcentaje para avisar de un alza es de toda la oficina (1095) ──
drop policy if exists "Personal de materiales crea el umbral de alzas" on site_settings;
create policy "Personal de materiales crea el umbral de alzas" on site_settings for insert
  with check (key = 'material_rise_threshold' and has_admin_section('materiales'));
drop policy if exists "Personal de materiales edita el umbral de alzas" on site_settings;
create policy "Personal de materiales edita el umbral de alzas" on site_settings for update
  using (key = 'material_rise_threshold' and has_admin_section('materiales'))
  with check (key = 'material_rise_threshold' and has_admin_section('materiales'));

-- ── Plantillas de documentos: se guardan las últimas cinco versiones (1115) ──
alter table document_templates add column if not exists versions jsonb not null default '[]';

create or replace function document_template_keep_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.versions := old.versions;
  if (new.name, new.body, new.custom_fields) is distinct from (old.name, old.body, old.custom_fields) then
    select coalesce(jsonb_agg(v order by n), '[]'::jsonb) into new.versions
    from jsonb_array_elements(
      jsonb_build_array(jsonb_build_object('at', now(), 'by', auth.email(), 'name', old.name, 'body', old.body, 'custom_fields', old.custom_fields)) || old.versions
    ) with ordinality as x(v, n)
    where n <= 5;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_document_template_version on document_templates;
create trigger trg_document_template_version before update on document_templates
  for each row execute function document_template_keep_version();

-- ── Trámite del cliente: lo que pide la notaría, con fecha y responsable (1120) ──
alter table client_tramites add column if not exists notary_checklist jsonb not null default '{}';

-- ── Reportes: quien ve reportes también ve las metas (1132) ──
drop policy if exists "Reportes ve las metas" on advisor_goals;
create policy "Reportes ve las metas" on advisor_goals for select using (has_admin_section('reportes'));

-- ── Operaciones compartidas ligadas a la venta registrada (1145) ──
alter table shared_operations add column if not exists venta_id uuid references ventas(id) on delete set null;

-- ── Reporte semanal: a quién ya le llegó, para reintentar solo con quien faltó (1148) ──
alter table reporte_semanal_enviados add column if not exists enviados text[] not null default '{}';

-- ── Actividad: antes y después de los datos que no son personales (1188) ──
alter table audit_log add column if not exists diff jsonb;

create or replace function audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  j jsonb;
  o jsonb;
  changed_cols text[];
  cambios jsonb;
  visibles text[] := array['price', 'status', 'active', 'featured', 'stage', 'zone', 'type', 'operation', 'price_per_m2', 'land_price_per_m2',
                          'm2', 'land_m2', 'built_m2', 'bedrooms', 'bathrooms', 'monto', 'amount', 'total', 'fecha_venta', 'read_only', 'sections'];
begin
  if tg_op = 'DELETE' then
    j := to_jsonb(old);
  else
    j := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    select array_agg(k order by k) into changed_cols
    from jsonb_object_keys(j) k
    where k <> 'updated_at' and (j -> k) is distinct from (o -> k);
    -- Si lo único que cambió fue updated_at, no vale la pena registrarlo.
    if changed_cols is null then
      return new;
    end if;
    select jsonb_object_agg(k, jsonb_build_array(o -> k, j -> k)) into cambios
    from unnest(changed_cols) k
    where k = any(visibles);
  end if;

  insert into audit_log (actor, table_name, action, row_id, label, changed, diff)
  values (
    auth.email(),
    tg_table_name,
    tg_op,
    coalesce(j ->> 'id', j ->> 'property_id'),
    left(coalesce(j ->> 'name', j ->> 'title', j ->> 'reference', j ->> 'key_label', j ->> 'address', j ->> 'email', j ->> 'doc_type', j ->> 'slug', j ->> 'id'), 120),
    changed_cols,
    cambios
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke execute on function audit_row_change() from public, anon, authenticated;
