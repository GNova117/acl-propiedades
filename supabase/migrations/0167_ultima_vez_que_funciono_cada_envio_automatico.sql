
-- ─────────────────────────────────────────────
-- Última vez que funcionó cada envío automático (2026-12-29)
-- Los recordatorios, alertas y reportes podían dejar de salir sin que nadie lo notara. Cada función programada anota aquí
-- cuándo terminó bien (supabase/functions/_shared/jobRun.js) y el panel lo muestra en Respaldo. Sin correr esto los envíos
-- siguen igual; solo no queda anotado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists job_runs (
  job text primary key check (job ~ '^[a-z0-9-]{1,60}$'),
  last_ok_at timestamptz not null default now()
);

alter table job_runs enable row level security;

-- Solo escribe la función con la service role key (no hay políticas para insertar ni cambiar).
drop policy if exists "Rol con apartado roles lee job_runs" on job_runs;
create policy "Rol con apartado roles lee job_runs" on job_runs for select using (has_admin_section('roles'));

-- Rol de «solo lectura» (migración 0118): toda tabla lleva sus tres políticas restrictivas, también esta.
drop policy if exists "Solo lectura: no inserta" on job_runs;
create policy "Solo lectura: no inserta" on job_runs as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on job_runs;
create policy "Solo lectura: no modifica" on job_runs as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on job_runs;
create policy "Solo lectura: no borra" on job_runs as restrictive for delete to authenticated using (not (select is_read_only_admin()));
