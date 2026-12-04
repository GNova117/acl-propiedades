-- ─────────────────────────────────────────────
-- Casas abiertas («open house») de una propiedad (2026-12-03)
-- Auditoría 371. El equipo programa una o varias fechas con horario para una propiedad y el sitio las publica en su ficha
-- y en el inicio mientras no hayan pasado. El público solo ve las próximas de propiedades activas y disponibles.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists open_houses (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  created_by text default auth.email(),
  constraint open_houses_ends_after_start check (ends_at > starts_at),
  constraint open_houses_max_duration check (ends_at <= starts_at + interval '12 hours'),
  constraint open_houses_notes_length check (notes is null or length(notes) <= 200)
);

create index if not exists open_houses_property_idx on open_houses (property_id, starts_at);
create index if not exists open_houses_upcoming_idx on open_houses (ends_at);

alter table open_houses enable row level security;

drop policy if exists "Publico lee casas abiertas proximas" on open_houses;
create policy "Publico lee casas abiertas proximas" on open_houses for select
  using (
    auth.role() = 'authenticated'
    or (
      ends_at >= now()
      and exists (select 1 from properties p where p.id = open_houses.property_id and p.active = true and p.status = 'disponible')
    )
  );

drop policy if exists "Personal con propiedades maneja casas abiertas" on open_houses;
create policy "Personal con propiedades maneja casas abiertas" on open_houses for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

grant select on open_houses to anon, authenticated;
grant insert, update, delete on open_houses to authenticated;
