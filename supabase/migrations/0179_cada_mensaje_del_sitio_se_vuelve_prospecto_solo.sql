-- ─────────────────────────────────────────────
-- Cada mensaje del sitio se vuelve prospecto solo (2026-12-30)
-- Antes alguien tenía que abrir Mensajes y tocar «Pasar a prospecto»; lo que nadie pasaba se podía perder, porque la depuración (0129),
-- si está encendida, borra los mensajes a la semana. Ahora, al llegar un mensaje de un interesado:
-- · Si ya hay un prospecto ABIERTO con ese teléfono (últimos 10 dígitos) o correo, el mensaje se le suma (nota y seguimiento para hoy):
--   no se duplica a la persona ni se le cambia de asesor ni de etapa. Uno cerrado o perdido no cuenta como abierto.
-- · Si no, se crea en «nuevo» con asesor: uno de la propiedad que le interesa o, si no hay, el que menos prospectos abiertos tiene. Son
--   las reglas de «Asignar automáticamente» (src/lib/assignAdvisor.js): solo activos, y se salta a quien está ausente hoy.
-- · Al asesor le llega un push. Si nadie lo atiende, sigue el aviso de siempre (1 h al asesor, 3 h después a la oficina).
-- Solo para los canales de message_becomes_prospect(): las visitas y la tarjeta del asesor ya crean el suyo, y un canal nuevo no entra
-- hasta que se agregue. Sin teléfono ni correo, o si es spam, tampoco.
-- · Marcar un mensaje como spam quita el prospecto que creó, solo si nadie lo ha tocado; «No es spam» lo vuelve a crear.
-- · contact_messages.prospecto_id dice en qué prospecto quedó cada mensaje (el público no lo puede escribir).
-- Si algo de esto falla, el mensaje se guarda igual (queda un WARNING y el botón de siempre). Los mensajes anteriores no se tocan.
-- Las mismas reglas, para el modo demo, en src/lib/messagePromotion.js.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table contact_messages add column if not exists prospecto_id uuid references prospectos(id) on delete set null;
create index if not exists idx_contact_messages_prospecto on contact_messages(prospecto_id) where prospecto_id is not null;

drop policy if exists "Public can insert contact messages" on contact_messages;
create policy "Public can insert contact messages" on contact_messages for insert with check (prospecto_id is null);

create or replace function message_becomes_prospect(p_channel text) returns boolean
language sql immutable
as $$ select coalesce(p_channel, 'formulario') in ('formulario', 'solicitud', 'whatsapp', 'simulador', 'estimacion', 'comparador', 'guia', 'alerta') $$;

-- A quién le toca un prospecto nuevo (null si no hay ningún asesor activo).
create or replace function pick_prospect_advisor(p_property_id uuid) returns uuid
language sql
stable
security definer
set search_path = public
as $$
  with today as (
    select (now() at time zone 'America/Mexico_City')::date as d
  ), active as (
    select a.id, a.name,
      not exists (select 1 from advisor_time_off o, today where o.advisor_id = a.id and today.d between o.fecha_inicio and o.fecha_fin) as present
    from advisors a
    where a.active is not false
  ), pool as (
    -- Si todos están ausentes se reparte entre todos: es mejor que quede con alguien.
    select id, name from active where present or not exists (select 1 from active where present)
  ), of_property as (
    select p.id from pool p join property_advisors pa on pa.advisor_id = p.id where pa.property_id = p_property_id
  )
  select p.id
  from pool p
  left join prospectos k on k.advisor_id = p.id
  where p.id in (select id from of_property) or not exists (select 1 from of_property)
  group by p.id, p.name
  order by
    count(k.id) filter (where k.stage in ('nuevo', 'contactado', 'interesado', 'negociacion')),
    count(k.id) filter (where k.created_at >= now() - interval '7 days'),
    p.name, p.id
  limit 1;
$$;

revoke all on function pick_prospect_advisor(uuid) from public, anon, authenticated;

-- Pasa UN mensaje a prospecto y devuelve el id del prospecto (null si no aplica). Llamarla dos veces no duplica nada.
create or replace function promote_contact_message(p_message_id uuid) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  m contact_messages;
  existing prospectos;
  today date := (now() at time zone 'America/Mexico_City')::date;
  v_phone text;
  v_email text;
  v_advisor uuid;
  v_id uuid;
  v_new boolean := false;
