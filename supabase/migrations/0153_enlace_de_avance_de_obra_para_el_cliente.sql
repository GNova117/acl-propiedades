-- ─────────────────────────────────────────────
-- Enlace de avance de obra para el cliente (2026-12-03)
-- Auditoría 451. Desde el avance de una remodelación se genera un enlace privado y con vigencia para que el cliente vea las
-- fotos de avance con sus notas, sin iniciar sesión (como el informe del vendedor). Las fotos viven en un bucket PRIVADO, así que
-- el enlace no las toca directo: la función `avance-obra` (service role) valida el enlace y devuelve URLs firmadas de corta
-- duración. Nunca se comparten los recibos, los materiales, los montos ni las notas internas del proyecto.
-- Esta tabla solo la leen y manejan quienes tienen el apartado Remodelaciones; el público no tiene política de lectura.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists remodel_share_links (
  token text primary key check (token ~ '^[0-9a-f]{32}$'),
  remodel_project_id uuid not null references remodel_projects(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by text default auth.email(),
  created_at timestamptz not null default now(),
  constraint remodel_share_links_expiry_after_creation check (expires_at > created_at)
);

create index if not exists remodel_share_links_project_idx on remodel_share_links (remodel_project_id, created_at desc);

alter table remodel_share_links enable row level security;

drop policy if exists "Rol con apartado remodelaciones maneja enlaces de avance" on remodel_share_links;
create policy "Rol con apartado remodelaciones maneja enlaces de avance" on remodel_share_links for all
  using (has_admin_section('remodelaciones'))
  with check (has_admin_section('remodelaciones'));

grant select, insert, update, delete on remodel_share_links to authenticated;
