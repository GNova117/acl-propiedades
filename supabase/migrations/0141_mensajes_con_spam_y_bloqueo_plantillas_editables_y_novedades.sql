-- ─────────────────────────────────────────────
-- Mensajes: spam y bloqueo, plantillas de respuesta editables y novedades sin leer (2026-12-02)
-- Auditoría 428, 473 y 471.
-- · 428: `blocked_contacts` guarda los correos y teléfonos bloqueados. Un mensaje nuevo de un contacto bloqueado entra con estado
--   «spam» (no se borra, para poder revisarlo) y NO dispara el aviso por WhatsApp ni la notificación push. Los teléfonos se comparan
--   por sus últimos 10 dígitos y los correos en minúsculas. La bandeja del panel esconde el spam y el contador del menú no lo cuenta.
-- · 473: `message_templates` guarda el texto editado de cada plantilla de respuesta rápida (si no hay fila, vale el texto de siempre).
-- · 471: `site_updates_seen` guarda hasta qué momento leyó cada persona las Novedades del sitio, para avisar de las que no ha visto.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── 428: contactos bloqueados ──
create table if not exists blocked_contacts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('email', 'phone')),
  value text not null check (char_length(value) between 1 and 254),
  reason text check (reason is null or char_length(reason) <= 300),
  hits integer not null default 0,
  last_hit_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  unique (kind, value)
);

alter table blocked_contacts enable row level security;

drop policy if exists "Rol con apartado mensajes administra blocked_contacts" on blocked_contacts;
create policy "Rol con apartado mensajes administra blocked_contacts" on blocked_contacts for all
  using (has_admin_section('mensajes')) with check (has_admin_section('mensajes'));

-- Cómo se comparan (las mismas reglas que src/lib/contactBlocking.js): correo en minúsculas; teléfono por sus últimos 10 dígitos
-- (menos de 7 dígitos no cuenta como teléfono).
create or replace function normalize_contact_email(p text) returns text
language sql immutable
as $$ select nullif(lower(btrim(coalesce(p, ''))), '') $$;

create or replace function normalize_contact_phone(p text) returns text
language sql immutable
as $$
  select case when length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 7 then right(regexp_replace(p, '\D', '', 'g'), 10) end
$$;

-- Antes de guardar un mensaje: si el correo o el teléfono están bloqueados, entra como «spam» y se cuenta el intento.
create or replace function flag_blocked_contact() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := normalize_contact_email(new.email);
  v_phone text := normalize_contact_phone(new.phone);
  v_hits integer;
begin
  if v_email is null and v_phone is null then return new; end if;
  update blocked_contacts
  set hits = hits + 1, last_hit_at = now()
  where (kind = 'email' and value = v_email) or (kind = 'phone' and value = v_phone);
  get diagnostics v_hits = row_count;
  if v_hits > 0 then new.status := 'spam'; end if;
  return new;
end;
$$;

drop trigger if exists trg_flag_blocked_contact on contact_messages;
create trigger trg_flag_blocked_contact
before insert on contact_messages
for each row execute function flag_blocked_contact();

-- El spam no avisa a nadie: los dos avisos por evento (WhatsApp y push) solo corren si el mensaje no quedó como spam.
drop trigger if exists trg_notify_new_contact_message on contact_messages;
create trigger trg_notify_new_contact_message
after insert on contact_messages
for each row when (new.status is distinct from 'spam') execute function notify_new_contact_message();

drop trigger if exists trg_notify_new_contact_message_push on contact_messages;
create trigger trg_notify_new_contact_message_push
after insert on contact_messages
for each row when (new.status is distinct from 'spam') execute function notify_new_contact_message_push();

-- ── 473: plantillas de respuesta editables ──
create table if not exists message_templates (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table message_templates enable row level security;

drop policy if exists "Rol con apartado mensajes administra message_templates" on message_templates;
create policy "Rol con apartado mensajes administra message_templates" on message_templates for all
  using (has_admin_section('mensajes')) with check (has_admin_section('mensajes'));

-- ── 471: novedades leídas por persona ──
create table if not exists site_updates_seen (
  email text primary key,
  seen_at timestamptz not null default now()
);

alter table site_updates_seen enable row level security;

drop policy if exists "Cada quien ve cuándo leyó las novedades" on site_updates_seen;
create policy "Cada quien ve cuándo leyó las novedades" on site_updates_seen for select using (auth.email() = email);
drop policy if exists "Cada quien registra que leyó las novedades" on site_updates_seen;
create policy "Cada quien registra que leyó las novedades" on site_updates_seen for insert with check (auth.email() = email);
drop policy if exists "Cada quien actualiza cuándo leyó las novedades" on site_updates_seen;
create policy "Cada quien actualiza cuándo leyó las novedades" on site_updates_seen for update using (auth.email() = email) with check (auth.email() = email);
