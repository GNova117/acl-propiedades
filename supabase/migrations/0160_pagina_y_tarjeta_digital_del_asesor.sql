-- ─────────────────────────────────────────────
-- Página y tarjeta digital del asesor (2026-12-01)
-- /asesor/<slug> es la página pública de cada asesor (foto, WhatsApp, guardar contacto, sus propiedades y un formulario).
-- · advisors.slug se genera UNA vez con el nombre (sin acentos, con guiones; -2, -3… si se repite) y ya no cambia, para que el QR
--   impreso y los enlaces mandados sigan sirviendo. Solo la oficina (apartado 'asesores') puede cambiarlo a mano: el asesor edita su
--   propio perfil (0083) pero no su enlace. La página solo muestra a quien está activo y visible en el equipo; la tabla advisors ya
--   era de lectura pública (la usa Nosotros).
-- · contact_messages.advisor_id: lo que escribe un visitante en la página llega a ESE asesor. Aviso por WhatsApp (se suma su número,
--   igual que con el asesor de una cita), push directo a Prospectos y, de una vez, un prospecto «nuevo» asignado a él
--   (advisor_message_to_prospect), para que no dependa de que alguien de la oficina convierta el mensaje. Los prospectos «nuevo»
--   sin atender siguen el aviso de siempre (1 h al asesor, 3 h a la oficina).
-- · Lectura pública (migración 0120 del lote de seguridad): el público ya solo lee unas columnas de advisors y el contacto sale por
--   funciones. Por eso aquí: `slug` se suma a las columnas públicas, `team_advisors()` lo devuelve (para «Ver perfil» en Nosotros) y
--   `advisor_by_slug()` entrega la tarjeta (con el contacto que el asesor muestra en Nosotros) solo de quien está activo y visible.
-- · Los avisos usan el secreto por función (cron_secret_for, migración 0124), no el maestro.
-- ⚠️ Requiere las migraciones 0120 (lectura pública mínima) y 0124 (cron_secret_for).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table advisors add column if not exists slug text;

create or replace function advisors_set_slug() returns trigger
language plpgsql
as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  if new.slug is not null and btrim(new.slug) <> '' then
    return new;
  end if;
  base := coalesce(nullif(trim(both '-' from regexp_replace(translate(lower(coalesce(new.name, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g')), ''), 'asesor');
  candidate := base;
  while exists (select 1 from advisors a where a.slug = candidate and a.id is distinct from new.id) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

-- El asesor edita su propio perfil, pero no su enlace ni si aparece en el equipo (eso lo decide la oficina). El orden de los
-- triggers importa: este va antes (guard < set_slug) y deja el slug como estaba para que set_slug solo rellene si falta.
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
  end if;
  return new;
end;
$$;

drop trigger if exists trg_advisors_set_slug on advisors;
create trigger trg_advisors_set_slug
before insert or update on advisors
for each row execute function advisors_set_slug();

-- A los asesores que ya existen se les pone su slug (un update sin cambios dispara el trigger).
update advisors set name = name where slug is null;

create unique index if not exists advisors_slug_key on advisors (slug);

alter table contact_messages add column if not exists advisor_id uuid references advisors(id) on delete set null;
create index if not exists idx_contact_messages_advisor on contact_messages(advisor_id);

create or replace function notify_new_contact_message() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  advisor_phones jsonb := '[]'::jsonb;
  cita_advisor uuid;
  cita_phone text;
begin
  if new.property_id is not null then
    select coalesce(jsonb_agg(numero), '[]'::jsonb) into advisor_phones
    from (
      select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) as numero
      from property_advisors pa
      join advisors a on a.id = pa.advisor_id
      where pa.property_id = new.property_id
        and a.active
    ) s
    where numero is not null;
  end if;

  -- Mensajes ligados a una cita (reserva, cambio, solicitud): también va el asesor de la cita.
  if coalesce(new.details ->> 'advisor_id', '') ~ '^[0-9a-f-]{36}$' then
    cita_advisor := (new.details ->> 'advisor_id')::uuid;
    select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) into cita_phone
    from advisors a where a.id = cita_advisor and a.active;
    if cita_phone is not null and not advisor_phones ? cita_phone then
      advisor_phones := advisor_phones || to_jsonb(cita_phone);
    end if;
  end if;

  -- Mensajes que llegaron por la página de un asesor (0160): también va ese asesor.
  if new.advisor_id is not null then
    cita_phone := null;
    select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) into cita_phone
    from advisors a where a.id = new.advisor_id and a.active;
    if cita_phone is not null and not advisor_phones ? cita_phone then
      advisor_phones := advisor_phones || to_jsonb(cita_phone);
    end if;
  end if;

  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/mensaje-contacto-whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('mensaje-contacto-whatsapp')
    ),
    body := jsonb_build_object(
      'name', new.name,
      'phone', new.phone,
      'message', new.message,
      'advisorPhones', advisor_phones
    )
  );
  return new;
end;
$$;

-- Aviso push: además de la oficina (apartado 'mensajes'), el asesor al que va dirigido el mensaje, directo a Prospectos.
create or replace function notify_new_contact_message_push() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('enviar-push')
    ),
    body := jsonb_build_object(
      'section', 'mensajes',
      'title', 'Nuevo mensaje: ' || new.name,
      'body', left(coalesce(new.message, ''), 150),
      'url', '/admin/mensajes'
    )
  );

  if new.advisor_id is not null then
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', cron_secret_for('enviar-push')
      ),
      body := jsonb_build_object(
        'advisorId', new.advisor_id,
        'title', 'Escribieron en tu tarjeta: ' || new.name,
        'body', left(coalesce(new.message, ''), 150),
        'url', '/admin/prospectos'
      )
    );
  end if;
  return new;
