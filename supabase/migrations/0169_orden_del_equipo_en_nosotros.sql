
-- ─────────────────────────────────────────────
-- Orden del equipo en Nosotros (2026-12-29)
-- La oficina pone un número a cada asesor (1 sale primero); antes el orden era alfabético. Solo lo cambia quien administra asesores.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table advisors add column if not exists sort_order integer;

drop function if exists team_advisors();
create function team_advisors()
returns table (id uuid, name text, photo_url text, bio text, phone text, email text, whatsapp text, slug text, sort_order integer)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp, a.slug, a.sort_order
  from advisors a
  where a.active = true and a.show_in_team = true
  order by a.sort_order nulls last, a.name;
$$;

revoke all on function team_advisors() from public;
grant execute on function team_advisors() to anon, authenticated;

create or replace function advisors_guard_self_edit() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not has_admin_section('asesores') then
    new.active := old.active;
    new.show_in_team := old.show_in_team;
    new.slug := old.slug;
    new.sort_order := old.sort_order;
  end if;
  return new;
end;
$$;
