-- ─────────────────────────────────────────────
-- Ajustes del sitio, con el interruptor de temporada (2026-12-02)
-- Auditoría 453 (y base de 456–457).
-- · `site_settings`: ajustes públicos del sitio en pares clave → valor. Hoy trae uno: `season` (decoraciones de temporada), con
--   modo «auto» (por la fecha, como siempre), «off» (apagadas) o el id de una temporada para dejarla puesta.
-- · Cualquiera puede leerlos (el sitio los necesita para pintarse); solo escribe quien tenga el apartado `sitio`
--   (se le da al rol Administrador; a los demás se les activa en Roles y accesos).
-- Sin correr esto el sitio sigue igual: las decoraciones salen por la fecha, y `?temporada=` en la URL sigue funcionando.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists site_settings (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- La temporada, si se guarda, es «auto», «off» o un id con letras minúsculas, números y guiones.
alter table site_settings drop constraint if exists site_settings_season_check;
alter table site_settings add constraint site_settings_season_check
  check (key <> 'season' or (value ->> 'mode') ~ '^(auto|off|[a-z0-9-]{1,40})$');

alter table site_settings enable row level security;

drop policy if exists "Todos ven los ajustes del sitio" on site_settings;
create policy "Todos ven los ajustes del sitio" on site_settings for select using (true);

drop policy if exists "Personal con sitio crea ajustes" on site_settings;
create policy "Personal con sitio crea ajustes" on site_settings for insert with check (has_admin_section('sitio'));

drop policy if exists "Personal con sitio edita ajustes" on site_settings;
create policy "Personal con sitio edita ajustes" on site_settings for update
  using (has_admin_section('sitio')) with check (has_admin_section('sitio'));

drop policy if exists "Personal con sitio borra ajustes" on site_settings;
create policy "Personal con sitio borra ajustes" on site_settings for delete using (has_admin_section('sitio'));

grant select on site_settings to anon, authenticated;
grant insert, update, delete on site_settings to authenticated;

do $$
begin
  if to_regprocedure('public.audit_row_change()') is not null then
    drop trigger if exists trg_audit_row_change on site_settings;
    create trigger trg_audit_row_change after insert or update or delete on site_settings
      for each row execute function audit_row_change();
  end if;
end;
$$;

update admin_roles
set sections = array_append(sections, 'sitio')
where slug = 'admin' and not ('sitio' = any(sections));