end;
$$;

-- Lo que escriben en la página de un asesor se vuelve, de una vez, un prospecto nuevo asignado a él.
create or replace function advisor_message_to_prospect() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.advisor_id is null or new.channel <> 'asesor' then
    return new;
  end if;
  insert into prospectos (name, phone, email, source, stage, advisor_id, message_id, notes, created_by)
  values (
    coalesce(nullif(btrim(new.name), ''), 'Sin nombre'), new.phone, nullif(btrim(coalesce(new.email, '')), ''),
    'sitio', 'nuevo', new.advisor_id, new.id, new.message, 'tarjeta del asesor'
  )
  on conflict (message_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_advisor_message_to_prospect on contact_messages;
create trigger trg_advisor_message_to_prospect
after insert on contact_messages
for each row execute function advisor_message_to_prospect();

-- ── Lectura pública de la tarjeta (ver 0120: el público solo lee unas columnas de advisors) ──
grant select (slug) on advisors to anon;

-- Nosotros: el equipo publicado, ahora también con su slug (el enlace «Ver perfil»). Cambia el tipo de lo que devuelve, así que se
-- vuelve a crear.
drop function if exists team_advisors();
create function team_advisors()
returns table (id uuid, name text, photo_url text, bio text, phone text, email text, whatsapp text, slug text)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp, a.slug
  from advisors a
  where a.active = true and a.show_in_team = true
  order by a.name;
$$;

revoke all on function team_advisors() from public;
grant execute on function team_advisors() to anon, authenticated;

-- La tarjeta del asesor (/asesor/<slug>): el mismo contacto que ya muestra Nosotros, de quien está activo y visible en el equipo.
-- Nulo si el enlace no existe o el asesor está oculto.
create or replace function advisor_by_slug(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp, a.slug, true as active, true as show_in_team
    from advisors a
    where p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and a.slug = p_slug
      and a.active = true
      and a.show_in_team = true
  ) x;
$$;

revoke all on function advisor_by_slug(text) from public;
grant execute on function advisor_by_slug(text) to anon, authenticated;