begin
  select * into m from contact_messages where id = p_message_id;
  if m.id is null or m.status = 'spam' or not message_becomes_prospect(m.channel) then return null; end if;
  v_phone := normalize_contact_phone(m.phone);
  v_email := normalize_contact_email(m.email);
  if v_phone is null and v_email is null then return null; end if;

  -- Dos mensajes de la misma persona al mismo tiempo: el segundo espera y encuentra al prospecto del primero.
  if v_phone is not null then perform pg_advisory_xact_lock(hashtextextended('prospecto-tel:' || v_phone, 0)); end if;
  if v_email is not null then perform pg_advisory_xact_lock(hashtextextended('prospecto-correo:' || v_email, 0)); end if;

  select id into v_id from prospectos where message_id = m.id;
  if v_id is not null then
    update contact_messages set prospecto_id = v_id where id = m.id and prospecto_id is distinct from v_id;
    return v_id;
  end if;
  if m.prospecto_id is not null then return m.prospecto_id; end if;

  select * into existing from prospectos
  where stage in ('nuevo', 'contactado', 'interesado', 'negociacion')
    and (normalize_contact_phone(phone) = v_phone or normalize_contact_email(email) = v_email)
  order by created_at desc
  limit 1;

  if found then
    v_id := existing.id;
    v_advisor := existing.advisor_id;
    if v_advisor is null or exists (select 1 from advisors where id = v_advisor and active is false) then
      v_advisor := coalesce(pick_prospect_advisor(coalesce(existing.property_id, m.property_id)), v_advisor);
    end if;
    update prospectos
    set advisor_id = v_advisor,
        phone = coalesce(nullif(btrim(phone), ''), nullif(btrim(coalesce(m.phone, '')), '')),
        email = coalesce(nullif(btrim(email), ''), nullif(btrim(m.email), '')),
        property_id = coalesce(property_id, m.property_id),
        next_followup_at = least(next_followup_at, today),
        notes = concat_ws(E'\n', nullif(btrim(notes), ''), 'Volvió a escribir el ' || to_char(today, 'DD/MM/YYYY') || ': ' || left(m.message, 1000)),
        updated_at = now()
    where id = v_id;
  else
    v_new := true;
    v_advisor := pick_prospect_advisor(m.property_id);
    insert into prospectos (name, phone, email, source, stage, advisor_id, property_id, message_id, notes, search_criteria, created_by)
    values (
      coalesce(nullif(btrim(m.name), ''), 'Sin nombre'), nullif(btrim(coalesce(m.phone, '')), ''), nullif(btrim(m.email), ''),
      case when m.channel in ('whatsapp', 'simulador', 'estimacion', 'comparador', 'alerta') then m.channel else 'sitio' end,
      'nuevo', v_advisor, m.property_id, m.id, m.message,
      -- Quien pidió avisos ya dijo qué busca: se copia para cruzarlo con las propiedades.
      case when m.channel = 'alerta' then (
        select a.criteria from property_alerts a
        where a.kind = 'search' and a.active and a.criteria <> '{}'::jsonb
          and (normalize_contact_phone(a.phone) = v_phone or normalize_contact_email(a.email) = v_email)
        order by a.created_at desc limit 1
      ) end,
      'sitio'
    )
    returning id into v_id;
  end if;

  update contact_messages set prospecto_id = v_id where id = m.id;

  -- Si a uno que ya existía se le puso asesor, ya le avisa trg_notify_prospect_reassigned (0174).
  if v_advisor is not null and (v_new or v_advisor is not distinct from existing.advisor_id) then
    -- Un push que no sale no debe deshacer el prospecto.
    begin
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object(
          'advisorId', v_advisor,
          'title', case when v_new then 'Te tocó un prospecto: ' else 'Volvió a escribir: ' end || case when v_new then m.name else existing.name end,
          'body', left(m.message, 150),
          'url', '/admin/prospectos'
        )
      );
    exception when others then
      raise warning 'No se pudo avisar al asesor del prospecto %: %', v_id, sqlerrm;
    end;
  end if;
  return v_id;
end;
$$;

revoke all on function promote_contact_message(uuid) from public, anon, authenticated;

create or replace function contact_message_to_prospect() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if tg_op = 'UPDATE' and new.status = 'spam' then
      -- Solo el prospecto que creó este mensaje y que nadie ha tocado: sin ediciones (updated_at), contactos, citas, selecciones,
      -- solicitudes de crédito, cliente ni otro mensaje.
      delete from prospectos p
      where p.message_id = new.id and p.created_by = 'sitio' and p.stage = 'nuevo'
        and p.updated_at = p.created_at and p.last_contact_at is null and p.next_followup_at is null and p.client_id is null
        and not exists (select 1 from contact_messages c where c.prospecto_id = p.id and c.id <> new.id)
        and not exists (select 1 from prospecto_contactos c where c.prospecto_id = p.id)
        and not exists (select 1 from agenda_citas c where c.prospecto_id = p.id)
        and not exists (select 1 from property_selections s where s.prospecto_id = p.id)
        and not exists (select 1 from solicitudes_credito s where s.prospecto_id = p.id);
    else
      perform promote_contact_message(new.id);
    end if;
  exception when others then
    raise warning 'El mensaje % no se pudo pasar a prospecto: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function contact_message_to_prospect() from public, anon, authenticated;

drop trigger if exists trg_contact_message_to_prospect on contact_messages;
create trigger trg_contact_message_to_prospect
after insert on contact_messages
for each row when (new.status is distinct from 'spam') execute function contact_message_to_prospect();

drop trigger if exists trg_contact_message_spam_prospect on contact_messages;
create trigger trg_contact_message_spam_prospect
after update of status on contact_messages
for each row when ((new.status = 'spam') is distinct from (old.status = 'spam')) execute function contact_message_to_prospect();

-- Fusionar dos prospectos también pasa los mensajes del que se borra; si no, volverían a ofrecer «Pasar a prospecto». Se agrega solo
-- esa línea a la función tal como está en la base (como en 0119), para no quitarle el candado de solo lectura que ya trae.
do $$
declare
  def text := pg_get_functiondef('merge_prospects(uuid, uuid)'::regprocedure);
  anchor text := '  delete from prospectos where id = r.id;';
begin
  if def like '%update contact_messages set prospecto_id%' then return; end if;
  if position(anchor in def) = 0 then raise exception 'merge_prospects cambió: revisar cómo pasar los mensajes'; end if;
  execute replace(def, anchor, '  update contact_messages set prospecto_id = k.id where prospecto_id = r.id;' || E'\n' || anchor);
end $$;
