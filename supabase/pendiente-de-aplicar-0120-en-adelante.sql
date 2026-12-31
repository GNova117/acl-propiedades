-- ─────────────────────────────────────────────
-- SQL PENDIENTE DE APLICAR en Supabase — migraciones 0120 a 0180 (61 archivos), todo junto.
-- Pégalo COMPLETO en el SQL Editor y ejecútalo UNA vez. Cada bloque es re-ejecutable y van en orden: lo que ya exista se respeta.
-- Al final anota las migraciones como aplicadas y devuelve la cuenta. Se genera con `npm run sql:pendiente`; no lo edites a mano.
-- ─────────────────────────────────────────────


-- ─────────────────────────────────────────────
-- Seguridad: lectura pública mínima, correo del staff y límites por IP
-- (auditoría, puntos 101–104 y 112; bloque re-ejecutable)
-- ─────────────────────────────────────────────
-- ORDEN DE DESPLIEGUE: primero publicar el sitio (ya pide solo columnas públicas de asesores y lee el
-- contacto del equipo / de una selección por función) y después correr este bloque. Al revés, el sitio
-- viejo pide `advisors(*)` y la base le negaría las columnas privadas.

-- 102: la API pública ya no devuelve propiedades desactivadas (borradores). El personal con sesión sigue
-- viéndolas todas, igual que antes: su vista previa de un borrador y las pantallas del panel no cambian.
drop policy if exists "Public can read active properties" on properties;
create policy "Public can read active properties" on properties for select
  using (active = true or auth.role() = 'authenticated');

drop policy if exists "Public can read property_advisors" on property_advisors;
create policy "Public can read property_advisors" on property_advisors for select
  using (
    auth.role() = 'authenticated'
    or exists (select 1 from properties p where p.id = property_advisors.property_id and p.active = true)
  );

-- 103: de los asesores, el público solo lee los activos y solo nombre, foto y puesto. Teléfono, correo y
-- WhatsApp salen únicamente por las funciones de abajo: los del equipo publicado en /nosotros
-- (show_in_team) y el del asesor que mandó una selección, a quien tenga el enlace.
drop policy if exists "Public can read active advisors" on advisors;
create policy "Public can read active advisors" on advisors for select
  using (active = true or auth.role() = 'authenticated');

revoke select on advisors from anon;
grant select (id, name, photo_url, bio, active, show_in_team, created_at) on advisors to anon;

create or replace function team_advisors()
returns table (id uuid, name text, photo_url text, bio text, phone text, email text, whatsapp text)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp
  from advisors a
  where a.active = true and a.show_in_team = true
  order by a.name;
$$;

revoke all on function team_advisors() from public;
grant execute on function team_advisors() to anon, authenticated;

-- Responde también con la selección vencida o retirada: la página pública le muestra al cliente a quién escribirle
-- para pedir otra (igual que antes, cuando leía la fila del asesor directo). Lo único que da acceso es el token.
create or replace function selection_advisor(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select a.id, a.name, a.photo_url, a.phone, a.whatsapp
    from property_selections s
    join advisors a on a.id = s.advisor_id
    where p_token ~ '^[0-9a-f]{32}$'
      and s.token = p_token
      and a.active = true
  ) x;
$$;

revoke all on function selection_advisor(text) from public;
grant execute on function selection_advisor(text) to anon, authenticated;

-- 104: el tope del chat también por IP (guardada como huella, no en claro), para que rotar el id de sesión
-- del navegador no baste para agotar el cupo diario de todos.
alter table chat_rate_limits add column if not exists ip_hash text;
create index if not exists idx_chat_rate_limits_ip on chat_rate_limits(ip_hash, created_at desc);

-- 101: registro de correos mandados desde el panel (Edge Function enviar-correo), para limitar por hora y
-- poder auditar. Sin políticas: solo la service role (la función) la lee y escribe.
create table if not exists email_send_log (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  to_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_send_log_user on email_send_log(user_email, created_at desc);
alter table email_send_log enable row level security;

-- 112: las cubetas públicas aceptan solo imágenes y con tope de tamaño (las privadas ya lo tenían). Solo
-- aplica a subidas nuevas; lo ya guardado no se toca.
update storage.buckets
set file_size_limit = 15728640,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
where id in ('property-images', 'advisor-photos', 'blog-images');

update storage.buckets
set file_size_limit = 31457280,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'property-360';


-- ─────────────────────────────────────────────
-- Plantilla membretada solo para roles con acceso (2026-11-25)
-- La hoja membretada (logotipo, marca de agua y pie) con la que se arman los PDF deja de ser un archivo público: ahora la entrega
-- /api/plantilla únicamente a quien tenga sesión y el apartado `membrete` en su rol. No hay tabla nueva: solo se agrega el apartado.
-- Se le da al rol Administrador; para los asesores se activa desde Roles y accesos (casilla «Plantilla membretada»). Quien no la
-- tenga sigue generando sus PDF, pero sobre una hoja en blanco.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

update admin_roles
set sections = array_append(sections, 'membrete')
where slug = 'admin' and not ('membrete' = any(sections));


-- ─────────────────────────────────────────────
-- Ubicación aproximada por propiedad (2026-11-25)
-- Para una casa vacía o de un vendedor que no quiere que su dirección exacta circule, el mapa público muestra solo una zona
-- (círculo de 500 m) en vez del punto. Ocultarlo en la pantalla no bastaría: la API pública devolvería las coordenadas exactas.
-- Por eso, con `location_approximate`:
-- · `properties.lat/lng` (lo único que lee el público) guardan una coordenada DIFUMINADA, desplazada hasta ~350 m de forma estable
--   (depende del id de la propiedad, así que guardar de nuevo no cambia el punto y no se puede promediar volviendo a pedirla);
-- · las coordenadas EXACTAS viven en `property_exact_location`, que solo leen y escriben los roles con Propiedades o Naves.
-- El formulario del panel sigue mostrando y guardando las exactas: un disparador las separa. Una propiedad sin la casilla se
-- queda igual que siempre. El texto de «Dirección» sí se publica tal cual: en estas propiedades conviene capturar solo la colonia.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists location_approximate boolean not null default false;

create table if not exists property_exact_location (
  property_id uuid primary key references properties(id) on delete cascade deferrable initially deferred,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

alter table property_exact_location enable row level security;

drop policy if exists "Rol con apartado propiedades o naves_industriales maneja property_exact_location" on property_exact_location;
create policy "Rol con apartado propiedades o naves_industriales maneja property_exact_location" on property_exact_location for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Coordenada difuminada, estable por propiedad: hasta ±250 m en latitud y en longitud (≈ 350 m en diagonal).
create or replace function blur_coordinates(p_id uuid, p_lat double precision, p_lng double precision)
returns double precision[]
language sql
immutable
set search_path = public
as $$
  select array[
    p_lat + ((('x' || substr(md5(p_id::text || 'lat'), 1, 8))::bit(32)::bigint)::double precision / 4294967295.0 - 0.5) * 2 * 0.00225,
    p_lng + ((('x' || substr(md5(p_id::text || 'lng'), 1, 8))::bit(32)::bigint)::double precision / 4294967295.0 - 0.5) * 2 * 0.00225
      / greatest(cos(radians(p_lat)), 0.2)
  ];
$$;

create or replace function properties_split_location()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  coords_changed boolean;
  was_approximate boolean := tg_op = 'UPDATE' and old.location_approximate;
  blurred double precision[];
  exact_row property_exact_location%rowtype;
begin
  coords_changed := tg_op = 'INSERT' or new.lat is distinct from old.lat or new.lng is distinct from old.lng;

  if new.location_approximate then
    -- Se parte de las coordenadas exactas cuando son nuevas (alta, cambio en el formulario) o cuando recién se activa la casilla.
    -- Si ya era aproximada y las coordenadas no cambiaron, lo guardado es el punto difuminado: no se toca nada.
    if coords_changed or not was_approximate then
      insert into property_exact_location (property_id, lat, lng) values (new.id, new.lat, new.lng)
      on conflict (property_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = now();
      blurred := blur_coordinates(new.id, new.lat, new.lng);
      new.lat := blurred[1];
      new.lng := blurred[2];
    end if;
  elsif was_approximate then
    -- Se apaga la casilla: si no mandaron coordenadas nuevas, se recuperan las exactas guardadas.
    if not coords_changed then
      select * into exact_row from property_exact_location where property_id = new.id;
      if found then
        new.lat := exact_row.lat;
        new.lng := exact_row.lng;
      end if;
    end if;
    delete from property_exact_location where property_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_split_location on properties;
create trigger trg_properties_split_location
before insert or update of lat, lng, location_approximate on properties
for each row execute function properties_split_location();


-- ─────────────────────────────────────────────
-- Enlaces con token: vigencia visible para el cliente y enlace del informe con vencimiento (2026-11-25)
-- Los enlaces que se mandan por WhatsApp (selección, firma, documentos, registro, informe del vendedor) dan acceso a algo de una
-- persona. Que cada quien sepa hasta cuándo sirve su enlace, y que ninguno viva para siempre:
-- · signing_info, portal_token_status y client_intake_status ahora también regresan `expires_at` (el resto de lo que devolvían
--   queda igual), para que la página pública diga «Este enlace vence el …». La selección ya lo mostraba. client_intake_status
--   además trae `advisor` (nombre, foto y teléfono/WhatsApp del asesor que mandó el enlace): la página de registro lo leía directo
--   de la tabla de asesores, que desde la migración 0120 ya no entrega esas columnas al público.
-- · El enlace del informe de visitas (/informe/<token>) no vencía nunca y solo se podía regenerar o desactivar a mano. Ahora
--   `property_report_links.expires_at` (180 días desde que se crea o se regenera; los que ya existen cuentan desde hoy) y
--   visit_report_by_token no responde con uno vencido. El informe además trae `link_expires_at` para mostrarlo.
-- Revocar desde el panel ya existía en las selecciones, las firmas (cancelar), el portal de documentos, el enlace de registro y el
-- informe (desactivar/regenerar): no cambia.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table property_report_links add column if not exists expires_at timestamptz not null default (now() + interval '180 days');

create or replace function visit_report_by_token(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select _visit_report_payload(l.property_id) || jsonb_build_object('link_expires_at', l.expires_at)
  from property_report_links l
  where l.token = p_token
    and l.expires_at > now();
$$;

revoke all on function visit_report_by_token(text) from public;
grant execute on function visit_report_by_token(text) to anon, authenticated;

create or replace function signing_info(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'title', title,
    'expires_at', expires_at,
    'status', case
      when status = 'pendiente' and now() > expires_at then 'expirado'
      when status = 'pendiente' and failed_attempts >= 5 then 'bloqueado'
      else status end)
  from signing_requests where token = p_token;
$$;

create or replace function portal_token_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t client_portal_tokens;
  c clients;
  tr client_tramites;
  docs jsonb;
  office_docs jsonb;
begin
  select * into t from client_portal_tokens where token = p_token;
  if not found then
    return jsonb_build_object('status', 'invalido');
  end if;
  if not t.active then
    return jsonb_build_object('status', 'desactivado');
  end if;
  if now() > t.expires_at then
    return jsonb_build_object('status', 'expirado');
  end if;

  select * into c from clients where id = t.client_id;
  select * into tr from client_tramites where client_id = t.client_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'doc_type', d.doc_type,
    'file_kind', d.file_kind,
    'review_status', d.review_status,
    'review_notes', d.review_notes,
    'extracted_data', d.extracted_data,
    'qr_validated', d.qr_validated,
    'client_confirmed', d.client_confirmed,
    'captured_at', d.captured_at
  ) order by d.captured_at desc), '[]'::jsonb)
  into docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'client_portal';

  select coalesce(jsonb_agg(jsonb_build_object('doc_type', d.doc_type, 'captured_at', d.captured_at) order by d.captured_at desc), '[]'::jsonb)
  into office_docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'admin_capture';

  return jsonb_build_object(
    'status', 'activo',
    'expires_at', t.expires_at,
    'client_name', split_part(c.name, ' ', 1),
    'client_type', c.type,
    'financiamiento', c.financiamiento,
    'tramite', case when tr.client_id is null then null else jsonb_build_object(
      'stage', tr.stage,
      'note', tr.note,
      'requested_docs', to_jsonb(tr.requested_docs),
      'updated_at', tr.updated_at
    ) end,
    'documents', docs,
    'office_documents', office_docs
  );
end;
$$;

create or replace function client_intake_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l client_intake_links;
begin
  select * into l from client_intake_links where token = p_token;
  if not found then return jsonb_build_object('status', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('status', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('status', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('status', 'expirado'); end if;
  return jsonb_build_object(
    'status', 'activo', 'type', l.type, 'advisor_id', l.advisor_id, 'expires_at', l.expires_at,
    -- El contacto del asesor que mandó el enlace (para «avísale por WhatsApp» al terminar): quien tiene el enlace lo recibe aquí,
    -- porque el público ya no puede leer el teléfono directo de la tabla de asesores (migración 0120).
    'advisor', (select to_jsonb(x) from (select a.id, a.name, a.photo_url, a.phone, a.whatsapp from advisors a where a.id = l.advisor_id and a.active = true) x));
end;
$$;

revoke all on function portal_token_status(text) from public;
grant execute on function portal_token_status(text) to anon, authenticated;
revoke all on function client_intake_status(text) from public;
grant execute on function client_intake_status(text) to anon, authenticated;


-- ─────────────────────────────────────────────
-- Un secreto distinto por función programada (2026-11-25)
-- Las 12 funciones de Edge que dispara la base (pg_cron y los triggers vía pg_net) compartían UN secreto en el encabezado
-- `x-cron-secret`: si se filtraba el de una llamada, servía para disparar cualquiera. Ahora cada función recibe el suyo, derivado del
-- secreto maestro (Vault `agenda_cron_secret`, que sigue siendo el mismo CRON_SECRET de las funciones):
--     secreto de la función = HMAC-SHA256(llave = secreto maestro, mensaje = nombre de la función), en hexadecimal.
-- El maestro ya no viaja en ninguna llamada y el de una función no sirve para otra. No hay secretos nuevos que sembrar.
-- · cron_secret_for('<función>') calcula ese valor (solo lo ejecutan los roles internos de la base, nunca el público).
-- · Los trabajos de pg_cron y las funciones de trigger que mandaban el secreto maestro se reescriben para mandar el de su función. Se
--   toma el nombre de la función de la propia URL (`/functions/v1/<nombre>`); lo que no tenga exactamente una, no se toca.
-- · Las funciones de Edge aceptan los dos secretos mientras CRON_ACCEPT_SHARED_SECRET no valga «false» (ver
--   supabase/functions/_shared/cronAuth.js): desplegar primero las funciones, aplicar esta migración y, cuando todo funcione, apagar
--   la transición con `supabase secrets set CRON_ACCEPT_SHARED_SECRET=false`.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function cron_secret_for(p_function text)
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select encode(extensions.hmac(convert_to(p_function, 'UTF8'), convert_to(s.decrypted_secret, 'UTF8'), 'sha256'), 'hex')
  from vault.decrypted_secrets s
  where s.name = 'agenda_cron_secret';
$$;

revoke all on function cron_secret_for(text) from public, anon, authenticated;

do $$
declare
  shared constant text := '(select decrypted_secret from vault.decrypted_secrets where name = ''agenda_cron_secret'')';
  f record;
  j record;
  fns text[];
begin
  -- Funciones de trigger (aviso de mensajes, de prospectos sin atender, de visitas, del portal, del registro…).
  for f in
    select p.oid, pg_get_functiondef(p.oid) as def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%agenda_cron_secret%'
  loop
    select array_agg(distinct m[1]) into fns from regexp_matches(f.def, '/functions/v1/([a-z0-9-]+)', 'g') as m;
    if fns is not null and cardinality(fns) = 1 and position(shared in f.def) > 0 then
      execute replace(f.def, shared, format('cron_secret_for(%L)', fns[1]));
    end if;
  end loop;

  -- Trabajos programados de pg_cron.
  for j in select jobname, schedule, command from cron.job where jobname is not null and command like '%agenda_cron_secret%' loop
    select array_agg(distinct m[1]) into fns from regexp_matches(j.command, '/functions/v1/([a-z0-9-]+)', 'g') as m;
    if fns is not null and cardinality(fns) = 1 and position(shared in j.command) > 0 then
      perform cron.schedule(j.jobname, j.schedule, replace(j.command, shared, format('cron_secret_for(%L)', fns[1])));
    end if;
  end loop;
end $$;


-- ─────────────────────────────────────────────
-- La papelería de los clientes dura 3 años (2026-11-25)
-- Regla del negocio: los documentos de un cliente (INE, CURP, comprobantes, constancia fiscal, acta, expedientes de avalúo) se
-- conservan 3 años y después se depuran. Los 3 años se cuentan desde la ÚLTIMA ACTIVIDAD con ese cliente: lo más reciente entre
-- que se dio de alta o se editó, el último documento capturado, el último movimiento de su trámite y su última cita en la Agenda.
-- Mientras haya actividad la papelería no vence; un cliente que lleva 3 años sin movimiento sí.
-- · papeleria_retention(): el plazo (3 años) en un solo lugar.
-- · papeleria_vencida(): los documentos que ya cumplieron el plazo (solo la service role y quien tiene el apartado Roles).
-- · papeleria_resumen(): cuántos hay y qué pasó en la última corrida (para la tarjeta de Roles y accesos).
-- · retention_purge_log: bitácora de cada corrida de la depuración.
-- · La función de Edge `depurar-papeleria` corre el día 1 de cada mes (pg_cron). POR OMISIÓN ES UN SIMULACRO: solo cuenta y registra lo
--   que borraría. Borra de verdad únicamente con `supabase secrets set RETENTION_PURGE_ENABLED=true`.
-- No se borra nada más que archivos y filas de documentos; el cliente, sus ventas y su historial no se tocan.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function papeleria_retention()
returns interval
language sql
immutable
as $$ select interval '3 years' $$;

create table if not exists retention_purge_log (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  dry_run boolean not null,
  documents_due integer not null default 0,
  documents_deleted integer not null default 0,
  files_failed integer not null default 0,
  detail jsonb
);

alter table retention_purge_log enable row level security;

drop policy if exists "Rol con apartado roles lee retention_purge_log" on retention_purge_log;
create policy "Rol con apartado roles lee retention_purge_log" on retention_purge_log for select
  using (has_admin_section('roles'));

-- Última actividad con un cliente.
create or replace function _client_last_activity(p_client_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    c.created_at,
    c.updated_at,
    (select max(d.captured_at) from client_documents d where d.client_id = c.id),
    (select t.updated_at from client_tramites t where t.client_id = c.id),
    (select max(a.fecha)::timestamptz from agenda_citas a where a.client_id = c.id)
  )
  from clients c
  where c.id = p_client_id;
$$;

revoke all on function _client_last_activity(uuid) from public, anon, authenticated;

create or replace function papeleria_vencida()
returns table (kind text, id uuid, client_id uuid, bucket text, file_path text, last_activity timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') and not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;

  return query
  select 'documento'::text, d.id, d.client_id, 'client-documents'::text, d.file_path, _client_last_activity(d.client_id)
  from client_documents d
  where _client_last_activity(d.client_id) < now() - papeleria_retention()
  union all
  -- Expedientes de avalúo de la Agenda: con cliente, cuenta su actividad; sin cliente, la fecha de la cita (o de la subida).
  select 'expediente'::text, e.id, a.client_id, 'agenda-expedientes'::text, e.file_path,
         case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
  from agenda_expedientes e
  join agenda_citas a on a.id = e.cita_id
  where case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
        < now() - papeleria_retention();
end;
$$;

revoke all on function papeleria_vencida() from public, anon;
grant execute on function papeleria_vencida() to authenticated, service_role;

create or replace function papeleria_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  due record;
  last_run retention_purge_log;
begin
  if not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  select count(*) as documents, count(distinct v.client_id) as clients, min(v.last_activity) as oldest into due from papeleria_vencida() v;
  select * into last_run from retention_purge_log order by ran_at desc limit 1;
  return jsonb_build_object(
    'retention_years', 3,
    'documents', due.documents,
    'clients', due.clients,
    'oldest_activity', due.oldest,
    'last_run', case when last_run.id is null then null else jsonb_build_object(
      'ran_at', last_run.ran_at, 'dry_run', last_run.dry_run, 'documents_due', last_run.documents_due,
      'documents_deleted', last_run.documents_deleted, 'files_failed', last_run.files_failed) end
  );
end;
$$;

revoke all on function papeleria_resumen() from public, anon;
grant execute on function papeleria_resumen() to authenticated;

-- Corrida mensual (día 1, 09:00 UTC). El secreto es el de SU función (migración 0124).
select cron.schedule(
  'depurar-papeleria',
  '0 9 1 * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/depurar-papeleria',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('depurar-papeleria')
    ),
    body := '{}'::jsonb
  );
  $$
);


-- ─────────────────────────────────────────────
-- Vistas por IP, límites de tamaño en mensajes, novedades sin la llave maestra y conteos sin vendidas (2026-11-26)
-- · record_property_view contaba cualquier visitor_id inventado: con un script se inflaba el «N personas la vieron» y las vistas del
--   informe al vendedor. Ahora cada vista nueva guarda la huella de la IP (sin la IP) y una misma IP no puede sumar más de 40 vistas
--   nuevas por hora. Lo que pase del tope simplemente no se anota (la ficha sigue funcionando y devuelve el conteo).
-- · contact_messages aceptaba nombre, mensaje y `details` de cualquier tamaño y un `channel` cualquiera de quien llamara a la API: un bot
--   podía guardar megabytes por envío. Límites: nombre 200, correo 254, teléfono 40, mensaje 5,000 caracteres, `details` 16 KB y channel
--   en minúsculas/guion bajo de hasta 30. Es NOT VALID a propósito: vale para lo que se escriba de ahora en adelante, no revisa lo viejo.
-- · El flujo de GitHub «Novedades» guardaba la llave service_role (acceso total a la base) solo para insertar una fila. Ahora llama a
--   registrar_novedad(token, …), que solo inserta en site_updates y solo con el secreto `novedades_token` de Vault (ver
--   .github/workflows/log-site-update.yml). Una filtración de ese token ya no abre la base: lo máximo es escribir una novedad.
-- · public_type_counts (conteos del inicio y del menú) contaba también las propiedades vendidas como si estuvieran a la venta.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Vistas por IP ──
alter table property_views add column if not exists ip_hash text;
create index if not exists idx_property_views_ip on property_views(ip_hash, created_at desc);

create or replace function record_property_view(p_property_id uuid, p_visitor_id uuid, p_days int default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text := request_client_ip();
  v_hash text := case when v_ip is null then null else md5('acl-views:' || v_ip) end;
begin
  if v_hash is null
     or (select count(*) from property_views where ip_hash = v_hash and created_at > now() - interval '1 hour') < 40 then
    insert into property_views (property_id, visitor_id, ip_hash)
    values (p_property_id, p_visitor_id, v_hash)
    on conflict (property_id, visitor_id, viewed_on) do nothing;
  end if;

  return (
    select count(distinct visitor_id)
    from property_views
    where property_id = p_property_id
      and viewed_on > current_date - p_days
  );
end;
$$;

revoke all on function record_property_view(uuid, uuid, int) from public;
grant execute on function record_property_view(uuid, uuid, int) to anon, authenticated;

-- ── Límites de tamaño en contact_messages ──
alter table contact_messages drop constraint if exists contact_messages_limits;
alter table contact_messages add constraint contact_messages_limits check (
  char_length(name) <= 200
  and char_length(email) <= 254
  and char_length(coalesce(phone, '')) <= 40
  and char_length(message) <= 5000
  and (details is null or pg_column_size(details) <= 16384)
  and channel ~ '^[a-z_]{1,30}$'
) not valid;

-- ── Novedades sin la llave maestra ──
-- Para activarlo: guardar en Vault un secreto largo y aleatorio llamado `novedades_token` (select vault.create_secret('<token>', 'novedades_token');)
-- y poner el mismo valor en el secreto NOVEDADES_TOKEN del repositorio de GitHub.
create or replace function registrar_novedad(p_token text, p_title text, p_body text, p_author text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select decrypted_secret into expected from vault.decrypted_secrets where name = 'novedades_token';
  if expected is null or length(expected) < 20 or p_token is null or p_token <> expected then
    return jsonb_build_object('error', 'unauthorized');
  end if;
  if nullif(trim(coalesce(p_title, '')), '') is null or nullif(trim(coalesce(p_body, '')), '') is null then
    return jsonb_build_object('error', 'invalid');
  end if;
  insert into site_updates (title, body, created_by)
  values (left(trim(p_title), 300), left(trim(p_body), 10000), left(nullif(trim(coalesce(p_author, '')), ''), 100));
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function registrar_novedad(text, text, text, text) from public;
grant execute on function registrar_novedad(text, text, text, text) to anon, authenticated;

-- ── Conteos del inicio y del menú sin las vendidas ──
create or replace function public_type_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
  from (select type, count(*)::int as n from properties where active and status <> 'vendida' group by type) t;
$$;

revoke all on function public_type_counts() from public;
grant execute on function public_type_counts() to anon, authenticated;

-- ─────────────────────────────────────────────
-- Derechos ARCO: consultar y borrar los datos de una persona (2026-11-25)
-- La ley mexicana (LFPDPPP) da a cada persona el derecho de Acceso, Rectificación, Cancelación y Oposición sobre sus datos. Hasta
-- hoy atender una solicitud era buscar a mano en 6 pantallas. Esta migración deja una herramienta para quien tenga el apartado `arco`
-- (se le da al rol Administrador; a otros roles desde Roles y accesos). La persona se identifica por teléfono (10 dígitos) o por
-- correo completo — nunca por nombre, para no mezclar a dos personas distintas.
--
-- · arco_buscar(consulta, registrar): ACCESO. Junta todo lo que hay de esa persona en mensajes de contacto, prospectos, alertas,
--   apartados, citas, visitas y clientes. Con `registrar = true` deja constancia (sin guardar el dato en claro).
-- · arco_cancelar(consulta, confirmar): CANCELACIÓN. Borra mensajes, prospectos (con sus etapas y contactos) y alertas; en citas,
--   visitas y apartados deja el registro pero quita nombre, teléfono y correo. NO toca a los CLIENTES: sus documentos se conservan
--   3 años por obligación (ver 0125) y se avisan como «retenidos». También quita el nombre del registro de actividad.
-- · arco_requests: constancia de cada solicitud atendida (qué tipo, cuándo, quién y cuántos registros), con la identificación
--   guardada solo como huella SHA-256. Rectificación y Oposición se atienden con las pantallas normales (editar / quitar la alerta).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

update admin_roles
set sections = array_append(sections, 'arco')
where slug = 'admin' and not ('arco' = any(sections));

create table if not exists arco_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('acceso', 'cancelacion')),
  subject_hash text not null,
  performed_by text,
  result jsonb not null default '{}'::jsonb
);

alter table arco_requests enable row level security;
revoke all on arco_requests from anon, authenticated;
grant select on arco_requests to authenticated;
drop policy if exists "Roles con apartado arco ven las solicitudes" on arco_requests;
create policy "Roles con apartado arco ven las solicitudes" on arco_requests for select to authenticated
  using (has_admin_section('arco'));

-- Una sola identificación: correo completo o teléfono con al menos 10 dígitos (se comparan los últimos 10).
create or replace function arco_parse(p_query text, out o_email text, out o_phone text)
language plpgsql
immutable
as $$
declare
  q text := btrim(coalesce(p_query, ''));
  digits text;
begin
  if q ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    o_email := lower(q);
  else
    digits := regexp_replace(q, '\D', '', 'g');
    if length(digits) >= 10 then
      o_phone := right(digits, 10);
    else
      raise exception 'Escribe el correo completo o el teléfono a 10 dígitos de la persona' using errcode = '22023';
    end if;
  end if;
end;
$$;

-- Condición SQL «esta fila es de esa persona» para una tabla con columnas de correo y/o teléfono.
create or replace function arco_cond(p_ecol text, p_pcol text, p_email text, p_phone text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(concat_ws(' or ',
    case when p_ecol is not null and p_email is not null then format('lower(btrim(%I)) = %L', p_ecol, p_email) end,
    case when p_pcol is not null and p_phone is not null
      then format('right(regexp_replace(coalesce(%I, ''''), ''\D'', '''', ''g''), 10) = %L', p_pcol, p_phone) end
  ), ''), 'false')
$$;

-- Las fuentes de datos personales: tabla, columna de correo, de teléfono, qué hacer al cancelar y, si se anonimiza, qué columnas.
create or replace function arco_sources()
returns table (tbl text, ecol text, pcol text, act text, scrub text)
language sql
immutable
as $$
  select * from (values
    ('agenda_citas',      'contact_email', 'contact_phone', 'scrub',    'contact_name = null, contact_phone = null, contact_email = null'),
    ('property_visits',   null,            'prospect_phone', 'scrub',   'prospect_name = null, prospect_phone = null'),
    ('property_holds',    null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('contact_messages',  'email',         'phone',         'delete',   null),
    ('prospectos',        'email',         'phone',         'delete',   null),
    ('property_alerts',   'email',         'phone',         'delete',   null),
    ('clients',           'email',         'phone',         'retain',   null)
  ) as s(tbl, ecol, pcol, act, scrub)
$$;

create or replace function arco_guard()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') and not has_admin_section('arco') then
    raise exception 'No tienes acceso a esta herramienta' using errcode = '42501';
  end if;
end;
$$;

create or replace function arco_actor()
returns text
language sql
stable
as $$ select coalesce(nullif(auth.jwt() ->> 'email', ''), current_user) $$;

create or replace function arco_buscar(p_query text, p_registrar boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e text;
  p text;
  s record;
  cond text;
  rows_json jsonb;
  result jsonb := '{}'::jsonb;
  counts jsonb := '{}'::jsonb;
begin
  perform arco_guard();
  select o_email, o_phone into e, p from arco_parse(p_query);

  for s in select * from arco_sources() loop
    cond := arco_cond(s.ecol, s.pcol, e, p);
    if s.tbl = 'agenda_citas' then
      cond := cond
        || format(' or prospecto_id in (select id from prospectos where %s)', arco_cond('email', 'phone', e, p))
        || format(' or message_id in (select id from contact_messages where %s)', arco_cond('email', 'phone', e, p));
    end if;
    -- A los clientes nunca se les exporta la contraseña del portal ni el NSS: son del cliente, no se reparten por esta vía.
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) %s), ''[]''::jsonb) from %I t where %s',
      case when s.tbl = 'clients' then '- ''contrasena_portal'' - ''nss''' else '' end, s.tbl, cond
    ) into rows_json;
    result := result || jsonb_build_object(s.tbl, jsonb_build_object('accion', s.act, 'filas', rows_json));
    counts := counts || jsonb_build_object(s.tbl, jsonb_array_length(rows_json));
  end loop;

  if p_registrar then
    insert into arco_requests (kind, subject_hash, performed_by, result)
    values ('acceso', encode(sha256(convert_to(coalesce(e, p), 'utf8')), 'hex'), arco_actor(), counts);
  end if;
  return result;
end;
$$;

create or replace function arco_cancelar(p_query text, p_confirmar boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e text;
  p text;
  s record;
  cond text;
  ids text[];
  counts jsonb := '{}'::jsonb;
begin
  perform arco_guard();
  if p_confirmar is not true then
    raise exception 'Falta confirmar la cancelación' using errcode = '22023';
  end if;
  select o_email, o_phone into e, p from arco_parse(p_query);

  -- Primero lo que cuelga de otras filas (citas), después las filas que se borran, para poder seguir el enlace a su dueño.
  for s in select * from arco_sources() loop
    cond := arco_cond(s.ecol, s.pcol, e, p);
    if s.tbl = 'agenda_citas' then
      cond := cond
        || format(' or prospecto_id in (select id from prospectos where %s)', arco_cond('email', 'phone', e, p))
        || format(' or message_id in (select id from contact_messages where %s)', arco_cond('email', 'phone', e, p));
    end if;

    if s.act = 'delete' then
      execute format('with d as (delete from %I where %s returning id) select coalesce(array_agg(id::text), ''{}'') from d', s.tbl, cond) into ids;
    elsif s.act = 'scrub' then
      execute format('with u as (update %I set %s where %s returning id) select coalesce(array_agg(id::text), ''{}'') from u', s.tbl, s.scrub, cond) into ids;
    else
      execute format('select coalesce(array_agg(id::text), ''{}'') from %I where %s', s.tbl, cond) into ids;
    end if;

    counts := counts || jsonb_build_object(case when s.act = 'retain' then 'retenidos' else s.tbl end, coalesce(array_length(ids, 1), 0));
    -- El registro de actividad guarda el nombre de la persona como etiqueta: se quita de las filas que acabamos de borrar o anonimizar.
    if s.act <> 'retain' and coalesce(array_length(ids, 1), 0) > 0 then
      update audit_log set label = null where table_name = s.tbl and row_id = any(ids);
    end if;
  end loop;

  insert into arco_requests (kind, subject_hash, performed_by, result)
  values ('cancelacion', encode(sha256(convert_to(coalesce(e, p), 'utf8')), 'hex'), arco_actor(), counts);
  return counts;
end;
$$;

revoke execute on function arco_parse(text), arco_cond(text, text, text, text), arco_sources(), arco_guard(), arco_actor() from public, anon, authenticated;
revoke execute on function arco_buscar(text, boolean), arco_cancelar(text, boolean) from public, anon;
grant execute on function arco_buscar(text, boolean), arco_cancelar(text, boolean) to authenticated;

-- ─────────────────────────────────────────────
-- Estatus «rentada» para las propiedades en renta (2026-11-26)
-- Una propiedad rentada solo podía marcarse «vendida», y eso la metía en las cifras de ventas. Ahora hay un estatus propio:
-- · `rentada` se agrega a los estatus permitidos. NO cuenta como venta (ventas y «vendidas en N días» siguen siendo solo `vendida`).
-- · Como una vendida, ya no se ofrece en el listado por omisión, no cuenta como «disponible» en el inicio y el menú, y no se puede
--   pedir ni agendar visita (book_visit, request_visit y get_visit_slots la rechazan igual que a una vendida).
-- «En pausa» y «retirada» no necesitan estatus: se desactiva la propiedad (casilla «Activa») y deja de verse en el sitio.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties drop constraint if exists properties_status_check;
alter table properties add constraint properties_status_check check (status in ('disponible', 'apartada', 'vendida', 'rentada'));

create or replace function public_type_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
  from (select type, count(*)::int as n from properties where active and status in ('disponible', 'apartada') group by type) t;
$$;

CREATE OR REPLACE FUNCTION public.book_visit(p_property_id uuid, p_fecha date, p_hora time without time zone, p_name text, p_email text, p_phone text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  headers json;
  client_ip text;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  prop properties;
  candidate record;
  chosen uuid;
  chosen_adv advisors;
  free boolean;
  msg_id uuid;
  prospect_id uuid;
  cita agenda_citas;
  label text;
  fecha_txt text;
begin
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 120 then return jsonb_build_object('error', 'invalid_name'); end if;
  if coalesce(trim(p_email), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(digits) < 10 or length(digits) > 15 then return jsonb_build_object('error', 'invalid_phone'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('error', 'invalid_note'); end if;
  if p_fecha is null or p_hora is null then return jsonb_build_object('error', 'invalid_slot'); end if;

  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status in ('vendida', 'rentada') then
    return jsonb_build_object('error', 'property_unavailable');
  end if;

  -- Límite de abuso: 5 intentos por teléfono y 10 por IP en la última hora, y
  -- máximo 2 visitas futuras activas por teléfono (últimos 10 dígitos).
  headers := nullif(current_setting('request.headers', true), '')::json;
  client_ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');

  if (select count(*) from visit_booking_attempts where phone_digits = right(digits, 10) and created_at > now() - interval '1 hour') >= 5
     or (client_ip is not null and (select count(*) from visit_booking_attempts a where a.ip = client_ip and a.created_at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into visit_booking_attempts (phone_digits, ip) values (right(digits, 10), client_ip);

  if (
    select count(*) from agenda_citas c
    where c.source = 'sitio' and c.status in ('confirmada', 'solicitada') and c.fecha >= now_mx::date
      and right(regexp_replace(coalesce(c.contact_phone, ''), '\D', '', 'g'), 10) = right(digits, 10)
  ) >= 2 then
    return jsonb_build_object('error', 'too_many_active');
  end if;

  -- Candado por asesor y día, siempre en el mismo orden (sin interbloqueos):
  -- dos reservas del mismo horario se forman en fila y la segunda ya ve la primera.
  for candidate in
    select a.id from property_advisors pa join advisors a on a.id = pa.advisor_id and a.active
    where pa.property_id = p_property_id order by a.id
  loop
    perform pg_advisory_xact_lock(hashtextextended(candidate.id::text || p_fecha::text, 0));
  end loop;

  -- Entre los asesores libres a esa hora, el de menos citas ese día (empate: menor id).
  for candidate in
    select a.id from property_advisors pa join advisors a on a.id = pa.advisor_id and a.active
    where pa.property_id = p_property_id order by a.id
  loop
    select exists (select 1 from visit_free_slots(candidate.id, p_fecha, p_fecha) f where f.hora = p_hora) into free;
    if free then
      if chosen is null or
         (select count(*) from agenda_citas c where c.advisor_id = candidate.id and c.fecha = p_fecha and c.status <> 'cancelada')
         < (select count(*) from agenda_citas c where c.advisor_id = chosen and c.fecha = p_fecha and c.status <> 'cancelada') then
        chosen := candidate.id;
      end if;
    end if;
  end loop;

  if chosen is null then return jsonb_build_object('error', 'slot_unavailable'); end if;
  select * into chosen_adv from advisors where id = chosen;

  label := case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end;
  fecha_txt := to_char(p_fecha, 'DD/MM/YYYY');

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    trim(p_name), trim(p_email), trim(p_phone),
    'Visita agendada — ' || label || E'.\nFecha: ' || fecha_txt || ' a las ' || to_char(p_hora, 'HH24:MI')
      || case when coalesce(trim(p_note), '') <> '' then E'\nNota: ' || trim(p_note) else '' end,
    p_property_id, 'visita',
    jsonb_build_object('fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'), 'advisor_id', chosen)
  )
  returning id into msg_id;

  -- Fase 6: quien reserva ya es un prospecto (interesado, con seguimiento al día siguiente de la visita);
  -- si ya hay uno abierto con ese teléfono o correo se actualiza en vez de duplicarlo.
  prospect_id := visit_promote_prospect(p_property_id, chosen, trim(p_name), trim(p_phone), trim(p_email), p_fecha, p_hora, msg_id, p_note);

  insert into agenda_citas (
    advisor_id, property_id, titulo, fecha, hora, duracion_min, actividades, lugar,
    status, source, booking_token, contact_name, contact_phone, contact_email, message_id, prospecto_id
  )
  values (
    chosen, p_property_id, 'Visita: ' || label, p_fecha, p_hora,
    (select slot_minutes from advisor_visit_settings where advisor_id = chosen),
    nullif(trim(coalesce(p_note, '')), ''), prop.address,
    'confirmada', 'sitio', replace(gen_random_uuid()::text, '-', ''),
    trim(p_name), trim(p_phone), trim(p_email), msg_id, prospect_id
  )
  returning * into cita;

  return jsonb_build_object(
    'ok', true,
    'token', cita.booking_token,
    'fecha', cita.fecha,
    'hora', to_char(cita.hora, 'HH24:MI'),
    'duracion_min', cita.duracion_min,
    'advisor', jsonb_build_object('id', chosen_adv.id, 'name', chosen_adv.name, 'phone', chosen_adv.phone, 'whatsapp', chosen_adv.whatsapp, 'photo_url', chosen_adv.photo_url),
    'property', jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_visit_slots(p_property_id uuid, p_from date DEFAULT NULL::date, p_days integer DEFAULT 14)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  prop properties;
  today date := (now() at time zone 'America/Mexico_City')::date;
  d_from date;
  d_to date;
  result jsonb;
begin
  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status in ('vendida', 'rentada') then
    return jsonb_build_object('slots', '[]'::jsonb);
  end if;

  d_from := greatest(coalesce(p_from, today), today);
  d_to := d_from + greatest(least(coalesce(p_days, 14), 60), 1);

  select coalesce(jsonb_agg(jsonb_build_object('fecha', x.fecha, 'hora', to_char(x.hora, 'HH24:MI'), 'advisors', x.advisors) order by x.fecha, x.hora), '[]'::jsonb)
  into result
  from (
    select f.fecha, f.hora,
           jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'photo_url', a.photo_url) order by a.name, a.id) as advisors
    from property_advisors pa
    join advisors a on a.id = pa.advisor_id and a.active
    cross join lateral visit_free_slots(a.id, d_from, d_to) f
    where pa.property_id = p_property_id
    group by f.fecha, f.hora
  ) x;

  return jsonb_build_object('slots', result);
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_visit(p_property_id uuid, p_fecha date, p_hora time without time zone, p_name text, p_email text, p_phone text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  headers json;
  client_ip text;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  prop properties;
  msg_id uuid;
  prospect_id uuid;
  cita agenda_citas;
  label text;
begin
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 120 then return jsonb_build_object('error', 'invalid_name'); end if;
  if coalesce(trim(p_email), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(digits) < 10 or length(digits) > 15 then return jsonb_build_object('error', 'invalid_phone'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('error', 'invalid_note'); end if;
  if p_fecha is null or p_hora is null or (p_fecha + p_hora) < now_mx + interval '1 hour' or p_fecha > now_mx::date + 90 then
    return jsonb_build_object('error', 'invalid_slot');
  end if;

  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status in ('vendida', 'rentada') then
    return jsonb_build_object('error', 'property_unavailable');
  end if;

  -- Mismo límite de abuso que book_visit: 5 intentos por teléfono y 10 por IP por hora.
  headers := nullif(current_setting('request.headers', true), '')::json;
  client_ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');

  if (select count(*) from visit_booking_attempts where phone_digits = right(digits, 10) and created_at > now() - interval '1 hour') >= 5
     or (client_ip is not null and (select count(*) from visit_booking_attempts a where a.ip = client_ip and a.created_at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into visit_booking_attempts (phone_digits, ip) values (right(digits, 10), client_ip);

  if (
    select count(*) from agenda_citas c
    where c.source = 'sitio' and c.status in ('confirmada', 'solicitada') and c.fecha >= now_mx::date
      and right(regexp_replace(coalesce(c.contact_phone, ''), '\D', '', 'g'), 10) = right(digits, 10)
  ) >= 2 then
    return jsonb_build_object('error', 'too_many_active');
  end if;

  label := case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end;

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    trim(p_name), trim(p_email), trim(p_phone),
    'Solicitud de visita sin asesor — ' || label || E'.\nFecha preferida: ' || to_char(p_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_hora, 'HH24:MI')
      || case when coalesce(trim(p_note), '') <> '' then E'\nNota: ' || trim(p_note) else '' end
      || E'\nEstá en la Agenda de todos hasta que un asesor la tome.',
    p_property_id, 'visita_solicitud',
    jsonb_build_object('fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'), 'sin_asesor', true)
  )
  returning id into msg_id;

  prospect_id := visit_promote_prospect(p_property_id, null, trim(p_name), trim(p_phone), trim(p_email), p_fecha, p_hora, msg_id, p_note, true);

  insert into agenda_citas (
    advisor_id, property_id, titulo, fecha, hora, actividades, lugar,
    status, source, booking_token, contact_name, contact_phone, contact_email, message_id, prospecto_id
  )
  values (
    null, p_property_id, 'Visita: ' || label, p_fecha, p_hora,
    nullif(trim(coalesce(p_note, '')), ''), prop.address,
    'solicitada', 'sitio', replace(gen_random_uuid()::text, '-', ''),
    trim(p_name), trim(p_phone), trim(p_email), msg_id, prospect_id
  )
  returning * into cita;

  return jsonb_build_object(
    'ok', true,
    'token', cita.booking_token,
    'fecha', cita.fecha,
    'hora', to_char(cita.hora, 'HH24:MI'),
    'property', jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address)
  );
end;
$function$;

-- ─────────────────────────────────────────────
-- Depuración de datos personales: chats, mensajes, prospectos y contratos (2026-11-26)
-- Reglas del negocio (decididas por el dueño):
--   · chats        1 semana   — chat_rate_limits: lo único que el chat guarda (sesión y huella de la IP; el texto de la conversación no se guarda).
--   · mensajes     1 semana   — contact_messages (los del formulario de contacto, atendidos o no).
--   · prospectos   1 mes      — prospectos, contado desde su ÚLTIMA ACTIVIDAD (alta, edición, contacto, cambio de etapa). Un prospecto con un
--                               seguimiento programado a futuro no vence mientras esa fecha no pase.
--   · contratos    6 meses    — signing_requests (documento enviado a firma, su firma, IP y huella), contados desde lo más reciente entre
--                               que se creó, se firmó o se selló.
-- Cada día corre `depurar_datos()` (pg_cron). Los chats se borran de una vez (es solo bitácora de límites); las otras tres reglas
-- ARRANCAN COMO SIMULACRO: cuentan y registran lo que borrarían, sin borrar. Se activan una por una desde la tarjeta «Depuración de
-- datos» de Roles y accesos (o con datos_activar) cuando se revisó el simulacro.
-- Al borrar se quita también el nombre del registro de actividad (audit_log). Las citas y visitas conservan su historial: para quitar
-- los datos de una persona concreta está la herramienta de Derechos ARCO (0127).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists retention_rules (
  kind text primary key check (kind in ('chats', 'mensajes', 'prospectos', 'contratos')),
  retention interval not null check (retention >= interval '1 day'),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into retention_rules (kind, retention, enabled) values
  ('chats', interval '7 days', true),
  ('mensajes', interval '7 days', false),
  ('prospectos', interval '1 month', false),
  ('contratos', interval '6 months', false)
on conflict (kind) do nothing;

create table if not exists datos_purge_log (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  kind text not null,
  dry_run boolean not null,
  due integer not null default 0,
  deleted integer not null default 0
);
create index if not exists idx_datos_purge_log_ran on datos_purge_log(ran_at desc);

alter table retention_rules enable row level security;
alter table datos_purge_log enable row level security;
revoke all on retention_rules, datos_purge_log from anon, authenticated;
grant select on retention_rules, datos_purge_log to authenticated;
drop policy if exists "Rol con apartado roles lee retention_rules" on retention_rules;
create policy "Rol con apartado roles lee retention_rules" on retention_rules for select to authenticated using (has_admin_section('roles'));
drop policy if exists "Rol con apartado roles lee datos_purge_log" on datos_purge_log;
create policy "Rol con apartado roles lee datos_purge_log" on datos_purge_log for select to authenticated using (has_admin_section('roles'));

-- Los ids (como texto) de lo que ya cumplió su plazo en cada regla.
create or replace function datos_vencidos(p_kind text)
returns table (id text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r interval;
begin
  select retention into r from retention_rules where kind = p_kind;
  if r is null then return; end if;

  if p_kind = 'chats' then
    return query select c.id::text from chat_rate_limits c where c.created_at < now() - r;
  elsif p_kind = 'mensajes' then
    return query select m.id::text from contact_messages m where m.created_at < now() - r;
  elsif p_kind = 'prospectos' then
    return query
      select p.id::text
      from prospectos p
      where greatest(
              p.created_at, p.updated_at, p.last_contact_at,
              (select max(e.at) from prospecto_etapas e where e.prospecto_id = p.id),
              (select max(k.at) from prospecto_contactos k where k.prospecto_id = p.id)
            ) < now() - r
        and (p.next_followup_at is null or p.next_followup_at < current_date);
  elsif p_kind = 'contratos' then
    return query
      select s.id::text
      from signing_requests s
      where greatest(s.created_at, s.signed_at, s.sealed_at, s.fingerprint_at) < now() - r;
  end if;
end;
$$;

revoke all on function datos_vencidos(text) from public, anon, authenticated;

create or replace function datos_borrar(p_kind text, p_ids text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  tbl text;
begin
  if coalesce(array_length(p_ids, 1), 0) = 0 then return 0; end if;
  if p_kind = 'chats' then
    delete from chat_rate_limits where id::text = any(p_ids);
    get diagnostics n = row_count;
    return n;
  elsif p_kind = 'mensajes' then
    delete from contact_messages where id::text = any(p_ids);
    tbl := 'contact_messages';
  elsif p_kind = 'prospectos' then
    delete from prospectos where id::text = any(p_ids);
    tbl := 'prospectos';
  elsif p_kind = 'contratos' then
    delete from signing_requests where id::text = any(p_ids);
    tbl := 'signing_requests';
  else
    return 0;
  end if;
  get diagnostics n = row_count;
  -- El registro de actividad guarda el nombre como etiqueta: se quita de lo que se borró.
  update audit_log set label = null where table_name = tbl and row_id = any(p_ids);
  return n;
end;
$$;

revoke all on function datos_borrar(text, text[]) from public, anon, authenticated;

-- La corrida diaria. Solo la service role (o el dueño de la base, desde pg_cron).
create or replace function depurar_datos()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rule retention_rules;
  ids text[];
  due integer;
  deleted integer;
  result jsonb := '{}'::jsonb;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;

  for rule in select * from retention_rules order by kind loop
    select coalesce(array_agg(v.id), '{}') into ids from datos_vencidos(rule.kind) v;
    due := coalesce(array_length(ids, 1), 0);
    deleted := case when rule.enabled then datos_borrar(rule.kind, ids) else 0 end;
    insert into datos_purge_log (kind, dry_run, due, deleted) values (rule.kind, not rule.enabled, due, deleted);
    result := result || jsonb_build_object(rule.kind, jsonb_build_object('due', due, 'deleted', deleted, 'dry_run', not rule.enabled));
  end loop;

  -- La bitácora de corridas no crece sin fin: se queda un año.
  delete from datos_purge_log where ran_at < now() - interval '1 year';
  return result;
end;
$$;

revoke all on function depurar_datos() from public, anon, authenticated;
grant execute on function depurar_datos() to service_role;

-- Resumen para la tarjeta de Roles y accesos.
create or replace function datos_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  rule retention_rules;
  last_run datos_purge_log;
  due integer;
  result jsonb := '[]'::jsonb;
begin
  if not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  for rule in select * from retention_rules order by kind loop
    select count(*) into due from datos_vencidos(rule.kind);
    select * into last_run from datos_purge_log where kind = rule.kind order by ran_at desc limit 1;
    result := result || jsonb_build_object(
      'kind', rule.kind,
      'retention', rule.retention::text,
      'enabled', rule.enabled,
      'due', due,
      'last_run', case when last_run.id is null then null else jsonb_build_object(
        'ran_at', last_run.ran_at, 'dry_run', last_run.dry_run, 'due', last_run.due, 'deleted', last_run.deleted) end
    );
  end loop;
  return result;
end;
$$;

revoke all on function datos_resumen() from public, anon;
grant execute on function datos_resumen() to authenticated;

-- Activar o apagar el borrado de una regla (de simulacro a real y de regreso).
create or replace function datos_activar(p_kind text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  update retention_rules set enabled = coalesce(p_enabled, false), updated_at = now(), updated_by = coalesce(nullif(auth.jwt() ->> 'email', ''), current_user)
  where kind = p_kind;
  if not found then
    raise exception 'Regla desconocida' using errcode = '22023';
  end if;
end;
$$;

revoke all on function datos_activar(text, boolean) from public, anon;
grant execute on function datos_activar(text, boolean) to authenticated;

-- Corrida diaria (07:30 UTC). Llama directo a la función de la base: no pasa por la red ni necesita secretos.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'depurar-datos') then
    perform cron.unschedule('depurar-datos');
  end if;
  perform cron.schedule('depurar-datos', '30 7 * * *', 'select depurar_datos()');
end $$;

-- ─────────────────────────────────────────────
-- Las vistas de una ficha no cuentan al equipo ni a los robots (2026-11-26)
-- «N personas la vieron» (y las vistas del informe al vendedor) contaban también a los asesores enseñando la ficha con su sesión
-- iniciada y a los robots que ejecutan JavaScript (Googlebot, vistas previas de WhatsApp o Facebook, Lighthouse, navegadores sin
-- cabeza). Ahora record_property_view no anota la vista si quien llama tiene sesión del panel (rol `authenticated`) o si su
-- User-Agent es de un robot; igual devuelve el conteo, para que la ficha se vea igual.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function request_user_agent()
returns text
language plpgsql
stable
as $$
declare
  headers json;
begin
  begin
    headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  return headers ->> 'user-agent';
end;
$$;

create or replace function record_property_view(p_property_id uuid, p_visitor_id uuid, p_days int default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text := request_client_ip();
  v_hash text := case when v_ip is null then null else md5('acl-views:' || v_ip) end;
  v_ua text := coalesce(request_user_agent(), '');
  v_counts boolean;
begin
  -- No cuenta: el equipo con sesión del panel y los robots (por su User-Agent).
  v_counts := coalesce(auth.role(), 'anon') <> 'authenticated'
              and v_ua !~* '(bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|whatsapp|preview|python-requests|curl/|wget)';

  if v_counts and (v_hash is null
     or (select count(*) from property_views where ip_hash = v_hash and created_at > now() - interval '1 hour') < 40) then
    insert into property_views (property_id, visitor_id, ip_hash)
    values (p_property_id, p_visitor_id, v_hash)
    on conflict (property_id, visitor_id, viewed_on) do nothing;
  end if;

  return (
    select count(distinct visitor_id)
    from property_views
    where property_id = p_property_id
      and viewed_on > current_date - p_days
  );
end;
$$;

revoke all on function request_user_agent() from public;
grant execute on function record_property_view(uuid, uuid, int) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Índices para lo que más se consulta (2026-11-26)
-- · properties: el listado público filtra por activa + estatus y ordena por fecha o precio; el panel ordena por fecha.
-- · contact_messages y prospectos: las listas del panel ordenan por fecha de creación (y las limpiezas diarias de 0129 las recorren).
-- · prospectos(phone): detección de duplicados y búsqueda por teléfono.
-- Son solo índices (no cambian datos); `if not exists` los hace re-ejecutables.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create index if not exists idx_properties_active_status on properties(active, status);
create index if not exists idx_properties_price on properties(price);
create index if not exists idx_properties_created_at on properties(created_at desc);
create index if not exists idx_contact_messages_created_at on contact_messages(created_at desc);
create index if not exists idx_prospectos_created_at on prospectos(created_at desc);
create index if not exists idx_prospectos_phone on prospectos(phone);

-- ─────────────────────────────────────────────
-- `updated_at` de propiedades lo pone la base (2026-11-26)
-- Antes lo llenaba el navegador del asesor: cambios hechos por otro camino (marcar vendida, edición en lote, una función) no lo
-- actualizaban y «Actualizada el…», los informes y el orden por fecha quedaban viejos. Ahora un disparador lo fija a la hora de la base
-- en cada UPDATE (solo si la fila cambió de verdad).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function properties_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if to_jsonb(new) - 'updated_at' is distinct from to_jsonb(old) - 'updated_at' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_touch_updated_at on properties;
create trigger trg_properties_touch_updated_at
  before update on properties
  for each row execute function properties_touch_updated_at();


-- ─────────────────────────────────────────────
-- Más datos en la propiedad (2026-12-02)
-- Auditoría 338, 339, 341–344, 377, 385 y 386. Todo es opcional (nulo = «no capturado»), así que ninguna propiedad existente cambia:
-- · 341 terreno y construcción por separado (`area_m2` sigue siendo la superficie principal con la que se filtra y se ordena);
-- · 342 cuota de mantenimiento mensual (MXN) y 385 «privada / fraccionamiento cerrado»;
-- · 343 datos de terreno: frente, fondo, uso de suelo, topografía;
-- · 344 créditos que acepta (infonavit, fovissste, bancario, contado);
-- · 377 naves: potencia (kVA), distancia a carretera y a aduana, parque industrial;
-- · 386 departamentos: piso, elevador, cajones asignados;
-- · 338 rentas: depósito, mascotas, amueblado, plazo mínimo y fecha de disponibilidad;
-- · 339 `price_per_m2`: precio por m² calculado por la base (construcción en casa y departamento, terreno en terreno, `area_m2`
--   si falta), para poder ordenar «menor precio por m²» sin traer todo el catálogo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists land_m2 numeric check (land_m2 is null or land_m2 > 0);
alter table properties add column if not exists built_m2 numeric check (built_m2 is null or built_m2 > 0);
alter table properties add column if not exists maintenance_fee numeric check (maintenance_fee is null or maintenance_fee >= 0);
alter table properties add column if not exists gated_community boolean not null default false;
alter table properties add column if not exists lot_front_m numeric check (lot_front_m is null or lot_front_m > 0);
alter table properties add column if not exists lot_depth_m numeric check (lot_depth_m is null or lot_depth_m > 0);
alter table properties add column if not exists zoning text;
alter table properties add column if not exists topography text;
alter table properties add column if not exists credit_types text[] not null default '{}';
alter table properties add column if not exists power_kva numeric check (power_kva is null or power_kva > 0);
alter table properties add column if not exists highway_distance_km numeric check (highway_distance_km is null or highway_distance_km >= 0);
alter table properties add column if not exists customs_distance_km numeric check (customs_distance_km is null or customs_distance_km >= 0);
alter table properties add column if not exists industrial_park text;
alter table properties add column if not exists floor_number int check (floor_number is null or floor_number between -5 and 150);
alter table properties add column if not exists has_elevator boolean;
alter table properties add column if not exists parking_assignment text;
alter table properties add column if not exists rent_deposit numeric check (rent_deposit is null or rent_deposit >= 0);
alter table properties add column if not exists pets_allowed boolean;
alter table properties add column if not exists furnished boolean;
alter table properties add column if not exists min_lease_months int check (min_lease_months is null or min_lease_months between 1 and 120);
alter table properties add column if not exists available_from date;

-- Solo estos créditos (el filtro y las etiquetas de la ficha dependen de que no entre otra cosa).
alter table properties drop constraint if exists properties_credit_types_check;
alter table properties add constraint properties_credit_types_check
  check (credit_types <@ array['infonavit', 'fovissste', 'bancario', 'contado']::text[]);

-- Precio por m²: la base lo calcula y nadie lo escribe. La superficie es la de terreno en un terreno y la de construcción en lo demás;
-- si falta, la superficie principal.
alter table properties add column if not exists price_per_m2 numeric
  generated always as (
    case when coalesce(case when type = 'terreno' then land_m2 else built_m2 end, area_m2) > 0
      then round(price / coalesce(case when type = 'terreno' then land_m2 else built_m2 end, area_m2), 2)
    end
  ) stored;

create index if not exists idx_properties_price_per_m2 on properties (price_per_m2) where active;
create index if not exists idx_properties_gated on properties (gated_community) where gated_community and active;

-- Una columna calculada todavía no trae su valor nuevo dentro de un disparador BEFORE: sin esto, `properties_touch_updated_at` (0132)
-- vería «cambió» en cada UPDATE aunque nada hubiera cambiado. `price_per_m2` sale de otras columnas, así que no cuenta como cambio propio.
create or replace function properties_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if to_jsonb(new) - 'updated_at' - 'price_per_m2' is distinct from to_jsonb(old) - 'updated_at' - 'price_per_m2' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;


-- ─────────────────────────────────────────────
-- Propiedades: destacar a mano, papelera, archivar vendidas, propietario ligado y preguntas propias (2026-12-02)
-- Auditoría 455, 454, 412, 426 y 311.
-- · 455 `featured_at`: una propiedad «fijada» sale primero en las destacadas del inicio (las demás siguen eligiéndose solas).
-- · 454 `deleted_at`: borrar manda a la papelera (queda inactiva, así que el público no la ve) y se puede restaurar; el borrado
--   definitivo sigue existiendo, pero desde la papelera.
-- · 412 `archived_at` y la regla `property_archive_rule`: las vendidas con más de N días se archivan solas (inactivas, con marca). Viene
--   APAGADA: el equipo la activa cuando quiera. Un archivo no borra nada; se restaura desde el panel.
-- · 426 `property_owners`: el cliente vendedor ligado a la propiedad. Tabla aparte, solo para el personal: la API pública lee
--   `properties` completa y no debe saber quién es el dueño.
-- · 311 `faqs`: preguntas y respuestas propias de la propiedad (hasta 10), que la ficha suma a las que arma sola.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists featured_at timestamptz;
alter table properties add column if not exists deleted_at timestamptz;
alter table properties add column if not exists archived_at timestamptz;
alter table properties add column if not exists faqs jsonb not null default '[]'::jsonb;

alter table properties drop constraint if exists properties_faqs_check;
alter table properties add constraint properties_faqs_check
  check (jsonb_typeof(faqs) = 'array' and jsonb_array_length(faqs) <= 10);

create index if not exists idx_properties_featured on properties (featured_at desc) where featured_at is not null;
create index if not exists idx_properties_deleted on properties (deleted_at) where deleted_at is not null;
create index if not exists idx_properties_archived on properties (archived_at) where archived_at is not null;

-- Propietario (cliente vendedor) de cada propiedad. Una propiedad, un propietario.
create table if not exists property_owners (
  property_id uuid primary key references properties(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists idx_property_owners_client on property_owners (client_id);

alter table property_owners enable row level security;
revoke all on property_owners from anon;
drop policy if exists "Rol con apartado propiedades o clientes maneja property_owners" on property_owners;
create policy "Rol con apartado propiedades o clientes maneja property_owners" on property_owners for all to authenticated
  using (has_admin_section('propiedades') or has_admin_section('clientes'))
  with check (has_admin_section('propiedades') or has_admin_section('clientes'));

-- Regla de archivo automático de vendidas (una sola fila).
create table if not exists property_archive_rule (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  days integer not null default 180 check (days between 30 and 3650),
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into property_archive_rule (id) values (true) on conflict (id) do nothing;

alter table property_archive_rule enable row level security;
revoke all on property_archive_rule from anon;
drop policy if exists "Rol con apartado propiedades maneja property_archive_rule" on property_archive_rule;
create policy "Rol con apartado propiedades maneja property_archive_rule" on property_archive_rule for all to authenticated
  using (has_admin_section('propiedades')) with check (has_admin_section('propiedades'));

-- Qué propiedades vendidas ya cumplieron el plazo (para el aviso «se archivarían N» y para la corrida).
-- La fecha es la de la venta registrada; sin venta registrada, la última vez que cambió la propiedad.
create or replace function ventas_por_archivar(p_days integer)
returns table (id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from properties p
  left join ventas v on v.property_id = p.id
  where p.status = 'vendida'
    and p.active
    and p.deleted_at is null
    and coalesce(v.fecha_venta, p.updated_at::date) < (now() - make_interval(days => p_days))::date;
$$;

revoke all on function ventas_por_archivar(integer) from public, anon;
grant execute on function ventas_por_archivar(integer) to authenticated, service_role;

-- La corrida diaria: archiva (inactiva y marca) las vencidas, solo si la regla está encendida. Solo la service role o el dueño de la base.
create or replace function archivar_vendidas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  rule property_archive_rule;
  n integer := 0;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  select * into rule from property_archive_rule where id;
  if not found or not rule.enabled then
    return 0;
  end if;
  update properties set active = false, archived_at = now()
  where id in (select v.id from ventas_por_archivar(rule.days) v);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function archivar_vendidas() from public, anon, authenticated;
grant execute on function archivar_vendidas() to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'archivar-vendidas') then
    perform cron.unschedule('archivar-vendidas');
  end if;
  perform cron.schedule('archivar-vendidas', '10 8 * * *', 'select archivar_vendidas()');
end $$;


-- ─────────────────────────────────────────────
-- Conteo de propiedades por zona y nombres en inglés de amenidades y tipos (2026-12-02)
-- Auditoría 401 y 172.
-- · 401 `public_zone_counts()`: cuántas propiedades ofrecidas (activas, disponibles o apartadas) hay en cada zona y de cada tipo —
--   { zona: { casa: 2, nave_industrial: 1 } }— para el filtro («Senderos (4)»). Por tipo porque cada sección del sitio (propiedades,
--   naves, terrenos) lista solo los suyos y el número debe coincidir con lo que se ve. Es un conteo en la base: sin esto cada número
--   pediría el catálogo completo. Solo devuelve nombres de zona, tipos y totales, nada de las propiedades.
-- · 172 `label_en`: el nombre en inglés de cada amenidad y de cada tipo de propiedad que da de alta el equipo (los cuatro tipos de fábrica
--   ya se traducen en el sitio). Vacío = se muestra el nombre en español en inglés también.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table amenities_catalog add column if not exists label_en text;
alter table property_types add column if not exists label_en text;

create or replace function public_zone_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(zone, by_type), '{}'::jsonb)
  from (
    select zone, jsonb_object_agg(type, n) as by_type
    from (
      select zone, type, count(*)::int as n
      from properties
      where active and status in ('disponible', 'apartada')
      group by zone, type
    ) per_type
    group by zone
  ) per_zone;
$$;

revoke all on function public_zone_counts() from public;
grant execute on function public_zone_counts() to anon, authenticated;


-- ─────────────────────────────────────────────
-- Fotos con descripción y espacio, y tipo de cita en la agenda (2026-12-02)
-- Auditoría 256, 468 y 433.
-- · 256/468 `properties.image_meta`: { «clave de la foto»: { alt, space } } con la descripción (texto alternativo) y el espacio
--   (fachada, cocina, recámara…) de cada foto. La clave es una huella corta de la dirección de la foto, no la dirección entera.
-- · 433 `agenda_citas.kind`: visita, firma, avalúo, entrega u otro, para ponerle color a cada cita. Las que ya existen quedan como
--   «visita» si traen propiedad y como «otro» si no; las nuevas que crean las funciones de visitas son «visita» (el valor por omisión)
--   y las que captura el equipo eligen su tipo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists image_meta jsonb not null default '{}'::jsonb;
alter table properties drop constraint if exists properties_image_meta_check;
alter table properties add constraint properties_image_meta_check check (jsonb_typeof(image_meta) = 'object');

do $$
begin
  if not exists (select 1 from information_schema.columns where table_name = 'agenda_citas' and column_name = 'kind') then
    alter table agenda_citas add column kind text not null default 'visita';
    -- Lo que ya existía sin propiedad es de otro tipo (firma, reunión…): se marca «otro» una sola vez, al crear la columna.
    update agenda_citas set kind = 'otro' where property_id is null;
  end if;
end $$;

alter table agenda_citas drop constraint if exists agenda_citas_kind_check;
alter table agenda_citas add constraint agenda_citas_kind_check check (kind in ('visita', 'firma', 'avaluo', 'entrega', 'otro'));


-- ─────────────────────────────────────────────
-- Blog: categoría, etiquetas, autor, SEO, versión en inglés y publicación programada (2026-12-02)
-- Auditoría 200 y 418.
-- · `category`, `tags` y `author_name`: para filtrar el blog, mostrar quién lo escribió y sugerir artículos parecidos.
-- · `meta_title` y `meta_description`: el título y la descripción que ve Google (si están vacíos se usan el título y el extracto).
-- · `title_en`, `excerpt_en` y `body_en`: la versión en inglés; sin ella el artículo se muestra en español.
-- · Publicación programada: un artículo publicado con `published_at` en el futuro NO se ve en el sitio hasta esa fecha. La política de
--   lectura pública ahora exige `published_at <= now()` además de `published`; el formulario del panel ya guarda la fecha elegida.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table blog_posts add column if not exists category text;
alter table blog_posts add column if not exists tags text[] not null default '{}';
alter table blog_posts add column if not exists author_name text;
alter table blog_posts add column if not exists meta_title text;
alter table blog_posts add column if not exists meta_description text;
alter table blog_posts add column if not exists title_en text;
alter table blog_posts add column if not exists excerpt_en text;
alter table blog_posts add column if not exists body_en text;

alter table blog_posts drop constraint if exists blog_posts_tags_check;
alter table blog_posts add constraint blog_posts_tags_check check (coalesce(array_length(tags, 1), 0) <= 8);

create index if not exists idx_blog_posts_category on blog_posts (category) where published;

drop policy if exists "Public lee blog publicado" on blog_posts;
create policy "Public lee blog publicado" on blog_posts for select
  using (published = true and (published_at is null or published_at <= now()));


-- ─────────────────────────────────────────────
-- Testimonios con foto, video, fecha, origen y propiedad (2026-12-02)
-- Auditoría 374 y 419.
-- · `photo_url`: foto de quien da el testimonio (bucket público `testimonial-photos`; solo el equipo con el apartado «testimonios» sube y borra).
-- · `video_url`: enlace al video (YouTube, Vimeo, Facebook… o un archivo de video). Es solo un enlace: el sitio no sube videos.
-- · `source`: de dónde viene (directo, Google, WhatsApp, Facebook, Instagram).
-- · `testimonial_date`: cuándo lo dijo; el sitio muestra mes y año.
-- · `property_id`: la propiedad que compró o rentó. Si la propiedad se borra, el testimonio se queda sin ese dato.
-- · Lectura pública: antes se podía leer TODO (también los desactivados, que el sitio ya ocultaba). Ahora solo los activos; el equipo con
--   el apartado «testimonios» sigue viéndolos todos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table testimonials add column if not exists photo_url text;
alter table testimonials add column if not exists video_url text;
alter table testimonials add column if not exists source text not null default 'directo';
alter table testimonials add column if not exists testimonial_date date;
alter table testimonials add column if not exists property_id uuid references properties(id) on delete set null;

alter table testimonials drop constraint if exists testimonials_source_check;
alter table testimonials add constraint testimonials_source_check check (source in ('directo', 'google', 'whatsapp', 'facebook', 'instagram'));

alter table testimonials drop constraint if exists testimonials_video_url_check;
alter table testimonials add constraint testimonials_video_url_check check (video_url is null or video_url ~* '^https://');

create index if not exists idx_testimonials_property on testimonials (property_id) where property_id is not null;

drop policy if exists "Public can read testimonials" on testimonials;
create policy "Public can read testimonials" on testimonials for select using (active = true);

insert into storage.buckets (id, name, public)
values ('testimonial-photos', 'testimonial-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public can view testimonial photos" on storage.objects;
create policy "Public can view testimonial photos" on storage.objects
  for select using (bucket_id = 'testimonial-photos');

drop policy if exists "Rol con apartado testimonios sube fotos de testimonios" on storage.objects;
create policy "Rol con apartado testimonios sube fotos de testimonios" on storage.objects
  for insert with check (bucket_id = 'testimonial-photos' and has_admin_section('testimonios'));

drop policy if exists "Rol con apartado testimonios borra fotos de testimonios" on storage.objects;
create policy "Rol con apartado testimonios borra fotos de testimonios" on storage.objects
  for delete using (bucket_id = 'testimonial-photos' and has_admin_section('testimonios'));


-- ─────────────────────────────────────────────
-- Clientes con etiquetas y fecha de compra (2026-12-02)
-- Auditoría 435 y 436.
-- · `tags`: etiquetas libres por cliente (inversionista, primera vivienda, reubicación…), hasta 8, para buscar y filtrar.
-- · `purchase_date`: cuándo compró (o rentó) con nosotros; sirve para recordar el aniversario de compra y dar seguimiento posventa.
--   El cumpleaños ya existía (`fecha_nacimiento`).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists tags text[] not null default '{}';
alter table clients add column if not exists purchase_date date;

alter table clients drop constraint if exists clients_tags_check;
alter table clients add constraint clients_tags_check check (coalesce(array_length(tags, 1), 0) <= 8);

create index if not exists idx_clients_tags on clients using gin (tags);


-- ─────────────────────────────────────────────
-- Prospectos con tipo de crédito, monto preaprobado, urgencia y varias zonas (2026-12-02)
-- Auditoría 413. Cuatro datos nuevos y opcionales del prospecto:
-- · `credit_type`: cómo piensa pagar (infonavit, fovissste, bancario, contado, mixto).
-- · `preapproved_amount`: el monto que ya le autorizaron (MXN).
-- · `purchase_urgency`: en cuánto tiempo quiere comprar (inmediata, 1 a 3 meses, 3 a 6 meses, sin prisa).
-- · `interest_zones`: otras zonas que le interesan además de la principal de «qué busca» (hasta 6).
-- Van como columnas aparte (no dentro de `search_criteria`) para que un prospecto con solo uno de estos datos no cuente como «con criterios
-- de búsqueda» y empiece a coincidir con todas las propiedades.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists credit_type text;
alter table prospectos add column if not exists preapproved_amount numeric;
alter table prospectos add column if not exists purchase_urgency text;
alter table prospectos add column if not exists interest_zones text[] not null default '{}';

alter table prospectos drop constraint if exists prospectos_credit_type_check;
alter table prospectos add constraint prospectos_credit_type_check
  check (credit_type is null or credit_type in ('infonavit', 'fovissste', 'bancario', 'contado', 'mixto'));

alter table prospectos drop constraint if exists prospectos_preapproved_amount_check;
alter table prospectos add constraint prospectos_preapproved_amount_check check (preapproved_amount is null or preapproved_amount >= 0);

alter table prospectos drop constraint if exists prospectos_purchase_urgency_check;
alter table prospectos add constraint prospectos_purchase_urgency_check
  check (purchase_urgency is null or purchase_urgency in ('inmediata', '1_3_meses', '3_6_meses', 'sin_prisa'));

alter table prospectos drop constraint if exists prospectos_interest_zones_check;
alter table prospectos add constraint prospectos_interest_zones_check check (coalesce(array_length(interest_zones, 1), 0) <= 6);

create index if not exists idx_prospectos_urgency on prospectos (purchase_urgency) where purchase_urgency is not null;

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

-- ─────────────────────────────────────────────
-- Ventas con fuente y precio de cierre (2026-12-02)
-- Auditoría 441 y «precio final de cierre».
-- · `source`: de dónde vino la venta (sitio, Facebook, portales, referido, letrero/QR u otro), para el reporte «Ventas por fuente».
-- · `final_price`: en cuánto se cerró de verdad (puede ser menos que el precio de lista); el reporte usa este monto cuando existe.
-- Las dos son opcionales: las ventas que ya estaban siguen sin fuente («sin dato») y con el precio de lista.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table ventas add column if not exists source text;
alter table ventas add column if not exists final_price numeric;

alter table ventas drop constraint if exists ventas_source_check;
alter table ventas add constraint ventas_source_check check (source is null or source in ('sitio', 'facebook', 'portal', 'referido', 'letrero_qr', 'otro'));

alter table ventas drop constraint if exists ventas_final_price_check;
alter table ventas add constraint ventas_final_price_check check (final_price is null or final_price >= 0);

-- ─────────────────────────────────────────────
-- Firmas con «visto / abierto» y recordatorios registrados (2026-12-02)
-- Auditoría 439.
-- · `viewed_at`: la primera vez que el cliente abrió el enlace de firma (la página consulta signing_info).
-- · `opened_at`: la primera vez que puso el código bueno y abrió el documento.
-- · `last_reminder_at` / `reminder_count`: cuándo y cuántas veces el personal le recordó; las anota el personal.
-- Así el panel distingue «no ha abierto el enlace» (probablemente no le llegó o no lo vio), «lo vio pero no abrió el documento»
-- y «lo abrió pero no firma», y no se le recuerda a ciegas. Las solicitudes que ya existían quedan sin dato.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table signing_requests add column if not exists viewed_at timestamptz;
alter table signing_requests add column if not exists opened_at timestamptz;
alter table signing_requests add column if not exists last_reminder_at timestamptz;
alter table signing_requests add column if not exists reminder_count int not null default 0;

alter table signing_requests drop constraint if exists signing_requests_reminder_count_check;
alter table signing_requests add constraint signing_requests_reminder_count_check check (reminder_count >= 0);

-- El personal solo puede escribir el aviso de recordatorio (no el visto ni el abierto: son evidencia).
grant update (last_reminder_at, reminder_count) on signing_requests to authenticated;

-- Público (con token): estado de la solicitud, sin revelar nada más. Ahora anota la primera vez que se abre el enlace
-- (solo si sigue pendiente y vigente: un enlace vencido o ya firmado no cuenta como «visto»).
create or replace function signing_info(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r signing_requests;
begin
  select * into r from signing_requests where token = p_token;
  if not found then return null; end if;
  if r.status = 'pendiente' and now() <= r.expires_at and r.viewed_at is null then
    update signing_requests set viewed_at = now() where id = r.id;
  end if;
  return jsonb_build_object(
    'title', r.title,
    'expires_at', r.expires_at,
    'status', case
      when r.status = 'pendiente' and now() > r.expires_at then 'expirado'
      when r.status = 'pendiente' and r.failed_attempts >= 5 then 'bloqueado'
      else r.status end);
end;
$$;

-- Con el código bueno, el documento se abre: se anota (y también el enlace como visto, por si abrió sin pasar por signing_info).
create or replace function signing_open(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  err text := _signing_check(p_token, p_code);
  r signing_requests;
begin
  if err is not null then
    return jsonb_build_object('error', err);
  end if;
  update signing_requests
  set opened_at = coalesce(opened_at, now()), viewed_at = coalesce(viewed_at, now())
  where token = p_token
  returning * into r;
  return jsonb_build_object('title', r.title, 'signer_name', r.signer_name, 'document_b64', r.document_b64, 'doc_sha256', r.doc_sha256);
end;
$$;

revoke execute on function signing_info(text) from public;
revoke execute on function signing_open(text, text) from public;
grant execute on function signing_info(text) to anon, authenticated;
grant execute on function signing_open(text, text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Citas en serie y «no avisar» una baja de precio (2026-12-02)
-- Auditoría 434 y «no avisar al bajar el precio».
-- · `agenda_citas.serie_id`: las citas creadas con «Repetir» (cada semana, cada 2 semanas, cada mes) comparten este id, para ver
--   «cita 3 de 8» y cancelar esta y las siguientes de un jalón. Cada cita sigue siendo una cita normal e independiente (se mueve, se
--   cierra o se borra sola). Las citas que ya existían quedan sin serie.
-- · `properties.price_alert_muted_price`: al bajar el precio y marcar «no avisar», se guarda aquí el precio nuevo; la función de alertas
--   no avisa mientras el precio no baje de ahí. Si el precio sube, se limpia solo (la siguiente baja sí se avisa).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas add column if not exists serie_id uuid;
create index if not exists idx_agenda_citas_serie on agenda_citas(serie_id) where serie_id is not null;

alter table properties add column if not exists price_alert_muted_price numeric;
alter table properties drop constraint if exists properties_price_alert_muted_price_check;
alter table properties add constraint properties_price_alert_muted_price_check check (price_alert_muted_price is null or price_alert_muted_price >= 0);

-- Mismo trigger de la rebaja (0097) y, además, al subir el precio se borra el «no avisar».
create or replace function set_price_drop() returns trigger
language plpgsql
as $$
begin
  if new.price is distinct from old.price then
    if new.price < old.price then
      new.previous_price := old.price;
    else
      new.previous_price := null;
      new.price_alert_muted_price := null;
    end if;
    new.price_changed_at := now();
  end if;
  return new;
end;
$$;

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

-- ─────────────────────────────────────────────
-- «Avísame si se libera» en una propiedad apartada (2026-12-02)
-- Auditoría 387. Una propiedad apartada ya no ofrecía ninguna alerta (la de precio solo aplica a disponibles): ahora la ficha
-- ofrece «Avísame si se libera» y, en cuanto la propiedad vuelve a estar disponible, la función de alertas manda un solo aviso.
-- · property_alerts.kind acepta 'available' (necesita la propiedad; no lleva precio).
-- · alert_subscribe acepta 'available' solo para propiedades apartadas y activas.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare con record;
begin
  for con in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.property_alerts'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) ilike '%kind%' and pg_get_constraintdef(c.oid) ilike '%search%'
      and pg_get_constraintdef(c.oid) not ilike '%property_id%'
  loop
    execute format('alter table property_alerts drop constraint %I', con.conname);
  end loop;
end;
$$;
alter table property_alerts drop constraint if exists property_alerts_kind_check;
alter table property_alerts add constraint property_alerts_kind_check check (kind in ('search', 'price', 'available'));
alter table property_alerts drop constraint if exists property_alerts_available_needs_property;
alter table property_alerts add constraint property_alerts_available_needs_property check (kind <> 'available' or property_id is not null);

create or replace function alert_subscribe(
  p_kind text, p_name text, p_phone text, p_criteria jsonb, p_property_id uuid,
  p_contact_method text default 'whatsapp', p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_email text;
  v_method text := coalesce(p_contact_method, 'whatsapp');
  p properties;
  crit jsonb := coalesce(p_criteria, '{}'::jsonb);
  existing uuid;
begin
  if p_kind not in ('search', 'price', 'available') then
    return jsonb_build_object('error', 'bad_kind');
  end if;
  if v_method not in ('whatsapp', 'email') then
    return jsonb_build_object('error', 'bad_contact_method');
  end if;
  if coalesce(trim(p_name), '') = '' or length(p_name) > 80 then
    return jsonb_build_object('error', 'name_required');
  end if;

  if v_method = 'whatsapp' then
    if length(digits) = 10 then
      v_phone := '52' || digits;
    elsif length(digits) = 12 and left(digits, 2) = '52' then
      v_phone := digits;
    elsif length(digits) = 13 and left(digits, 3) = '521' then
      v_phone := '52' || right(digits, 10);
    else
      return jsonb_build_object('error', 'bad_phone');
    end if;
  else
    v_email := lower(trim(coalesce(p_email, '')));
    if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 180 then
      return jsonb_build_object('error', 'bad_email');
    end if;
  end if;

  if jsonb_typeof(crit) <> 'object' or length(crit::text) > 1500 then
    return jsonb_build_object('error', 'bad_criteria');
  end if;

  if p_kind in ('price', 'available') then
    -- 'price': solo de una propiedad disponible. 'available' («avísame si se libera», 387): solo de una apartada.
    select * into p from properties
      where id = p_property_id and active and status = (case when p_kind = 'price' then 'disponible' else 'apartada' end);
    if not found then
      return jsonb_build_object('error', 'property_unavailable');
    end if;
    crit := '{}'::jsonb;
    select id into existing from property_alerts
      where active and kind = p_kind and contact_method = v_method
        and (case when v_method = 'whatsapp' then phone = v_phone else email = v_email end)
        and property_id = p.id limit 1;
  else
    select id into existing from property_alerts
      where active and kind = 'search' and contact_method = v_method
        and (case when v_method = 'whatsapp' then phone = v_phone else email = v_email end)
        and criteria = crit limit 1;
  end if;

  if existing is not null then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  if (
    select count(*) from property_alerts
    where active and contact_method = v_method
      and (case when v_method = 'whatsapp' then phone = v_phone else email = v_email end)
  ) >= 5 then
    return jsonb_build_object('error', 'limit');
  end if;

  insert into property_alerts (kind, name, phone, email, contact_method, criteria, property_id, price_at_subscribe)
  values (p_kind, trim(p_name), v_phone, v_email, v_method, crit, case when p_kind in ('price', 'available') then p.id end, case when p_kind = 'price' then p.price end);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function alert_subscribe(text, text, text, jsonb, uuid, text, text) from public;
grant execute on function alert_subscribe(text, text, text, jsonb, uuid, text, text) to anon, authenticated;


-- ─────────────────────────────────────────────
-- Ciudades del sitio editables desde el panel (2026-12-02)
-- Auditoría 506: las ciudades del pie, de las páginas por zona y de los grupos de zonas estaban fijas en código; una ciudad nueva
-- (p. ej. Matamoros o Francisco I. Madero) pedía programador.
-- · Se guardan en `site_settings` con la clave `cities`: { "list": ["Torreón", "Gómez Palacio", "Lerdo"] } (en /admin/sitio).
-- · La base solo cuida la forma: de 1 a 12 nombres de texto de hasta 40 caracteres. El sitio normaliza el resto (repetidos, « - »).
-- Sin correr esto el sitio sigue con las tres de siempre (Torreón, Gómez Palacio y Lerdo).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_cities_check;
alter table site_settings add constraint site_settings_cities_check
  check (
    key <> 'cities'
    or (
      jsonb_typeof(value -> 'list') = 'array'
      and jsonb_array_length(value -> 'list') between 1 and 12
      and not jsonb_path_exists(value, '$.list[*] ? (@.type() != "string" || !(@ like_regex "^.{1,40}$"))')
    )
  );


-- ─────────────────────────────────────────────
-- Renombrar una zona de una sola vez, con todo lo que la nombra (2026-12-03)
-- Auditoría 504: la zona se guarda como texto en cada propiedad. Renombrarla desde el panel hacía dos peticiones sueltas (sin
-- transacción: si la segunda fallaba, quedaba a medias) y no tocaba las alertas de los clientes ni las zonas de interés de los
-- prospectos, que dejaban de coincidir con las propiedades.
-- · `rename_zone(p_id, p_name)`: cambia el nombre de la zona y, en la MISMA transacción, el de sus propiedades, desarrollos, alertas
--   de búsqueda (criterio «zona») y prospectos (criterio «zona» y zonas de interés). Devuelve cuántos registros movió.
-- · Solo la ejecuta quien tiene el apartado `zonas`. Si ya existe otra zona con ese nombre, no cambia nada.
-- · Lo histórico no se toca: las valuaciones guardadas y las fotos del mercado conservan el nombre que tenían ese día.
-- Sin correr esto el panel sigue renombrando como antes (en dos pasos, sin alertas ni prospectos).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function rename_zone(p_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  old_name text;
  new_name text := btrim(coalesce(p_name, ''));
  n_properties int := 0;
  n_developments int := 0;
  n_alerts int := 0;
  n_prospects int := 0;
  n int;
begin
  if not has_admin_section('zonas') then
    raise exception 'Sin permiso para renombrar zonas' using errcode = '42501';
  end if;
  if new_name = '' or char_length(new_name) > 120 then
    raise exception 'El nombre de la zona no es válido' using errcode = '22023';
  end if;

  select name into old_name from zones where id = p_id for update;
  if not found then
    raise exception 'Zona no encontrada' using errcode = 'P0002';
  end if;
  if old_name = new_name then
    return jsonb_build_object('name', new_name, 'properties', 0, 'developments', 0, 'alerts', 0, 'prospects', 0);
  end if;

  -- El índice único de nombre avisa (23505) si ya existe otra zona así; nada se ha movido todavía.
  update zones set name = new_name, updated_at = now() where id = p_id;

  update properties set zone = new_name where zone = old_name;
  get diagnostics n_properties = row_count;
  update developments set zone = new_name where zone = old_name;
  get diagnostics n_developments = row_count;

  update property_alerts set criteria = jsonb_set(criteria, '{zone}', to_jsonb(new_name)) where criteria ->> 'zone' = old_name;
  get diagnostics n_alerts = row_count;

  update prospectos
  set search_criteria = case when search_criteria ->> 'zone' = old_name then jsonb_set(search_criteria, '{zone}', to_jsonb(new_name)) else search_criteria end,
      interest_zones = array_replace(interest_zones, old_name, new_name)
  where search_criteria ->> 'zone' = old_name or old_name = any(interest_zones);
  get diagnostics n_prospects = row_count;

  return jsonb_build_object('name', new_name, 'properties', n_properties, 'developments', n_developments, 'alerts', n_alerts, 'prospects', n_prospects);
end;
$$;

revoke all on function rename_zone(uuid, text) from public, anon;
grant execute on function rename_zone(uuid, text) to authenticated;


-- ─────────────────────────────────────────────
-- Historial de precios de materiales (2026-12-03)
-- Auditoría 452: avisar cuando un material sube más de X % respecto a su precio anterior.
-- El catálogo solo guardaba el precio vigente y cada cambio pisaba el anterior; no había con qué comparar.
-- · `material_price_history`: una fila cada vez que cambia el precio interno o el externo de un material (con el precio de antes y el
--   de ahora, quién y cuándo), más una fila al dar de alta el material. La llena un disparador del catálogo: no depende de la pantalla.
-- · La ven y la manejan los usuarios con sesión (igual que el catálogo). Borrar un material borra su historial.
-- No es un registro de compras (el sistema no captura compras): compara cada precio nuevo con el anterior del catálogo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists material_price_history (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials_catalog(id) on delete cascade,
  unit_price_internal numeric,
  unit_price_external numeric,
  previous_internal numeric,
  previous_external numeric,
  changed_at timestamptz not null default now(),
  changed_by text default auth.email()
);

create index if not exists idx_material_price_history_material on material_price_history(material_id, changed_at desc);
create index if not exists idx_material_price_history_recent on material_price_history(changed_at desc);

alter table material_price_history enable row level security;

drop policy if exists "Authenticated read material_price_history" on material_price_history;
create policy "Authenticated read material_price_history" on material_price_history for select using (auth.role() = 'authenticated');

grant select on material_price_history to authenticated;

create or replace function log_material_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.unit_price_internal is not null or new.unit_price_external is not null then
      insert into material_price_history (material_id, unit_price_internal, unit_price_external)
      values (new.id, new.unit_price_internal, new.unit_price_external);
    end if;
  elsif new.unit_price_internal is distinct from old.unit_price_internal
     or new.unit_price_external is distinct from old.unit_price_external then
    insert into material_price_history (material_id, unit_price_internal, unit_price_external, previous_internal, previous_external)
    values (new.id, new.unit_price_internal, new.unit_price_external, old.unit_price_internal, old.unit_price_external);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_log_material_price_change on materials_catalog;
create trigger trg_log_material_price_change after insert or update on materials_catalog
  for each row execute function log_material_price_change();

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

-- ─────────────────────────────────────────────
-- Preferencias de avisos por usuario del panel (2026-12-03)
-- Auditoría 464. Cada persona del equipo elige qué avisos quiere recibir. Se guardan solo los que SILENCIA (`muted`): quien nunca
-- entra a la pantalla sigue recibiendo todo, como hasta hoy. Las funciones de avisos (enviar-push y los dos resúmenes diarios
-- de WhatsApp) leen esta tabla con la service role y se saltan a quien silenció ese aviso.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists notification_preferences (
  email text primary key,
  muted text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint notification_preferences_email_lower check (email = lower(email)),
  constraint notification_preferences_muted_size check (cardinality(muted) <= 20)
);

alter table notification_preferences enable row level security;

drop policy if exists "Cada quien ve sus preferencias de avisos" on notification_preferences;
create policy "Cada quien ve sus preferencias de avisos" on notification_preferences for select
  using (email = lower(auth.email()));

drop policy if exists "Cada quien crea sus preferencias de avisos" on notification_preferences;
create policy "Cada quien crea sus preferencias de avisos" on notification_preferences for insert
  with check (email = lower(auth.email()));

drop policy if exists "Cada quien actualiza sus preferencias de avisos" on notification_preferences;
create policy "Cada quien actualiza sus preferencias de avisos" on notification_preferences for update
  using (email = lower(auth.email())) with check (email = lower(auth.email()));

drop policy if exists "Cada quien borra sus preferencias de avisos" on notification_preferences;
create policy "Cada quien borra sus preferencias de avisos" on notification_preferences for delete
  using (email = lower(auth.email()));

grant select, insert, update, delete on notification_preferences to authenticated;

-- ─────────────────────────────────────────────
-- Operaciones compartidas con otras inmobiliarias o asesores externos (2026-12-03)
-- Auditoría 466. Cuando una venta o renta se cierra a medias con alguien de fuera (ellos traen al comprador o ellos tienen la
-- propiedad), queda registrado con quién, cómo se reparte la comisión, cuánto se le debe y si ya se le pagó. Lo ve y maneja el
-- apartado Reportes (el mismo que las ventas).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists shared_operations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references properties(id) on delete set null,
  property_label text check (property_label is null or char_length(property_label) <= 160),
  partner_name text not null check (char_length(btrim(partner_name)) between 1 and 120),
  partner_contact text check (partner_contact is null or char_length(partner_contact) <= 160),
  role text not null check (role in ('traen_comprador', 'traen_propiedad')),
  partner_pct numeric not null check (partner_pct > 0 and partner_pct <= 100),
  commission_amount numeric check (commission_amount is null or commission_amount >= 0),
  status text not null default 'en_proceso' check (status in ('en_proceso', 'cerrada', 'pagada', 'cancelada')),
  paid_on date,
  note text check (note is null or char_length(note) <= 500),
  created_by text default auth.email(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Una operación pagada lleva su fecha de pago; las demás no.
  constraint shared_operations_paid_has_date check ((status = 'pagada') = (paid_on is not null)),
  -- Pagar o cerrar exige el monto de la comisión: sin él no hay cuánto repartir.
  constraint shared_operations_closed_has_amount check (status not in ('cerrada', 'pagada') or commission_amount is not null),
  -- Debe decir de qué propiedad se trata: una de las nuestras o, si no, una descripción.
  constraint shared_operations_has_property check (property_id is not null or property_label is not null)
);

create index if not exists shared_operations_status_idx on shared_operations (status, created_at desc);
create index if not exists shared_operations_property_idx on shared_operations (property_id);

alter table shared_operations enable row level security;

drop policy if exists "Rol con apartado reportes maneja operaciones compartidas" on shared_operations;
create policy "Rol con apartado reportes maneja operaciones compartidas" on shared_operations for all
  using (has_admin_section('reportes'))
  with check (has_admin_section('reportes'));

grant select, insert, update, delete on shared_operations to authenticated;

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

-- ─────────────────────────────────────────────
-- Rol de solo lectura en las tablas nuevas (2026-12-03)
--
-- Las migraciones 0118 y 0119 (rol de visita de solo lectura) pusieron una política restrictiva de insert/update/delete en
-- TODAS las tablas que existían entonces. Las tablas que se crearon después (de la 0120 a la 0153) no la tienen, y la prueba
-- 09 exige que ninguna se quede sin ella. Este bloque las suma: es el mismo ciclo de 0118, así que también cubre cualquier
-- tabla que falte y no toca las que ya la tienen.
--
-- Igual con las funciones `security definer` que escriben (no pasan por RLS): las que se crearon después de la 0119 reciben el
-- mismo candado «if is_read_only_admin() then raise exception…» como primera instrucción (ver 0119). `arco_buscar` solo lo
-- aplica cuando va a registrar la consulta (la búsqueda sola es lectura).
-- (bloque re-ejecutable: «drop policy if exists» y luego «create policy»)
-- ─────────────────────────────────────────────

do $$
declare
  t record;
begin
  for t in
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
      and (
        select count(*) from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'RESTRICTIVE'
          and p.policyname in ('Solo lectura: no inserta', 'Solo lectura: no modifica', 'Solo lectura: no borra')
      ) <> 3
  loop
    execute format('drop policy if exists "Solo lectura: no inserta" on public.%I', t.name);
    execute format('create policy "Solo lectura: no inserta" on public.%I as restrictive for insert to authenticated with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no modifica" on public.%I', t.name);
    execute format('create policy "Solo lectura: no modifica" on public.%I as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no borra" on public.%I', t.name);
    execute format('create policy "Solo lectura: no borra" on public.%I as restrictive for delete to authenticated using (not (select is_read_only_admin()))', t.name);
  end loop;
end $$;

do $$
declare
  fn record;
  def text;
begin
  for fn in
    select * from (values
      ('arco_buscar', 'p_registrar'),
      ('arco_cancelar', null),
      ('datos_activar', null),
      ('rename_zone', null)
    ) as v(name, only_when)
  loop
    select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = fn.name;
    assert def is not null, 'no existe la función ' || fn.name;

    if def !~ 'is_read_only_admin' then
      def := regexp_replace(
        def,
        E'\n[ \t]*begin[ \t]*\r?\n',
        E'\nbegin\n  if ' || coalesce(fn.only_when || ' and ', '') || E'is_read_only_admin() then raise exception \'Tu rol es de solo lectura\' using errcode = \'42501\'; end if;\n',
        'i'
      );
      assert def ~ 'is_read_only_admin', 'no se pudo poner el candado de solo lectura en ' || fn.name;
      execute def;
    end if;
  end loop;
end $$;

-- ─────────────────────────────────────────────
-- Datos del negocio editables, validados en la base (2026-12-03)
--
-- Auditoría 456: el teléfono, el correo, la dirección, el Facebook y el horario de la oficina se editan en /admin/sitio y se guardan
-- en `site_settings` con la clave `office`. No hace falta tabla nueva (la 0145 ya sirve y su escritura ya exige el apartado `sitio`);
-- esto solo agrega la misma revisión que hace la pantalla, para que una escritura directa a la API tampoco meta un teléfono roto, un
-- enlace «javascript:» en el icono de Facebook o un horario que no es una lista. Cada dato es opcional (lo que falta se queda con el
-- valor de fábrica del sitio); si está, debe ser válido.
-- (bloque re-ejecutable: «drop constraint if exists» y luego «add constraint»)
-- ─────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_office_check;
alter table site_settings add constraint site_settings_office_check check (
  key <> 'office'
  or (
    jsonb_typeof(value) = 'object'
    and (not value ? 'phone' or (value ->> 'phone') ~ '^[0-9]{10}$')
    and (not value ? 'postalCode' or (value ->> 'postalCode') ~ '^[0-9]{5}$')
    -- Vacío (sin página de Facebook) o una dirección https.
    and (not value ? 'facebook' or (value ->> 'facebook') ~ '^(https://[^[:space:]]{1,190})?$')
    and (not value ? 'email' or ((value ->> 'email') ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' and length(value ->> 'email') <= 120))
    and (not value ? 'addressShort' or length(value ->> 'addressShort') between 1 and 100)
    and (not value ? 'streetAddress' or length(value ->> 'streetAddress') between 1 and 140)
    and (not value ? 'days' or jsonb_typeof(value -> 'days') = 'array')
    and (not value ? 'shifts' or jsonb_typeof(value -> 'shifts') = 'array')
  )
);

-- ─────────────────────────────────────────────
-- La operación de venta se llama «venta» y no «compra» (2026-12-03)
--
-- Auditoría 481: `properties.operation_type` guardaba `compra` para las ventas (la 0012 lo había pasado de «venta» a «compra» y la 0013
-- lo dejó así). Desde el punto de vista del cliente que ve la ficha eso es una venta; el nombre viejo confundía al leer la base y los
-- reportes. Esta migración renombra el valor en las tres partes donde vive y deja una compatibilidad TEMPORAL para el momento de la
-- publicación del sitio:
--
--   1. properties.operation_type: 'compra' → 'venta' (restricción nueva y valor de fábrica 'venta').
--   2. property_alerts.criteria y prospectos.search_criteria (jsonb): operation_type 'compra' → 'venta'.
--   3. Disparador de compatibilidad: mientras haya una versión vieja del sitio abierta o sin actualizar, lo que escriba `compra` en una
--      propiedad se guarda como `venta` en lugar de fallar contra la restricción. Se puede quitar con `drop trigger` +
--      `drop function` cuando ya no queden pestañas viejas (basta con unos días).
--
-- ORDEN AL PUBLICAR: primero esta migración, después el sitio (el sitio nuevo ya manda `venta`, que la restricción vieja NO aceptaría)
-- y se vuelve a desplegar la función alertas-propiedades. La coincidencia de alertas del sitio y de la función acepta los dos nombres.
-- (re-ejecutable: ya no habrá filas con 'compra' la segunda vez)
-- ─────────────────────────────────────────────

-- 1. Propiedades. El cambio de `operation_type` no cuenta como «se modificó la propiedad» (no mueve `updated_at`, que alimenta
--    «sin movimiento» y el orden del panel), así que se apaga un momento el disparador que lo estampa.
alter table properties drop constraint if exists properties_operation_type_check;
alter table properties disable trigger trg_properties_touch_updated_at;
update properties set operation_type = 'venta' where operation_type = 'compra';
alter table properties enable trigger trg_properties_touch_updated_at;
alter table properties add constraint properties_operation_type_check check (operation_type in ('venta', 'renta'));
alter table properties alter column operation_type set default 'venta';

-- 2. Criterios guardados (alertas del sitio y «qué busca» del prospecto).
update property_alerts set criteria = jsonb_set(criteria, '{operation_type}', '"venta"') where criteria ->> 'operation_type' = 'compra';
update prospectos set search_criteria = jsonb_set(search_criteria, '{operation_type}', '"venta"') where search_criteria ->> 'operation_type' = 'compra';

-- 3. Compatibilidad temporal con el sitio anterior (ver arriba). Corre antes de la revisión de la restricción.
create or replace function properties_operation_venta_compat()
returns trigger
language plpgsql
as $$
begin
  if new.operation_type = 'compra' then
    new.operation_type := 'venta';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_a_operation_venta on properties;
create trigger trg_properties_a_operation_venta
  before insert or update of operation_type on properties
  for each row execute function properties_operation_venta_compat();

-- ─────────────────────────────────────────────
-- Textos del sitio editables, validados en la base (2026-12-03)
--
-- Auditoría 457: el encabezado del inicio, el bloque de vender, las herramientas, el título y la descripción para Google y la página
-- «Nosotros» se editan en /admin/sitio, en español y en inglés, y se guardan en `site_settings` con la clave `texts`
-- ({ "es": { "hero.title": "…" }, "en": { … } }). No hace falta tabla nueva (la 0145 ya sirve y su escritura ya exige el apartado
-- `sitio`); esto agrega la misma revisión que hace la pantalla para que una escritura directa a la API tampoco guarde un texto que no
-- está en la lista, demasiado largo, que no es texto o que lleve las llaves de i18next (`{{…}}`, `$t(`) con las que se pueden armar
-- textos raros. La lista y los límites son los de src/lib/siteTexts.js.
-- (re-ejecutable: «create or replace» y «drop constraint if exists»)
-- ─────────────────────────────────────────────

create or replace function site_texts_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  limits constant jsonb := jsonb_build_object(
    'hero.title', 120, 'hero.subtitle', 300,
    'home.tools.eyebrow', 60, 'home.tools.title', 120,
    'home.sell.eyebrow', 60, 'home.sell.title', 120, 'home.sell.text', 400, 'home.sell.cta', 60, 'home.sell.ctaSecondary', 60,
    'home.seoTitle', 70, 'home.seoDescription', 200,
    'about.title', 80, 'about.intro', 800, 'about.mission', 600, 'about.vision', 600, 'about.values', 300, 'about.paymentMethodsBody', 500
  );
  lang record;
  item record;
begin
  if jsonb_typeof(p_value) <> 'object' then return false; end if;
  for lang in select key, value from jsonb_each(p_value) loop
    if lang.key not in ('es', 'en') or jsonb_typeof(lang.value) <> 'object' then return false; end if;
    for item in select key, value from jsonb_each(lang.value) loop
      if not limits ? item.key then return false; end if;
      if jsonb_typeof(item.value) <> 'string' then return false; end if;
      if length(item.value #>> '{}') > (limits ->> item.key)::int then return false; end if;
      if (item.value #>> '{}') ~ '(\{\{|\}\}|\$t\()' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table site_settings drop constraint if exists site_settings_texts_check;
alter table site_settings add constraint site_settings_texts_check check (key <> 'texts' or site_texts_valid(value));


-- ─────────────────────────────────────────────
-- Privadas residenciales en desarrollos (2026-12-07)
-- Un desarrollo ahora puede ser una «torre» (edificio de departamentos, como hasta hoy) o una «privada» (fraccionamiento
-- residencial con casas y lotes). Cambia solo cómo se presenta: en una privada cada unidad es un lote con manzana, número,
-- m² de terreno, frente, fondo, orientación, esquina y área verde, y el modelo de casa que lleva (o ninguno: solo terreno).
-- Esos datos van en el mismo `units` jsonb, así que no hace falta otra tabla ni tocar políticas: el rol de solo lectura y la
-- lectura pública de desarrollos publicados siguen igual. Las filas que ya existían quedan como «torre».
-- Una privada puede traer además su plano de lotificación (`site_plan`: la imagen que da la constructora, en el bucket
-- `property-images` bajo `desarrollos/`); la posición de cada lote sobre esa imagen va en el mismo `units` (plan_x, plan_y,
-- en % del ancho y alto), así que tampoco hace falta otra tabla.
-- Cualquier desarrollo (torre o privada) puede traer también su cuota de mantenimiento mensual (`maintenance_fee`, en pesos)
-- y los créditos que acepta (`accepted_credits`: infonavit, fovissste, bancario, cofinavit). La etapa o sección de cada
-- lote («Etapa 1», «Etapa 2») va en el mismo `units` (section).
-- Si este bloque no se ha corrido, el panel sigue guardando torres sin esos datos; una privada, un plano, una cuota o
-- créditos piden correrlo primero.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists kind text not null default 'torre';

alter table developments drop constraint if exists developments_kind_check;
alter table developments add constraint developments_kind_check check (kind in ('torre', 'privada'));

alter table developments add column if not exists site_plan text;

alter table developments add column if not exists maintenance_fee numeric;
alter table developments drop constraint if exists developments_maintenance_fee_check;
alter table developments add constraint developments_maintenance_fee_check check (maintenance_fee is null or maintenance_fee >= 0);

alter table developments add column if not exists accepted_credits text[] not null default '{}';
alter table developments drop constraint if exists developments_accepted_credits_check;
alter table developments add constraint developments_accepted_credits_check
  check (accepted_credits <@ array['infonavit', 'fovissste', 'bancario', 'cofinavit']::text[]);

-- ─────────────────────────────────────────────
-- Formas de pago y apartados de desarrollos (2026-12-08)
-- Dos piezas para vender en preventa:
-- · Formas de pago: cada desarrollo puede traer sus planes (`payment_plans`, jsonb: nombre, % de enganche, número de
--   mensualidades, % en mensualidades y % de descuento; lo demás se paga a la entrega), lo que cuesta apartar una unidad
--   (`reservation_amount`, se abona al enganche) y cuántos días dura el apartado (`reservation_days`). Es información
--   pública, como los precios: el sitio la muestra en la página y en la ficha de cada departamento o lote.
-- · Apartados (`development_holds`): quién apartó qué unidad, cuánto dio y hasta cuándo tiene para dar el enganche. Es una
--   tabla aparte porque `developments` se lee en público y aquí hay nombre y teléfono. Solo quien tiene el apartado
--   Propiedades la ve y la maneja (igual que los desarrollos). A lo mucho un apartado vigente por unidad.
--   Al registrar un apartado la unidad pasa a «apartada»; al concretarlo, a «vendida»; al cancelarlo (liberarlo), vuelve a
--   «disponible». Lo hace la base (trigger), así la disponibilidad que ve el público nunca queda desfasada del apartado.
--   Entra a los derechos ARCO igual que los apartados de propiedades: al cancelar se anonimiza.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists payment_plans jsonb not null default '[]'::jsonb;
alter table developments drop constraint if exists developments_payment_plans_check;
alter table developments add constraint developments_payment_plans_check
  check (jsonb_typeof(payment_plans) = 'array' and jsonb_array_length(payment_plans) <= 5);

alter table developments add column if not exists reservation_amount numeric;
alter table developments drop constraint if exists developments_reservation_amount_check;
alter table developments add constraint developments_reservation_amount_check check (reservation_amount is null or reservation_amount >= 0);

alter table developments add column if not exists reservation_days integer;
alter table developments drop constraint if exists developments_reservation_days_check;
alter table developments add constraint developments_reservation_days_check check (reservation_days is null or reservation_days between 1 and 90);

create table if not exists development_holds (
  id uuid primary key default gen_random_uuid(),
  development_id uuid not null references developments(id) on delete cascade,
  unit_number text not null check (char_length(btrim(unit_number)) between 1 and 40),
  advisor_id uuid references advisors(id) on delete set null default my_advisor_id(),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  buyer_phone text check (buyer_phone is null or char_length(buyer_phone) <= 30),
  amount numeric not null check (amount >= 0),
  due_date date not null,
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'vigente' check (status in ('vigente', 'concretado', 'cancelado')),
  created_by text default auth.email(),
  created_at timestamptz not null default now()
);

create index if not exists idx_development_holds_development on development_holds(development_id, created_at desc);
create index if not exists idx_development_holds_due on development_holds(due_date) where status = 'vigente';
create unique index if not exists uniq_development_holds_vigente on development_holds(development_id, unit_number) where status = 'vigente';

alter table development_holds enable row level security;

drop policy if exists "Rol con apartado propiedades maneja development_holds" on development_holds;
create policy "Rol con apartado propiedades maneja development_holds" on development_holds for all
  using (has_admin_section('propiedades'))
  with check (has_admin_section('propiedades'));

-- El rol de visita (solo lectura) no escribe aquí: mismas políticas restrictivas que el resto de las tablas (0118, 0154).
drop policy if exists "Solo lectura: no inserta" on development_holds;
create policy "Solo lectura: no inserta" on development_holds as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on development_holds;
create policy "Solo lectura: no modifica" on development_holds as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on development_holds;
create policy "Solo lectura: no borra" on development_holds as restrictive for delete to authenticated using (not (select is_read_only_admin()));

revoke all on development_holds from anon;
grant select, insert, update, delete on development_holds to authenticated;

-- Un apartado solo se registra para una unidad que existe en el desarrollo y que no está vendida.
create or replace function development_hold_check_unit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  unit_status text;
begin
  select u ->> 'status' into unit_status
  from developments d, jsonb_array_elements(d.units) as u
  where d.id = new.development_id and u ->> 'number' = new.unit_number
  limit 1;
  if unit_status is null then
    raise exception 'La unidad % no existe en este desarrollo', new.unit_number using errcode = '23503';
  end if;
  if unit_status = 'vendida' then
    raise exception 'La unidad % ya está vendida', new.unit_number using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists development_holds_check_unit on development_holds;
create trigger development_holds_check_unit before insert on development_holds
  for each row execute function development_hold_check_unit();

-- El estatus de la unidad sigue al apartado: nuevo → «apartada» (si estaba disponible); concretado → «vendida»;
-- cancelado → «disponible» (si seguía apartada). Corre con los permisos de quien registra el apartado (sin security definer).
create or replace function development_hold_unit_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  from_status text;
  next_status text;
begin
  if tg_op = 'INSERT' and new.status = 'vigente' then
    from_status := 'disponible';
    next_status := 'apartada';
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'concretado' then
      next_status := 'vendida';
    elsif new.status = 'cancelado' then
      from_status := 'apartada';
      next_status := 'disponible';
    end if;
  end if;

  if next_status is not null then
    update developments d
    set units = (
          select coalesce(jsonb_agg(
            case
              when e.u ->> 'number' = new.unit_number and (from_status is null or e.u ->> 'status' = from_status)
                then jsonb_set(e.u, '{status}', to_jsonb(next_status))
              else e.u
            end
            order by e.ord), '[]'::jsonb)
          from jsonb_array_elements(d.units) with ordinality as e(u, ord)
        ),
        updated_at = now()
    where d.id = new.development_id;
  end if;
  return new;
end;
$$;

drop trigger if exists development_holds_unit_status on development_holds;
create trigger development_holds_unit_status after insert or update of status on development_holds
  for each row execute function development_hold_unit_status();

-- Derechos ARCO: los apartados de desarrollos se buscan por teléfono y al cancelar se anonimizan (como los de propiedades).
create or replace function arco_sources()
returns table (tbl text, ecol text, pcol text, act text, scrub text)
language sql
immutable
as $$
  select * from (values
    ('agenda_citas',      'contact_email', 'contact_phone', 'scrub',    'contact_name = null, contact_phone = null, contact_email = null'),
    ('property_visits',   null,            'prospect_phone', 'scrub',   'prospect_name = null, prospect_phone = null'),
    ('property_holds',    null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('development_holds', null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('contact_messages',  'email',         'phone',         'delete',   null),
    ('prospectos',        'email',         'phone',         'delete',   null),
    ('property_alerts',   'email',         'phone',         'delete',   null),
    ('clients',           'email',         'phone',         'retain',   null)
  ) as s(tbl, ecol, pcol, act, scrub)
$$;

revoke execute on function arco_sources() from public, anon, authenticated;


-- ─────────────────────────────────────────────
-- Contraseña del portal solo con permiso y domicilio por partes desde el registro (2026-12-14)
--
-- 1. La contraseña del portal de crédito del cliente (INFONAVIT/FOVISSSTE/banco) ya se guardaba cifrada (0074), pero
--    cualquiera con el apartado «clientes» la recibía en claro, y además de TODOS los clientes a la vez: la lista de Clientes
--    leía `clients_decrypted`, que la descifraba en cada fila. Ahora:
--    · Ver una contraseña es un permiso aparte: el apartado «contrasenas_portal» (se da por rol en /admin/roles; de entrada
--      solo lo tiene el rol «admin»). El rol de solo lectura nunca las ve.
--    · `clients_decrypted` ya NO trae la contraseña (el nombre se queda para no romper la app desplegada): trae
--      `tiene_contrasena_portal` (sí/no). Para verla, la pantalla llama a client_portal_password(id), una por una, y cada
--      consulta queda en client_portal_password_views (quién y cuándo; solo lo ve quien tiene «roles»).
--    · `perfilamientos_comprador_decrypted` sigue descifrando, pero solo para quien tenga el permiso; los demás reciben null.
--    · Guardar una contraseña nueva NO necesita el permiso (el asesor la captura del cliente): es de solo escritura.
--    · Como la pantalla ya no recibe la contraseña, guardar con `contrasena_portal = null` CONSERVA la que había (si no, cada
--      vez que alguien sin permiso guardara el cliente o el perfilamiento la borraría). Para borrarla a propósito se guarda
--      una cadena vacía ('').
-- 2. `clients_decrypted` no traía `tags` ni `purchase_date` (0139): al editar un cliente se perdían sus etiquetas y su fecha
--    de compra. Ahora trae todas las columnas de `clients` menos la contraseña (supabase/testdb/tests/46_… lo vigila).
-- 3. El enlace de registro (client_intake_submit, 0116) acepta el domicilio por partes (calle y número, colonia, municipio,
--    estado, C.P. y teléfono de casa: las mismas columnas `dh_*` de la Solicitud de avalúo/crédito) además del domicilio de
--    una línea.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

-- ── 1. Quién puede ver la contraseña ──
-- El administrador la sigue viendo; a cualquier otro rol se le da desde /admin/roles.
update admin_roles
set sections = array_append(sections, 'contrasenas_portal')
where slug = 'admin' and not ('contrasenas_portal' = any(sections));

create or replace function can_view_portal_passwords()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select has_admin_section('clientes') and has_admin_section('contrasenas_portal') and not is_read_only_admin();
$$;
revoke all on function can_view_portal_passwords() from public, anon;
grant execute on function can_view_portal_passwords() to authenticated;

-- Descifra solo para quien tiene el permiso; a los demás les regresa null (antes lanzaba un error, y quien tenía «clientes»
-- siempre la veía). La usan la vista del perfilamiento y client_portal_password.
create or replace function _decrypt_portal_password(value text)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  key text;
begin
  if value is null or value = '' then
    return null;
  end if;
  if not can_view_portal_passwords() then
    return null;
  end if;
  if left(value, 6) <> 'encv1:' then
    return value; -- fila que aún no se migró (no debería pasar después de 0074)
  end if;
  key := _portal_password_key();
  if key is null then
    raise exception 'portal_password_key no está configurada en Vault — ver instrucciones en schema.sql';
  end if;
  return pgp_sym_decrypt(decode(substring(value from 7), 'base64'), key);
end;
$$;
revoke all on function _decrypt_portal_password(text) from public, anon;
grant execute on function _decrypt_portal_password(text) to authenticated;

-- Al guardar: null = «no la toques» (la pantalla ya no la recibe), '' = bórrala, cualquier otro texto = la nueva (se cifra).
create or replace function _encrypt_portal_password_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.contrasena_portal is null then
    new.contrasena_portal := old.contrasena_portal;
    return new;
  end if;
  new.contrasena_portal := _encrypt_portal_password(new.contrasena_portal); -- '' → null
  return new;
end;
$$;
revoke all on function _encrypt_portal_password_trigger() from public, anon, authenticated;

-- Quién vio qué contraseña y cuándo.
create table if not exists client_portal_password_views (
  id bigint generated always as identity primary key,
  client_id uuid references clients(id) on delete cascade,
  viewed_by text,
  viewed_at timestamptz not null default now()
);
create index if not exists idx_client_portal_password_views_client on client_portal_password_views(client_id, viewed_at desc);

alter table client_portal_password_views enable row level security;

drop policy if exists "Roles con apartado roles ven quién consultó contraseñas" on client_portal_password_views;
create policy "Roles con apartado roles ven quién consultó contraseñas" on client_portal_password_views for select
  using (has_admin_section('roles'));

-- Nadie escribe directo: solo client_portal_password (abajo). Igual lleva las 3 políticas de solo lectura (0118).
revoke insert, update, delete, truncate on client_portal_password_views from anon, authenticated;
drop policy if exists "Solo lectura: no inserta" on client_portal_password_views;
create policy "Solo lectura: no inserta" on client_portal_password_views as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_portal_password_views;
create policy "Solo lectura: no modifica" on client_portal_password_views as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_portal_password_views;
create policy "Solo lectura: no borra" on client_portal_password_views as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- La contraseña de UN cliente, en claro, para quien tiene el permiso (y queda registrado). Sin contraseña guardada → null.
create or replace function client_portal_password(p_client_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  stored text;
begin
  if is_read_only_admin() then
    raise exception 'Tu rol es de solo lectura' using errcode = '42501';
  end if;
  if not can_view_portal_passwords() then
    raise exception 'Tu rol no tiene permiso para ver las contraseñas del portal de los clientes' using errcode = '42501';
  end if;
  select contrasena_portal into stored from clients where id = p_client_id;
  if stored is null then
    return null;
  end if;
  insert into client_portal_password_views (client_id, viewed_by) values (p_client_id, auth.email());
  return _decrypt_portal_password(stored);
end;
$$;
revoke all on function client_portal_password(uuid) from public, anon;
grant execute on function client_portal_password(uuid) to authenticated;

-- La vista que lee la app: todas las columnas de `clients` menos la contraseña, más si tiene una guardada. `drop` porque
-- `create or replace view` no deja quitar columnas. Si se agrega una columna a `clients`, agrégala aquí también (la prueba
-- 46 de supabase/testdb falla si falta). Va sin `profile` (el jsonb de 0005): la tabla de producción es anterior a 0005 y
-- no la tiene, y la app nunca la ha leído de aquí.
drop view if exists clients_decrypted;
create view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, (contrasena_portal is not null) as tiene_contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa, financiamiento,
  fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
  dh_apellido_paterno, dh_apellido_materno, dh_nombres, dh_curp, dh_rfc,
  dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal,
  dh_telefono_casa, dh_telefono_trabajo, dh_telefono_celular,
  tags, purchase_date
from clients;
grant select on clients_decrypted to authenticated;

-- ── 3. Enlace de registro: domicilio por partes ──
-- Igual que en 0116, más las columnas del domicilio por partes (en mayúsculas, como las pide el formato INFONAVIT). Si el
-- formulario no manda el domicilio de una línea, se arma con las partes.
create or replace function client_intake_submit(p_token text, p_data jsonb, p_consent_version text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  l client_intake_links;
  d jsonb := coalesce(p_data, '{}'::jsonb);
  nm text := left(btrim(coalesce(d ->> 'name', '')), 120);
  ph text := left(btrim(coalesce(d ->> 'phone', '')), 30);
  em text := lower(left(btrim(coalesce(d ->> 'email', '')), 160));
  bd_text text := btrim(coalesce(d ->> 'fecha_nacimiento', ''));
  bd date;
  civil text := btrim(coalesce(d ->> 'estado_civil', ''));
  v_rfc text := upper(btrim(coalesce(d ->> 'rfc', '')));
  v_curp text := upper(btrim(coalesce(d ->> 'curp', '')));
  v_calle text := upper(left(btrim(coalesce(d ->> 'dh_calle_numero', '')), 160));
  v_colonia text := upper(left(btrim(coalesce(d ->> 'dh_colonia', '')), 120));
  v_municipio text := upper(left(btrim(coalesce(d ->> 'dh_municipio', '')), 120));
  v_estado text := upper(left(btrim(coalesce(d ->> 'dh_estado', '')), 60));
  v_cp text := left(regexp_replace(coalesce(d ->> 'dh_codigo_postal', ''), '\D', '', 'g'), 5);
  v_tel_casa text := left(btrim(coalesce(d ->> 'dh_telefono_casa', '')), 30);
  v_domicilio text := left(btrim(coalesce(d ->> 'domicilio', '')), 300);
  buyer boolean;
  seller boolean;
  new_id uuid;
  headers json;
  ip text;
  agent text;
begin
  perform enforce_public_rate_limit('client_intake', 10, 100);

  select * into l from client_intake_links where token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('ok', false, 'error', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('ok', false, 'error', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('ok', false, 'error', 'expirado'); end if;

  if coalesce(btrim(p_consent_version), '') = '' then return jsonb_build_object('ok', false, 'error', 'consent_required'); end if;
  if char_length(nm) < 3 then return jsonb_build_object('ok', false, 'error', 'name_required'); end if;
  if char_length(regexp_replace(ph, '\D', '', 'g')) < 10 then return jsonb_build_object('ok', false, 'error', 'phone_invalid'); end if;
  if em <> '' and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'error', 'email_invalid'); end if;
  if v_rfc <> '' and v_rfc !~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' then return jsonb_build_object('ok', false, 'error', 'rfc_invalid'); end if;
  if v_curp <> '' and v_curp !~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$' then return jsonb_build_object('ok', false, 'error', 'curp_invalid'); end if;
  if civil <> '' and civil not in ('Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre') then return jsonb_build_object('ok', false, 'error', 'civil_invalid'); end if;
  if bd_text <> '' then
    begin
      bd := bd_text::date;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'date_invalid');
    end;
    if bd > current_date or bd < date '1900-01-01' then return jsonb_build_object('ok', false, 'error', 'date_invalid'); end if;
  end if;

  if v_domicilio = '' then
    v_domicilio := left(array_to_string(array_remove(array[
      nullif(v_calle, ''), nullif(v_colonia, ''), nullif(v_municipio, ''), nullif(v_estado, ''),
      case when v_cp <> '' then 'C.P. ' || v_cp end
    ], null), ', '), 300);
  end if;

  buyer := l.type <> 'vendedor';
  seller := l.type <> 'comprador';

  insert into clients (
    name, type, email, phone, notes, active,
    fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
    dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal, dh_telefono_casa,
    nss, razon_social, registro_patronal, tel_empresa,
    referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
    referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
    numero_credito
  ) values (
    nm, l.type, nullif(em, ''), ph,
    'Datos capturados por el cliente desde el enlace de registro' || case when l.label is null then '.' else ' («' || l.label || '»).' end,
    true,
    bd, nullif(civil, ''),
    nullif(v_domicilio, ''),
    nullif(v_rfc, ''), nullif(v_curp, ''),
    nullif(left(btrim(coalesce(d ->> 'identificacion_oficial', '')), 60), ''),
    nullif(v_calle, ''), nullif(v_colonia, ''), nullif(v_municipio, ''), nullif(v_estado, ''), nullif(v_cp, ''), nullif(v_tel_casa, ''),
    case when buyer then nullif(left(btrim(coalesce(d ->> 'nss', '')), 20), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'razon_social', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'registro_patronal', '')), 40), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'tel_empresa', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_nombre', '')), 120), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_telefono', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_correo', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_direccion', '')), 300), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_nombre', '')), 120), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_telefono', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_correo', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_direccion', '')), 300), '') end,
    case when seller then nullif(left(btrim(coalesce(d ->> 'numero_credito', '')), 40), '') end
  ) returning id into new_id;

  update client_intake_links set submitted_at = now(), client_id = new_id where id = l.id;

  headers := nullif(current_setting('request.headers', true), '')::json;
  ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');
  agent := left(coalesce(headers ->> 'user-agent', ''), 300);
  insert into privacy_consents (client_id, intake_link_id, consent_version, accepted_ip, accepted_agent)
  values (new_id, l.id, p_consent_version, ip, agent);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function client_intake_submit(text, jsonb, text) from public;
grant execute on function client_intake_submit(text, jsonb, text) to anon, authenticated;

-- Que PostgREST vea la vista y las funciones nuevas sin esperar.
notify pgrst, 'reload schema';


-- ─────────────────────────────────────────────
-- Locales comerciales con apartado propio (2026-12-18)
-- Los locales comerciales (tipo `local_comercial`) ya no se listan en /propiedades junto con casas y departamentos:
-- tienen su propio apartado público, /locales-comerciales (como /terrenos y /naves-industriales). El apartado filtra por
-- `properties.type = 'local_comercial'`, así que los locales ya publicados pasan solos, sin tocarlos.
-- 1. El tipo se asegura en el catálogo (si alguien lo había borrado o el proyecto es nuevo).
-- 2. Por si algún local se dio de alta con otra clave parecida (p. ej. «Locales» → `locales`), se pasa a
--    `local_comercial` y esa clave, ya sin propiedades, se quita del catálogo para que no quede un tipo duplicado vacío.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

insert into property_types (key, label) values ('local_comercial', 'Local Comercial')
on conflict (key) do nothing;

update properties set type = 'local_comercial'
where type in ('local', 'locales', 'locales_comerciales', 'local_comerciales', 'localcomercial');

delete from property_types pt
where pt.key in ('local', 'locales', 'locales_comerciales', 'local_comerciales', 'localcomercial')
  and not exists (select 1 from properties p where p.type = pt.key);

-- ─────────────────────────────────────────────
-- Zonas por colonia: Francisco I. Madero (Chávez), San Pedro y Matamoros (2026-12-21)
-- Igual que la 0084 (Torreón, Gómez Palacio y Lerdo): una fila en `zones` por cada colonia, fraccionamiento, ejido y ranchería
-- de los tres municipios de Coahuila, con nombre "<Ciudad> - <Colonia>", más la zona de ciudad sola ("Matamoros",
-- "Francisco I. Madero", "San Pedro") para propiedades sin colonia precisa. Francisco I. Madero es la cabecera que en la
-- región se conoce como Chávez.
--
-- La lista sale completa del catálogo de códigos postales de SEPOMEX (municipios 05009, 05017 y 05033), sin oficinas ni
-- "grandes usuarios". Las ampliaciones van como "Ampliación <Colonia>". Cuando una colonia de la ciudad y un ejido se llaman
-- igual, el ejido lleva "(Ejido)" o "(Ranchería)" para no confundirlos.
--
-- Los precios por m² de construcción y de terreno son un ESTIMADO de mercado por tipo de zona (centro / residencial /
-- fraccionamiento / colonia / parque industrial / ejido-ranchería), a partir de anuncios públicos (Inmuebles24, Vivanuncios,
-- Propiedades.com, Mercado Libre) — NO son un avalúo catastral colonia por colonia. Se editan cuando se quiera en /admin/zonas.
--
-- ON CONFLICT DO NOTHING: si se vuelve a correr, o si alguna ya se había agregado a mano con el mismo nombre, no duplica ni
-- pisa el precio capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- 690 filas
insert into zones (name, price_per_m2, land_price_per_m2) values
  -- Matamoros
  ('Matamoros', 6000, 1000),
  ('Matamoros - Matamoros de La Laguna Centro', 8000, 2000),
  ('Matamoros - Portal del Sol', 9500, 2200),
  ('Matamoros - Residencial Lumbavalca', 9500, 2200),
  ('Matamoros - Residencial Punta Laguna', 9500, 2200),
  ('Matamoros - Rincón del Valle', 9500, 2200),
  ('Matamoros - Villas Santa Cecilia', 9500, 2200),
  ('Matamoros - Ladrillera', 7500, 1500),
  ('Matamoros - Las Carolinas', 7500, 1500),
  ('Matamoros - 21 de Marzo', 6000, 1000),
  ('Matamoros - 29 de Junio', 6000, 1000),
  ('Matamoros - Ampliación 29 de Junio', 6000, 1000),
  ('Matamoros - Ampliación Carolinas', 6000, 1000),
  ('Matamoros - Ampliación José Santos Valdez', 6000, 1000),
  ('Matamoros - Ampliación Matamoros', 6000, 1000),
  ('Matamoros - Andalucía', 6000, 1000),
  ('Matamoros - Aureliano Barajas', 6000, 1000),
  ('Matamoros - Año de Juárez', 6000, 1000),
  ('Matamoros - Baltazar Agüero', 6000, 1000),
  ('Matamoros - Benito Juárez', 6000, 1000),
  ('Matamoros - Ejidal', 6000, 1000),
  ('Matamoros - Ejidal y Deportiva', 6000, 1000),
  ('Matamoros - El Chalet', 6000, 1000),
  ('Matamoros - Emiliano Zapata', 6000, 1000),
  ('Matamoros - Enrique Martínez y Martínez', 6000, 1000),
  ('Matamoros - Eulalio Gutiérrez Treviño', 6000, 1000),
  ('Matamoros - Ex-Hacienda Los Angeles', 6000, 1000),
  ('Matamoros - Ferrocarril', 6000, 1000),
  ('Matamoros - Francisco I Madero', 6000, 1000),
  ('Matamoros - Francisco Villa', 6000, 1000),
  ('Matamoros - Galeme', 6000, 1000),
  ('Matamoros - Hortaliza', 6000, 1000),
  ('Matamoros - Ignacio Zaragoza', 6000, 1000),
  ('Matamoros - Independencia', 6000, 1000),
  ('Matamoros - Jacinto Argumedo', 6000, 1000),
  ('Matamoros - Jardines de Oriente', 6000, 1000),
  ('Matamoros - Jesús Aguilera Luna', 6000, 1000),
  ('Matamoros - Jesús Ríos Rueda I', 6000, 1000),
  ('Matamoros - Jesús Ríos Rueda II', 6000, 1000),
  ('Matamoros - José Ayup Tedy', 6000, 1000),
  ('Matamoros - José Lopez Portillo', 6000, 1000),
  ('Matamoros - José Santos Valdez', 6000, 1000),
  ('Matamoros - José T Luna', 6000, 1000),
  ('Matamoros - Las Fuentes', 6000, 1000),
  ('Matamoros - Las Nogaleras', 6000, 1000),
  ('Matamoros - Luis Donaldo Colosio', 6000, 1000),
  ('Matamoros - Lázaro Cárdenas', 6000, 1000),
  ('Matamoros - Manuel Muñoz Olivares', 6000, 1000),
  ('Matamoros - Maravillas', 6000, 1000),
  ('Matamoros - Mariano Matamoros', 6000, 1000),
  ('Matamoros - Miguel Hidalgo', 6000, 1000),
  ('Matamoros - Monte Calvario', 6000, 1000),
  ('Matamoros - Nogal', 6000, 1000),
  ('Matamoros - Obrera', 6000, 1000),
  ('Matamoros - Oscar González', 6000, 1000),
  ('Matamoros - Rosa Rodriguez de Ordaz', 6000, 1000),
  ('Matamoros - Rosalinda Ramírez Esquivel', 6000, 1000),
  ('Matamoros - San Miguel', 6000, 1000),
  ('Matamoros - Santa Mónica', 6000, 1000),
  ('Matamoros - Santo Tomas', 6000, 1000),
  ('Matamoros - Sector 3 Ejidal', 6000, 1000),
  ('Matamoros - Valle Hermoso', 6000, 1000),
  ('Matamoros - Vega de Marrufo', 6000, 1000),
  ('Matamoros - Zaragoza', 6000, 1000),
  ('Matamoros - Albia [Granja]', 3200, 350),
  ('Matamoros - Aldali (La Aurora)', 3200, 350),
  ('Matamoros - Andalucía (Ejido)', 3200, 350),
  ('Matamoros - Asturias', 3200, 350),
  ('Matamoros - Atalaya', 3200, 350),
  ('Matamoros - Benavides (Morelos Uno)', 3200, 350),
  ('Matamoros - Benito Juárez (Ejido)', 3200, 350),
  ('Matamoros - Bozanes', 3200, 350),
  ('Matamoros - Báscula la Sandillita', 3200, 350),
  ('Matamoros - Campo Espiguero del Cuate', 3200, 350),
  ('Matamoros - Cannán', 3200, 350),
  ('Matamoros - Carolinas Uno', 3200, 350),
  ('Matamoros - Compuertas', 3200, 350),
  ('Matamoros - Congregación Sacrificio (El Dólar)', 3200, 350),
  ('Matamoros - Corea', 3200, 350),
  ('Matamoros - Corona', 3200, 350),
  ('Matamoros - Doña Margarita (Monclova) [Establo]', 3200, 350),
  ('Matamoros - El Arenal', 3200, 350),
  ('Matamoros - El Bastan', 3200, 350),
  ('Matamoros - El Cambio', 3200, 350),
  ('Matamoros - El Cariño', 3200, 350),
  ('Matamoros - El Carmen', 3200, 350),
  ('Matamoros - El Cinco', 3200, 350),
  ('Matamoros - El Consuelo', 3200, 350),
  ('Matamoros - El Consuelo [Establo]', 3200, 350),
  ('Matamoros - El Coyote', 3200, 350),
  ('Matamoros - El Cuatro (Valladolid Norte)', 3200, 350),
  ('Matamoros - El Cuije', 3200, 350),
  ('Matamoros - El Dólar', 3200, 350),
  ('Matamoros - El Estanque (Sector Cuatro Andalucía)', 3200, 350),
  ('Matamoros - El Fuerte', 3200, 350),
  ('Matamoros - El Fénix [Establo]', 3200, 350),
  ('Matamoros - El Loco', 3200, 350),
  ('Matamoros - El Milagro de Fresneo', 3200, 350),
  ('Matamoros - El Olivo', 3200, 350),
  ('Matamoros - El Pacífico', 3200, 350),
  ('Matamoros - El Parreño', 3200, 350),
  ('Matamoros - El Pilar', 3200, 350),
  ('Matamoros - El Pilar (Vigo)', 3200, 350),
  ('Matamoros - El Refugio', 3200, 350),
  ('Matamoros - El Rocío [Granja]', 3200, 350),
  ('Matamoros - El Sacrificio', 3200, 350),
  ('Matamoros - El Tejabán', 3200, 350),
  ('Matamoros - Elena (Baracaldo)', 3200, 350),
  ('Matamoros - Entronque Congregación Hidalgo', 3200, 350),
  ('Matamoros - Escuadrón Doscientos Uno', 3200, 350),
  ('Matamoros - Filipinas', 3200, 350),
  ('Matamoros - Filipinas (Lampacitos)', 3200, 350),
  ('Matamoros - Fresno del Sur (El Fresno)', 3200, 350),
  ('Matamoros - Gracielas A', 3200, 350),
  ('Matamoros - Granada', 3200, 350),
  ('Matamoros - Granada Dos', 3200, 350),
  ('Matamoros - Granada Noria Setecientos Sesenta y Siete', 3200, 350),
  ('Matamoros - Granada Número Cuatro [Sociedad de Producción]', 3200, 350),
  ('Matamoros - Guadalupe [Establo]', 3200, 350),
  ('Matamoros - Guadalupe Victoria', 3200, 350),
  ('Matamoros - Hidalgo', 3200, 350),
  ('Matamoros - Hormiguero', 3200, 350),
  ('Matamoros - Ignacio Zaragoza (La Crisis)', 3200, 350),
  ('Matamoros - Irlanda', 3200, 350),
  ('Matamoros - La Azufrera', 3200, 350),
  ('Matamoros - La Batalla', 3200, 350),
  ('Matamoros - La Enramada', 3200, 350),
  ('Matamoros - La Escondida', 3200, 350),
  ('Matamoros - La Esperanza', 3200, 350),
  ('Matamoros - La Flor de Mayo y la Barca', 3200, 350),
  ('Matamoros - La Fortuna', 3200, 350),
  ('Matamoros - La Garcita', 3200, 350),
  ('Matamoros - La Garcita [Granja]', 3200, 350),
  ('Matamoros - La Gavia', 3200, 350),
  ('Matamoros - La Grulla', 3200, 350),
  ('Matamoros - La Libertad', 3200, 350),
  ('Matamoros - La Luz', 3200, 350),
  ('Matamoros - La Noria Número Cuatro', 3200, 350),
  ('Matamoros - La Noria Tres', 3200, 350),
  ('Matamoros - La Palma', 3200, 350),
  ('Matamoros - La Pola', 3200, 350),
  ('Matamoros - La Rosalera [Establo]', 3200, 350),
  ('Matamoros - Las Enramadas', 3200, 350),
  ('Matamoros - Las Margaritas', 3200, 350),
  ('Matamoros - Las Palmas', 3200, 350),
  ('Matamoros - Las Palomas', 3200, 350),
  ('Matamoros - Los Alfredos', 3200, 350),
  ('Matamoros - Los Morales [Establo]', 3200, 350),
  ('Matamoros - Los Olivos', 3200, 350),
  ('Matamoros - Los Ángeles', 3200, 350),
  ('Matamoros - Manantial', 3200, 350),
  ('Matamoros - Mapulas', 3200, 350),
  ('Matamoros - Maravillas (Ejido)', 3200, 350),
  ('Matamoros - Maravillas [Establo]', 3200, 350),
  ('Matamoros - Matamoros Seis A (La Niña)', 3200, 350),
  ('Matamoros - Monte Alegre', 3200, 350),
  ('Matamoros - Monte Alegre [Establo]', 3200, 350),
  ('Matamoros - Monte Carlo', 3200, 350),
  ('Matamoros - Montolleras', 3200, 350),
  ('Matamoros - Morelos Dos (Bilbao)', 3200, 350),
  ('Matamoros - Nidia Edith', 3200, 350),
  ('Matamoros - Noacan', 3200, 350),
  ('Matamoros - Noacan (No que No)', 3200, 350),
  ('Matamoros - Noria del Ejido Compuertas', 3200, 350),
  ('Matamoros - Noria Número Dos del Ejido Buen Abrigo (La Selva)', 3200, 350),
  ('Matamoros - Nueva Soledad', 3200, 350),
  ('Matamoros - Nuevo Mieleras (La Tres)', 3200, 350),
  ('Matamoros - Otto el Cambio', 3200, 350),
  ('Matamoros - Petronilas', 3200, 350),
  ('Matamoros - Puerto el Perico', 3200, 350),
  ('Matamoros - Purísima', 3200, 350),
  ('Matamoros - Rancho de Afuera', 3200, 350),
  ('Matamoros - Redención Agraria', 3200, 350),
  ('Matamoros - Residencial 21', 3200, 350),
  ('Matamoros - San Antonio del Alto', 3200, 350),
  ('Matamoros - San Antonio del Coyote', 3200, 350),
  ('Matamoros - San Felipe Aguanaval', 3200, 350),
  ('Matamoros - San Francisco Aguanaval', 3200, 350),
  ('Matamoros - San Gerardo [Granja]', 3200, 350),
  ('Matamoros - San Isidro', 3200, 350),
  ('Matamoros - San José de los Emilianos', 3200, 350),
  ('Matamoros - San Julián', 3200, 350),
  ('Matamoros - San Pablo Guelatao', 3200, 350),
  ('Matamoros - Santa Ana del Pilar', 3200, 350),
  ('Matamoros - Santa Anita [Granja]', 3200, 350),
  ('Matamoros - Santa Brígida', 3200, 350),
  ('Matamoros - Santa Cecilia', 3200, 350),
  ('Matamoros - Santo Niño Aguanaval', 3200, 350),
  ('Matamoros - Solima', 3200, 350),
  ('Matamoros - Solima Dos [Grupo de Responsabilidad Solidaria]', 3200, 350),
  ('Matamoros - Solís', 3200, 350),
  ('Matamoros - Tierra Blanca', 3200, 350),
  ('Matamoros - Torazo', 3200, 350),
  ('Matamoros - Torreón [Granja]', 3200, 350),
  ('Matamoros - Unión del Barrial', 3200, 350),
  ('Matamoros - Veinte de Noviembre', 3200, 350),
  ('Matamoros - Veintiuno de Marzo (La Reforma)', 3200, 350),
  ('Matamoros - Vicente Guerrero', 3200, 350),
  ('Matamoros - Vizcaya', 3200, 350),
  -- Francisco I. Madero
  ('Francisco I. Madero', 5200, 800),
  ('Francisco I. Madero - Francisco I. Madero Centro', 7000, 1800),
  ('Francisco I. Madero - Cerrada San Alberto', 8000, 1600),
  ('Francisco I. Madero - Las Gabrielas', 8000, 1600),
  ('Francisco I. Madero - Residencial Paraíso', 8000, 1600),
  ('Francisco I. Madero - 5 de Abril', 6500, 1200),
  ('Francisco I. Madero - Madero', 6500, 1200),
  ('Francisco I. Madero - Madero III', 6500, 1200),
  ('Francisco I. Madero - Pueblo Nuevo', 6500, 1200),
  ('Francisco I. Madero - San Alberto', 6500, 1200),
  ('Francisco I. Madero - San Francisco', 6500, 1200),
  ('Francisco I. Madero - Solidaridad', 6500, 1200),
  ('Francisco I. Madero - 2 de Marzo', 5200, 800),
  ('Francisco I. Madero - 7 de Abril', 5200, 800),
  ('Francisco I. Madero - 8 de Abril', 5200, 800),
  ('Francisco I. Madero - Ampliación Las Vegas', 5200, 800),
  ('Francisco I. Madero - Ampliación Nuevo Jaboncillo', 5200, 800),
  ('Francisco I. Madero - Benito Juárez', 5200, 800),
  ('Francisco I. Madero - Corralitos', 5200, 800),
  ('Francisco I. Madero - Fresno del Norte', 5200, 800),
  ('Francisco I. Madero - Gonzalo Chávez', 5200, 800),
  ('Francisco I. Madero - Gustavo Díaz Ordaz', 5200, 800),
  ('Francisco I. Madero - Insurgentes', 5200, 800),
  ('Francisco I. Madero - Isaura Chávez de Montemayor', 5200, 800),
  ('Francisco I. Madero - Las Brisas', 5200, 800),
  ('Francisco I. Madero - Las Vegas', 5200, 800),
  ('Francisco I. Madero - Madero II', 5200, 800),
  ('Francisco I. Madero - Montemayor', 5200, 800),
  ('Francisco I. Madero - Nuevo Jaboncillo', 5200, 800),
  ('Francisco I. Madero - Nuevo Linares', 5200, 800),
  ('Francisco I. Madero - Nuevo Madero', 5200, 800),
  ('Francisco I. Madero - Obrera', 5200, 800),
  ('Francisco I. Madero - Sector Seis', 5200, 800),
  ('Francisco I. Madero - Sector Siete', 5200, 800),
  ('Francisco I. Madero - Torres del PRI', 5200, 800),
  ('Francisco I. Madero - Zaragoza', 5200, 800),
  ('Francisco I. Madero - 3 Marías (Carril Francisco I. Madero) [Granja]', 2800, 300),
  ('Francisco I. Madero - Alamito', 2800, 300),
  ('Francisco I. Madero - Alamito (Ignacio Martínez Tricio)', 2800, 300),
  ('Francisco I. Madero - Alberto Ibarra Moreno', 2800, 300),
  ('Francisco I. Madero - Alejandro', 2800, 300),
  ('Francisco I. Madero - Alonso Tegui', 2800, 300),
  ('Francisco I. Madero - Amabiscar', 2800, 300),
  ('Francisco I. Madero - Ampuero (Las Vegas)', 2800, 300),
  ('Francisco I. Madero - Andalucía', 2800, 300),
  ('Francisco I. Madero - Arturo Robles', 2800, 300),
  ('Francisco I. Madero - Batopilas', 2800, 300),
  ('Francisco I. Madero - Benito Juárez (Ejido)', 2800, 300),
  ('Francisco I. Madero - Benito Valenzuela', 2800, 300),
  ('Francisco I. Madero - Benjamín Perales', 2800, 300),
  ('Francisco I. Madero - Benjamín Rivera González', 2800, 300),
  ('Francisco I. Madero - Beta San Gabriel', 2800, 300),
  ('Francisco I. Madero - Buenavista', 2800, 300),
  ('Francisco I. Madero - Buenavista de Arriba', 2800, 300),
  ('Francisco I. Madero - Caseta Treinta y Cinco más 432', 2800, 300),
  ('Francisco I. Madero - Castrejana', 2800, 300),
  ('Francisco I. Madero - Charcos de Risa', 2800, 300),
  ('Francisco I. Madero - Colón', 2800, 300),
  ('Francisco I. Madero - Covadonga', 2800, 300),
  ('Francisco I. Madero - Cántabro Progreso (El Veintiocho)', 2800, 300),
  ('Francisco I. Madero - David Flores', 2800, 300),
  ('Francisco I. Madero - De los Santos', 2800, 300),
  ('Francisco I. Madero - De los Santos [Caprinocultores]', 2800, 300),
  ('Francisco I. Madero - Diana', 2800, 300),
  ('Francisco I. Madero - Dieciocho de Marzo', 2800, 300),
  ('Francisco I. Madero - El Botecito', 2800, 300),
  ('Francisco I. Madero - El Camarón', 2800, 300),
  ('Francisco I. Madero - El Cañón', 2800, 300),
  ('Francisco I. Madero - El Chaparro', 2800, 300),
  ('Francisco I. Madero - El Cinco', 2800, 300),
  ('Francisco I. Madero - El Cántabro', 2800, 300),
  ('Francisco I. Madero - El Dorado', 2800, 300),
  ('Francisco I. Madero - El Ebro', 2800, 300),
  ('Francisco I. Madero - El Encanto', 2800, 300),
  ('Francisco I. Madero - El Lequeitio', 2800, 300),
  ('Francisco I. Madero - El León', 2800, 300),
  ('Francisco I. Madero - El Milagro', 2800, 300),
  ('Francisco I. Madero - El Milagro (Güero)', 2800, 300),
  ('Francisco I. Madero - El Miño', 2800, 300),
  ('Francisco I. Madero - El Once (Guillermo Garza)', 2800, 300),
  ('Francisco I. Madero - El Porvenir (El Porvenir de Arriba)', 2800, 300),
  ('Francisco I. Madero - El Porvenir [Granja]', 2800, 300),
  ('Francisco I. Madero - El Refugio', 2800, 300),
  ('Francisco I. Madero - El Relicario', 2800, 300),
  ('Francisco I. Madero - El Rosario', 2800, 300),
  ('Francisco I. Madero - El Sella', 2800, 300),
  ('Francisco I. Madero - El Trébol Dos', 2800, 300),
  ('Francisco I. Madero - El Venado', 2800, 300),
  ('Francisco I. Madero - Eliud Martínez', 2800, 300),
  ('Francisco I. Madero - Ernesto Sedma (Noria Buenavista)', 2800, 300),
  ('Francisco I. Madero - Esfuerzo Campesino (Andrés Posada)', 2800, 300),
  ('Francisco I. Madero - Estanque Caballo Blanco [Granja]', 2800, 300),
  ('Francisco I. Madero - Felipe Ángeles', 2800, 300),
  ('Francisco I. Madero - Finisterre', 2800, 300),
  ('Francisco I. Madero - Florencia', 2800, 300),
  ('Francisco I. Madero - Florida la Libertad', 2800, 300),
  ('Francisco I. Madero - Francisco Aranzaba', 2800, 300),
  ('Francisco I. Madero - Francisco de la Torre', 2800, 300),
  ('Francisco I. Madero - Francisco I. Madero (Banco de Londres)', 2800, 300),
  ('Francisco I. Madero - Francisco Rodríguez Delgado', 2800, 300),
  ('Francisco I. Madero - Francisco Vega', 2800, 300),
  ('Francisco I. Madero - Fresno del Norte (Ranchería)', 2800, 300),
  ('Francisco I. Madero - Granja Axa', 2800, 300),
  ('Francisco I. Madero - Grupo Covadonga [Sociedad]', 2800, 300),
  ('Francisco I. Madero - Guadalupe (Las Lupes)', 2800, 300),
  ('Francisco I. Madero - Hidalgo', 2800, 300),
  ('Francisco I. Madero - Huitrón (Alfonso Macías)', 2800, 300),
  ('Francisco I. Madero - Huitrón Fracción Norte (Heriberto Ochoa)', 2800, 300),
  ('Francisco I. Madero - J.C. Jesús Ramírez Hernández', 2800, 300),
  ('Francisco I. Madero - Jaboncillo', 2800, 300),
  ('Francisco I. Madero - Jacaranda (Filipinas)', 2800, 300),
  ('Francisco I. Madero - Jesús Pedroza', 2800, 300),
  ('Francisco I. Madero - José Luis Aguilera', 2800, 300),
  ('Francisco I. Madero - José Ángel Garza [Crematorio]', 2800, 300),
  ('Francisco I. Madero - Juan Calamaco', 2800, 300),
  ('Francisco I. Madero - La Amapola', 2800, 300),
  ('Francisco I. Madero - La Arabia', 2800, 300),
  ('Francisco I. Madero - La Argolla', 2800, 300),
  ('Francisco I. Madero - La Aurora', 2800, 300),
  ('Francisco I. Madero - La Coruña', 2800, 300),
  ('Francisco I. Madero - La Esperanza', 2800, 300),
  ('Francisco I. Madero - La Estrella', 2800, 300),
  ('Francisco I. Madero - La Florida', 2800, 300),
  ('Francisco I. Madero - La Florida [Lácteos]', 2800, 300),
  ('Francisco I. Madero - La Herradura', 2800, 300),
  ('Francisco I. Madero - La India', 2800, 300),
  ('Francisco I. Madero - La Libertad', 2800, 300),
  ('Francisco I. Madero - La Liliana', 2800, 300),
  ('Francisco I. Madero - La Manada', 2800, 300),
  ('Francisco I. Madero - La Marsellita (Marsella Dos)', 2800, 300),
  ('Francisco I. Madero - La Morenita', 2800, 300),
  ('Francisco I. Madero - La Noria', 2800, 300),
  ('Francisco I. Madero - La Noria de Linda Vista', 2800, 300),
  ('Francisco I. Madero - La Noria del Tazas', 2800, 300),
  ('Francisco I. Madero - La Noria Uno', 2800, 300),
  ('Francisco I. Madero - La Nueva Trinidad', 2800, 300),
  ('Francisco I. Madero - La Nueve', 2800, 300),
  ('Francisco I. Madero - La Perlita', 2800, 300),
  ('Francisco I. Madero - La Pezuña', 2800, 300),
  ('Francisco I. Madero - La Pinta', 2800, 300),
  ('Francisco I. Madero - La Pompita', 2800, 300),
  ('Francisco I. Madero - La Tres', 2800, 300),
  ('Francisco I. Madero - La Victoria', 2800, 300),
  ('Francisco I. Madero - La Virgen', 2800, 300),
  ('Francisco I. Madero - Lanchares', 2800, 300),
  ('Francisco I. Madero - Las Mercedes', 2800, 300),
  ('Francisco I. Madero - Las Nenas', 2800, 300),
  ('Francisco I. Madero - Las Virginias', 2800, 300),
  ('Francisco I. Madero - Lazarín González', 2800, 300),
  ('Francisco I. Madero - Lequeitio (Víctor Handall)', 2800, 300),
  ('Francisco I. Madero - Linda Vista', 2800, 300),
  ('Francisco I. Madero - Los Corsos', 2800, 300),
  ('Francisco I. Madero - Los Cuates', 2800, 300),
  ('Francisco I. Madero - Lugardo Muñoz García', 2800, 300),
  ('Francisco I. Madero - Lupita [Granja]', 2800, 300),
  ('Francisco I. Madero - Luz de Luna (Alfonso Aranzaba)', 2800, 300),
  ('Francisco I. Madero - Marsella (Santa Ligia) [Sociedad de Producción Rur', 2800, 300),
  ('Francisco I. Madero - María de Lourdes Encina Bernal', 2800, 300),
  ('Francisco I. Madero - Matienzo (La Ocho)', 2800, 300),
  ('Francisco I. Madero - Mena Chiqui', 2800, 300),
  ('Francisco I. Madero - Miguel López', 2800, 300),
  ('Francisco I. Madero - Morteros', 2800, 300),
  ('Francisco I. Madero - Muba', 2800, 300),
  ('Francisco I. Madero - Nicolás Muñiz Méndez (Sector Número Uno)', 2800, 300),
  ('Francisco I. Madero - Nogalera (César Muñiz)', 2800, 300),
  ('Francisco I. Madero - Noria de Hidalgo (La Uno)', 2800, 300),
  ('Francisco I. Madero - Noria de los Berlanga', 2800, 300),
  ('Francisco I. Madero - Noria de Ramón Marrufo', 2800, 300),
  ('Francisco I. Madero - Noria del Alto', 2800, 300),
  ('Francisco I. Madero - Noria del Grupo de los Amarillos', 2800, 300),
  ('Francisco I. Madero - Noria del Naranjo', 2800, 300),
  ('Francisco I. Madero - Noria Florencia', 2800, 300),
  ('Francisco I. Madero - Noria las Mercedes', 2800, 300),
  ('Francisco I. Madero - Noria Número Dos mil Ciento Noventa y Cinco', 2800, 300),
  ('Francisco I. Madero - Noria Santo Niño', 2800, 300),
  ('Francisco I. Madero - Noria Sector Número Dos', 2800, 300),
  ('Francisco I. Madero - Noria Sector Ocho (Noria Dos)', 2800, 300),
  ('Francisco I. Madero - Noria Sector Seis', 2800, 300),
  ('Francisco I. Madero - Noria Tres', 2800, 300),
  ('Francisco I. Madero - Norias de Felipe Ángeles', 2800, 300),
  ('Francisco I. Madero - Noé Saldaña', 2800, 300),
  ('Francisco I. Madero - Nueva Rosita', 2800, 300),
  ('Francisco I. Madero - Nueva Trinidad', 2800, 300),
  ('Francisco I. Madero - Nuevo Lequeitio', 2800, 300),
  ('Francisco I. Madero - Nuevo León', 2800, 300),
  ('Francisco I. Madero - Nuevo León [Granja]', 2800, 300),
  ('Francisco I. Madero - Nuevo San José (El Terraceño)', 2800, 300),
  ('Francisco I. Madero - Ojo de Agua (Zona de Manantiales)', 2800, 300),
  ('Francisco I. Madero - Oscar Javier Campos Sifuentes', 2800, 300),
  ('Francisco I. Madero - Otzanduri', 2800, 300),
  ('Francisco I. Madero - Pedro Ramírez', 2800, 300),
  ('Francisco I. Madero - Pequeña Santo Niño', 2800, 300),
  ('Francisco I. Madero - Providencia del Norte', 2800, 300),
  ('Francisco I. Madero - Ramón Marrufo', 2800, 300),
  ('Francisco I. Madero - Raúl Gómez Torres', 2800, 300),
  ('Francisco I. Madero - Río Aguanaval', 2800, 300),
  ('Francisco I. Madero - Saloña', 2800, 300),
  ('Francisco I. Madero - Saloña (Tres Norias)', 2800, 300),
  ('Francisco I. Madero - San Agustín de Ulúa', 2800, 300),
  ('Francisco I. Madero - San Elías del Álamo', 2800, 300),
  ('Francisco I. Madero - San Esteban de Egipto', 2800, 300),
  ('Francisco I. Madero - San Gabriel', 2800, 300),
  ('Francisco I. Madero - San Gonzalo (La Aurora)', 2800, 300),
  ('Francisco I. Madero - San Isidro', 2800, 300),
  ('Francisco I. Madero - San Jacinto (Arturo Aguilera Hernández)', 2800, 300),
  ('Francisco I. Madero - San José de la Niña', 2800, 300),
  ('Francisco I. Madero - San José del Venado', 2800, 300),
  ('Francisco I. Madero - San Juan de Ulúa', 2800, 300),
  ('Francisco I. Madero - San Martín (Covadonga)', 2800, 300),
  ('Francisco I. Madero - San Pablo', 2800, 300),
  ('Francisco I. Madero - San Ramiro', 2800, 300),
  ('Francisco I. Madero - San Salvador de Arriba', 2800, 300),
  ('Francisco I. Madero - Santa María', 2800, 300),
  ('Francisco I. Madero - Santa María (Santa María de Arriba)', 2800, 300),
  ('Francisco I. Madero - Sector Cuatro', 2800, 300),
  ('Francisco I. Madero - Sector Dos (Pascual Esparza Soto)', 2800, 300),
  ('Francisco I. Madero - Sector Número Uno', 2800, 300),
  ('Francisco I. Madero - Sector Uno', 2800, 300),
  ('Francisco I. Madero - Sector Uno B Lequeitio (Teodoro López)', 2800, 300),
  ('Francisco I. Madero - Seis de Octubre (Santo Niño)', 2800, 300),
  ('Francisco I. Madero - Tierra Blanca', 2800, 300),
  ('Francisco I. Madero - Toberas', 2800, 300),
  ('Francisco I. Madero - Tolibia [Sociedad de Producción Rural]', 2800, 300),
  ('Francisco I. Madero - Tomasa Alonso', 2800, 300),
  ('Francisco I. Madero - Toro Moro', 2800, 300),
  ('Francisco I. Madero - Tres Manantiales (La Parrita)', 2800, 300),
  ('Francisco I. Madero - Trincheras', 2800, 300),
  ('Francisco I. Madero - Unión y Progreso', 2800, 300),
  ('Francisco I. Madero - Vasconia', 2800, 300),
  ('Francisco I. Madero - Vidal Vázquez Barrios', 2800, 300),
  ('Francisco I. Madero - Villa Verde', 2800, 300),
  ('Francisco I. Madero - Villas del Fresno', 2800, 300),
  ('Francisco I. Madero - WX', 2800, 300),
  ('Francisco I. Madero - Yucatán', 2800, 300),
  ('Francisco I. Madero - Ángel del Hoyo', 2800, 300),
  -- San Pedro
  ('San Pedro', 5500, 850),
  ('San Pedro - San Pedro de las Colonias Centro', 7500, 1900),
  ('San Pedro - La Quinta', 8500, 1800),
  ('San Pedro - Las Misiones', 8500, 1800),
  ('San Pedro - Las Palmas', 8500, 1800),
  ('San Pedro - Valparaíso', 8500, 1800),
  ('San Pedro - Villas de La América', 8500, 1800),
  ('San Pedro - Altamira', 7000, 1300),
  ('San Pedro - Las Américas', 7000, 1300),
  ('San Pedro - Los Sauces', 7000, 1300),
  ('San Pedro - Agua Nueva', 5500, 850),
  ('San Pedro - Altamira (Ejido)', 5500, 850),
  ('San Pedro - Ampliación Agua Nueva', 5500, 850),
  ('San Pedro - Ampliación El Ancora', 5500, 850),
  ('San Pedro - Ampliación El Fénix', 5500, 850),
  ('San Pedro - Ampliación La Quinta', 5500, 850),
  ('San Pedro - Ampliación La Trinidad', 5500, 850),
  ('San Pedro - Ampliación Las Rosas', 5500, 850),
  ('San Pedro - Ampliación Lázaro Cárdenas', 5500, 850),
  ('San Pedro - Aníbal Flores Neira', 5500, 850),
  ('San Pedro - Barrio de Guadalupe', 5500, 850),
  ('San Pedro - Barrio Nuevo', 5500, 850),
  ('San Pedro - Barrio Saltillo', 5500, 850),
  ('San Pedro - Barrio San Luis', 5500, 850),
  ('San Pedro - Burócratas Municipales', 5500, 850),
  ('San Pedro - Del Valle', 5500, 850),
  ('San Pedro - Diana Laura Rioja de Colosio', 5500, 850),
  ('San Pedro - El Ancora', 5500, 850),
  ('San Pedro - El Chamizal', 5500, 850),
  ('San Pedro - El Fénix', 5500, 850),
  ('San Pedro - El Mirador', 5500, 850),
  ('San Pedro - El Triángulo', 5500, 850),
  ('San Pedro - Eliseo Mendoza Berrueto', 5500, 850),
  ('San Pedro - Emiliano Zapata', 5500, 850),
  ('San Pedro - Fonhapo', 5500, 850),
  ('San Pedro - FOVISSSTE', 5500, 850),
  ('San Pedro - Francisco I Madero', 5500, 850),
  ('San Pedro - Francisco Villa', 5500, 850),
  ('San Pedro - INFONAVIT', 5500, 850),
  ('San Pedro - Junta Civica Francisco I. Madero', 5500, 850),
  ('San Pedro - La América', 5500, 850),
  ('San Pedro - La Trinidad', 5500, 850),
  ('San Pedro - Las Catarinas', 5500, 850),
  ('San Pedro - Las Habas', 5500, 850),
  ('San Pedro - Las Margaritas', 5500, 850),
  ('San Pedro - Las Rosas', 5500, 850),
  ('San Pedro - Las Rosas Popular', 5500, 850),
  ('San Pedro - Los Nogales', 5500, 850),
  ('San Pedro - Luis Donaldo Colosio', 5500, 850),
  ('San Pedro - Lázaro Cárdenas', 5500, 850),
  ('San Pedro - Maura Gómez', 5500, 850),
  ('San Pedro - Miguel Hidalgo', 5500, 850),
  ('San Pedro - Monterrey', 5500, 850),
  ('San Pedro - Obrera Benito Juárez', 5500, 850),
  ('San Pedro - Popular el Fénix', 5500, 850),
  ('San Pedro - Popular San Isidro', 5500, 850),
  ('San Pedro - Proletaria Benito Juárez', 5500, 850),
  ('San Pedro - Ramos Arizpe', 5500, 850),
  ('San Pedro - Raúl Gómez Espinoza', 5500, 850),
  ('San Pedro - Villa Magisterial los Tulipanes', 5500, 850),
  ('San Pedro - Viviendas Populares', 5500, 850),
  ('San Pedro - El Rayo', 4800, 650),
  ('San Pedro - Parque Industrial San Pedro', 4800, 650),
  ('San Pedro - Agrícola Aquiles Serdán Número Dos', 2800, 300),
  ('San Pedro - Alejandría', 2800, 300),
  ('San Pedro - Alejo González (Bilbao)', 2800, 300),
  ('San Pedro - Algorta', 2800, 300),
  ('San Pedro - Aquiles Serdán', 2800, 300),
  ('San Pedro - Bella Vista', 2800, 300),
  ('San Pedro - Beta Santa Mónica', 2800, 300),
  ('San Pedro - Beta Santa Mónica [Sociedad de Producción Rural]', 2800, 300),
  ('San Pedro - Bolívar', 2800, 300),
  ('San Pedro - Buenavista', 2800, 300),
  ('San Pedro - Candelaria', 2800, 300),
  ('San Pedro - Carlos Salinas de Gortari (San Salvador)', 2800, 300),
  ('San Pedro - Carlos Sifuentes Ugalde (La Encantada)', 2800, 300),
  ('San Pedro - Carolina del Norte', 2800, 300),
  ('San Pedro - Carolinas', 2800, 300),
  ('San Pedro - Charco Verde', 2800, 300),
  ('San Pedro - Cleto', 2800, 300),
  ('San Pedro - Concordia', 2800, 300),
  ('San Pedro - Cuauhtémoc Cárdenas (Medio Pulmón)', 2800, 300),
  ('San Pedro - Diez de Mayo (El Chorizo)', 2800, 300),
  ('San Pedro - Diez de Mayo (El Grupo)', 2800, 300),
  ('San Pedro - Diez de Mayo (Las Casitas)', 2800, 300),
  ('San Pedro - Diez de Mayo (Los Ramírez)', 2800, 300),
  ('San Pedro - Doroteo Arango', 2800, 300),
  ('San Pedro - El Cairo', 2800, 300),
  ('San Pedro - El Cosaco', 2800, 300),
  ('San Pedro - El Destino de Abajo de San Isidro', 2800, 300),
  ('San Pedro - El Estribo', 2800, 300),
  ('San Pedro - El Gatuño', 2800, 300),
  ('San Pedro - El Mezquite', 2800, 300),
  ('San Pedro - El Nilo', 2800, 300),
  ('San Pedro - El Pinto', 2800, 300),
  ('San Pedro - El Porvenir (El Siete)', 2800, 300),
  ('San Pedro - El Porvenir de Abajo', 2800, 300),
  ('San Pedro - El Ranchito', 2800, 300),
  ('San Pedro - El Retiro', 2800, 300),
  ('San Pedro - El Retiro Viejo', 2800, 300),
  ('San Pedro - El Triángulo (Ejido)', 2800, 300),
  ('San Pedro - El Triángulo (Vicente Vázquez Ontiveros)', 2800, 300),
  ('San Pedro - El Venado', 2800, 300),
  ('San Pedro - El Áncora (La Independencia)', 2800, 300),
  ('San Pedro - Emiliano Zapata (Albia)', 2800, 300),
  ('San Pedro - Emiliano Zapata (Las Jaulas)', 2800, 300),
  ('San Pedro - Estrellita del Norte', 2800, 300),
  ('San Pedro - Estrellita del Norte (Santa María)', 2800, 300),
  ('San Pedro - Flores Magón', 2800, 300),
  ('San Pedro - Fraba [Lácteos]', 2800, 300),
  ('San Pedro - Frontera', 2800, 300),
  ('San Pedro - Félix Ramírez (Gavilanes)', 2800, 300),
  ('San Pedro - Gabino Vázquez (Begoña)', 2800, 300),
  ('San Pedro - Gatas Mochas', 2800, 300),
  ('San Pedro - Gonzalo Ferniza Moreno', 2800, 300),
  ('San Pedro - Gregorio Mancillas Hernández (La Manga)', 2800, 300),
  ('San Pedro - Grupo Número Tres (Ejido Alejo González)', 2800, 300),
  ('San Pedro - Guadalupe Almaraz', 2800, 300),
  ('San Pedro - Ignacio Zaragoza', 2800, 300),
  ('San Pedro - José Díaz Rodríguez (Ejido Doroteo Arango)', 2800, 300),
  ('San Pedro - La Asunción (La Chona)', 2800, 300),
  ('San Pedro - La Candelaria', 2800, 300),
  ('San Pedro - La Carolina (La Nueva Carolina)', 2800, 300),
  ('San Pedro - La Casa de la Noria', 2800, 300),
  ('San Pedro - La Ciudadela (El Eucalipto)', 2800, 300),
  ('San Pedro - La Escondida [Granja]', 2800, 300),
  ('San Pedro - La Estrella y la Barca', 2800, 300),
  ('San Pedro - La Fe', 2800, 300),
  ('San Pedro - La Lucecita (La Luz Nueva)', 2800, 300),
  ('San Pedro - La Luz', 2800, 300),
  ('San Pedro - La Luz (La Luz Vieja)', 2800, 300),
  ('San Pedro - La Noria de Progreso', 2800, 300),
  ('San Pedro - La Noria Número Uno (Lázaro Cárdenas)', 2800, 300),
  ('San Pedro - La Palma', 2800, 300),
  ('San Pedro - La Pentalfa', 2800, 300),
  ('San Pedro - La Reforma (Los Pinabetes)', 2800, 300),
  ('San Pedro - La Rosita', 2800, 300),
  ('San Pedro - La Vega', 2800, 300),
  ('San Pedro - La Victoria', 2800, 300),
  ('San Pedro - Lagos de Moreno (Ampueros)', 2800, 300),
  ('San Pedro - Las Carretas', 2800, 300),
  ('San Pedro - Las Margaritas (Ejido)', 2800, 300),
  ('San Pedro - Las Margaritas (Ranchería)', 2800, 300),
  ('San Pedro - Las Mercedes [Agrícola]', 2800, 300),
  ('San Pedro - Las Palmas (Ranchería)', 2800, 300),
  ('San Pedro - Las Pistolas', 2800, 300),
  ('San Pedro - Los Arenales (Félix Fernández)', 2800, 300),
  ('San Pedro - Los Compadres', 2800, 300),
  ('San Pedro - Los Rebeldes', 2800, 300),
  ('San Pedro - Luchana', 2800, 300),
  ('San Pedro - Lázaro Cárdenas (Dolores)', 2800, 300),
  ('San Pedro - Mala Noche y Arracadas', 2800, 300),
  ('San Pedro - Maravillas', 2800, 300),
  ('San Pedro - Margarita del Norte', 2800, 300),
  ('San Pedro - Marte', 2800, 300),
  ('San Pedro - Mayrán', 2800, 300),
  ('San Pedro - Menfis', 2800, 300),
  ('San Pedro - Mitla', 2800, 300),
  ('San Pedro - Morelos y Pavón', 2800, 300),
  ('San Pedro - Noria Algorta Número 2', 2800, 300),
  ('San Pedro - Noria Algorta Número 3', 2800, 300),
  ('San Pedro - Noria Doroteo Arango', 2800, 300),
  ('San Pedro - Noria Grupo Dos (Ejido Veinte de Noviembre)', 2800, 300),
  ('San Pedro - Noria Sector Dos B Concordia', 2800, 300),
  ('San Pedro - Noria Sector Tres A (Ejido Luchana)', 2800, 300),
  ('San Pedro - Nueva Candelaria', 2800, 300),
  ('San Pedro - Nueva Victoria', 2800, 300),
  ('San Pedro - Nuevo Delicias', 2800, 300),
  ('San Pedro - Nuevo Mundo', 2800, 300),
  ('San Pedro - Nuevo San Juan Bautista', 2800, 300),
  ('San Pedro - Nuevo San Pedro (La Puerta)', 2800, 300),
  ('San Pedro - Oscar Talavera (La Palma)', 2800, 300),
  ('San Pedro - Panamá', 2800, 300),
  ('San Pedro - Parcela Uno de Aquiles Serdán', 2800, 300),
  ('San Pedro - Patrocinio', 2800, 300),
  ('San Pedro - Pequeña Lote Cuatro Concordia', 2800, 300),
  ('San Pedro - Pequeña Propiedad Santo Tomás (La Purcell)', 2800, 300),
  ('San Pedro - Pequeña Propiedad Urquizo', 2800, 300),
  ('San Pedro - Pequeña Santa Mónica', 2800, 300),
  ('San Pedro - Presa de Cleto', 2800, 300),
  ('San Pedro - Presa de Guadalupe (Vida Nueva)', 2800, 300),
  ('San Pedro - Primero de Mayo (Algorta)', 2800, 300),
  ('San Pedro - Progreso', 2800, 300),
  ('San Pedro - Purísima de Rubio', 2800, 300),
  ('San Pedro - Rafael Padilla Medina (El Olmo)', 2800, 300),
  ('San Pedro - Reynosa', 2800, 300),
  ('San Pedro - Ricardo Flores Magón', 2800, 300),
  ('San Pedro - Rincón de García (Rincón de García Chacón)', 2800, 300),
  ('San Pedro - San Agustín', 2800, 300),
  ('San Pedro - San Alberto', 2800, 300),
  ('San Pedro - San Alberto (Archandas)', 2800, 300),
  ('San Pedro - San Antonio de Gurza', 2800, 300),
  ('San Pedro - San Carlos (Las Margaritas)', 2800, 300),
  ('San Pedro - San Carlos de la Fe', 2800, 300),
  ('San Pedro - San Esteban de Abajo', 2800, 300),
  ('San Pedro - San Felipe (San Felipe de Purcell)', 2800, 300),
  ('San Pedro - San Francisco', 2800, 300),
  ('San Pedro - San Francisco de Arriba', 2800, 300),
  ('San Pedro - San Francisco de Gurza (Santa Rosa)', 2800, 300),
  ('San Pedro - San Francisco de la Fe', 2800, 300),
  ('San Pedro - San Francisco del Valle', 2800, 300),
  ('San Pedro - San Ignacio', 2800, 300),
  ('San Pedro - San Ignacio [Establo]', 2800, 300),
  ('San Pedro - San Ignacio Dos', 2800, 300),
  ('San Pedro - San Isidro', 2800, 300),
  ('San Pedro - San Isidro (El Jacalón)', 2800, 300),
  ('San Pedro - San José (El Recuerdo)', 2800, 300),
  ('San Pedro - San Lorenzo', 2800, 300),
  ('San Pedro - San Luis de Gurza', 2800, 300),
  ('San Pedro - San Marcos', 2800, 300),
  ('San Pedro - San Miguel', 2800, 300),
  ('San Pedro - San Nicolás', 2800, 300),
  ('San Pedro - San Pablo', 2800, 300),
  ('San Pedro - San Patricio', 2800, 300),
  ('San Pedro - San Pedro (José Ruiz Velázquez)', 2800, 300),
  ('San Pedro - San Rafael de Abajo', 2800, 300),
  ('San Pedro - San Rafael de Arriba', 2800, 300),
  ('San Pedro - San Roque', 2800, 300),
  ('San Pedro - San Roque 2', 2800, 300),
  ('San Pedro - San Salvador (El Despepite)', 2800, 300),
  ('San Pedro - Santa Alicia [Establo]', 2800, 300),
  ('San Pedro - Santa Ana', 2800, 300),
  ('San Pedro - Santa Ana (Santa Ana de Arriba)', 2800, 300),
  ('San Pedro - Santa Anita', 2800, 300),
  ('San Pedro - Santa Anita Dos (El Jacalón)', 2800, 300),
  ('San Pedro - Santa Anita Medio Lote (Mauro Díaz Ramos)', 2800, 300),
  ('San Pedro - Santa Brígida', 2800, 300),
  ('San Pedro - Santa Elena', 2800, 300),
  ('San Pedro - Santa Elena (El Güero)', 2800, 300),
  ('San Pedro - Santa Eulalia', 2800, 300),
  ('San Pedro - Santa Lucia', 2800, 300),
  ('San Pedro - Santa María', 2800, 300),
  ('San Pedro - Santa Mónica', 2800, 300),
  ('San Pedro - Santa Rita', 2800, 300),
  ('San Pedro - Santa Sofía (Sofía de Abajo)', 2800, 300),
  ('San Pedro - Santa Teresa', 2800, 300),
  ('San Pedro - Santa Teresita de Jesús', 2800, 300),
  ('San Pedro - Santiago', 2800, 300),
  ('San Pedro - Santo Niño', 2800, 300),
  ('San Pedro - Santo Tomás', 2800, 300),
  ('San Pedro - Santo Tomás (Ernesto Meléndez)', 2800, 300),
  ('San Pedro - Sociedad Bellavista (Ejido Luchana)', 2800, 300),
  ('San Pedro - Sofía de Arriba', 2800, 300),
  ('San Pedro - Tacuba', 2800, 300),
  ('San Pedro - Tacubaya', 2800, 300),
  ('San Pedro - Tacubaya Uno (San José de los Álamos)', 2800, 300),
  ('San Pedro - Tebas', 2800, 300),
  ('San Pedro - Tebas y Palmira', 2800, 300),
  ('San Pedro - Tres Estrellas', 2800, 300),
  ('San Pedro - Urquizo', 2800, 300),
  ('San Pedro - Vega Larga', 2800, 300),
  ('San Pedro - Veinte de Noviembre (Santa Lucía)', 2800, 300),
  ('San Pedro - Vicente Guerrero', 2800, 300),
  ('San Pedro - Vida Nueva', 2800, 300),
  ('San Pedro - Vida Nueva Uno', 2800, 300),
  ('San Pedro - Vigo (El Oasis) [Establo]', 2800, 300)
on conflict (name) do nothing;

-- Las tres ciudades nuevas también entran a la lista de ciudades del sitio (/admin/sitio), para que sus colonias se agrupen
-- bajo su ciudad y tengan su página por zona. Solo si esa lista ya se guardó alguna vez (si no, el sitio usa la de arranque,
-- que ya las trae); no repite ninguna que ya esté y respeta el máximo de 12.
update site_settings s
set value = jsonb_set(s.value, '{list}', s.value -> 'list' || to_jsonb(array(
      select c from unnest(array['Matamoros', 'Francisco I. Madero', 'San Pedro']) with ordinality as n(c, i)
      where not (s.value -> 'list') ? c
      order by i
    ))),
    updated_at = now()
where s.key = 'cities'
  and jsonb_typeof(s.value -> 'list') = 'array'
  and jsonb_array_length(s.value -> 'list') + (
    select count(*) from unnest(array['Matamoros', 'Francisco I. Madero', 'San Pedro']) as n(c) where not (s.value -> 'list') ? c
  ) between 1 and 12
  and exists (
    select 1 from unnest(array['Matamoros', 'Francisco I. Madero', 'San Pedro']) as n(c) where not (s.value -> 'list') ? c
  );

-- ─────────────────────────────────────────────
-- Colonias que faltaban en Torreón, Gómez Palacio y Lerdo (2026-12-21)
-- La 0084 cargó una selección de colonias de las tres ciudades. Esto completa la lista con TODAS las que trae el catálogo de
-- códigos postales de SEPOMEX (municipios 05035, 10007 y 10012): colonias, fraccionamientos, ampliaciones, ejidos y rancherías,
-- sin oficinas ni "grandes usuarios". Mismo formato "<Ciudad> - <Colonia>".
--
-- No repite lo que ya estaba: se compara contra la 0084 sin acentos ni palabras como "Fraccionamiento" o "Residencial", y las
-- variantes de escritura conocidas (p. ej. "Monte Real" = "Monterreal", "Ciudad Lerdo Centro" = "Lerdo Centro") se saltan.
-- Cuando un ejido se llama igual que una colonia de la ciudad, lleva "(Ejido)" o "(Ranchería)".
--
-- Precios por m² (construcción y terreno): los mismos niveles de la 0084. Cada colonia nueva toma el nivel de las colonias ya
-- tasadas que comparten su código postal (una colonia común, el más bajo y nunca arriba del nivel medio; un fraccionamiento,
-- el más frecuente, también sin pasar del medio salvo que sea residencial). Sin vecinas tasadas, va por tipo. Ejidos y
-- rancherías, el nivel rural; parques industriales, uno propio. Es un ESTIMADO, no un avalúo: se corrige en /admin/zonas.
--
-- ON CONFLICT DO NOTHING: re-ejecutable y no pisa precios ya capturados.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- 666 filas
insert into zones (name, price_per_m2, land_price_per_m2) values
  -- Torreón
  ('Torreón - Cerrada Esmeralda Montebello', 19500, 8500),
  ('Torreón - Country Frondoso', 19500, 8500),
  ('Torreón - Quintas del Desierto', 19500, 8500),
  ('Torreón - Quintas Ibero', 19500, 8500),
  ('Torreón - Residencial Campestre la Rosita', 19500, 8500),
  ('Torreón - Residencial Cumbres', 19500, 8500),
  ('Torreón - Residencial del Norte', 19500, 8500),
  ('Torreón - Residencial Frondoso', 19500, 8500),
  ('Torreón - Residencial Galerías', 19500, 8500),
  ('Torreón - Residencial Ibero', 19500, 8500),
  ('Torreón - Residencial las Isabeles', 19500, 8500),
  ('Torreón - Residencial los Fresnos', 19500, 8500),
  ('Torreón - Villa Florida', 19500, 8500),
  ('Torreón - Villa Romana', 19500, 8500),
  ('Torreón - Villas de la Ibero', 19500, 8500),
  ('Torreón - Villas las Margaritas', 19500, 8500),
  ('Torreón - Villas Santorini', 19500, 8500),
  ('Torreón - Cerrada las Flores II', 16000, 6500),
  ('Torreón - Cerrada las Palmas II', 16000, 6500),
  ('Torreón - Club de Golf los Azulejos', 16000, 6500),
  ('Torreón - Ex Hacienda la Joya', 16000, 6500),
  ('Torreón - Ex Hacienda la Perla', 16000, 6500),
  ('Torreón - Jardines las Etnias', 16000, 6500),
  ('Torreón - Jardines Universidad', 16000, 6500),
  ('Torreón - Quintas del Nazas', 16000, 6500),
  ('Torreón - Quintas la Perla', 16000, 6500),
  ('Torreón - Quintas Laguna', 16000, 6500),
  ('Torreón - Real del Sol I', 16000, 6500),
  ('Torreón - Real del Sol II', 16000, 6500),
  ('Torreón - Recintos Villa Universidad', 16000, 6500),
  ('Torreón - Residencial del Nazas', 16000, 6500),
  ('Torreón - Residencial las Etnias', 16000, 6500),
  ('Torreón - Residencial Victoria', 16000, 6500),
  ('Torreón - Rincón del Bosque', 16000, 6500),
  ('Torreón - Villa San Isidro', 16000, 6500),
  ('Torreón - Villas Centenario', 16000, 6500),
  ('Torreón - Villas de la Huerta', 16000, 6500),
  ('Torreón - Villas de la Joya', 16000, 6500),
  ('Torreón - Villas de las Perlas', 16000, 6500),
  ('Torreón - Villas de San Ángel III', 16000, 6500),
  ('Torreón - Villas del Bosque', 16000, 6500),
  ('Torreón - Villas del Sol', 16000, 6500),
  ('Torreón - Villas Diamante', 16000, 6500),
  ('Torreón - Villas Universidad', 16000, 6500),
  ('Torreón - Villas Universidad Oriente', 16000, 6500),
  ('Torreón - 5 de Febrero', 11500, 4000),
  ('Torreón - Alebrijes Residencial', 11500, 4000),
  ('Torreón - Ampliación la Joya', 11500, 4000),
  ('Torreón - Ampliación Senderos', 11500, 4000),
  ('Torreón - Ampliación Valles del Nazas', 11500, 4000),
  ('Torreón - Aquiles Serdán', 11500, 4000),
  ('Torreón - Bellavista', 11500, 4000),
  ('Torreón - Bugambilias', 11500, 4000),
  ('Torreón - Campiñas de Iberia', 11500, 4000),
  ('Torreón - Campiñas Romanas', 11500, 4000),
  ('Torreón - Campo Nuevo de Zaragoza', 11500, 4000),
  ('Torreón - Cerrada las Flores', 11500, 4000),
  ('Torreón - Cerro de la Cruz', 11500, 4000),
  ('Torreón - Chapultepec', 11500, 4000),
  ('Torreón - Cipreses', 11500, 4000),
  ('Torreón - Ciudad Nazas Polígono 24', 11500, 4000),
  ('Torreón - Ciudad Nazas Polígono 24 A', 11500, 4000),
  ('Torreón - Ciudad Nazas Polígono 30', 11500, 4000),
  ('Torreón - Condominio los Agaves', 11500, 4000),
  ('Torreón - Condominios Punta Diamante', 11500, 4000),
  ('Torreón - Conjunto Habitacional Oyamel', 11500, 4000),
  ('Torreón - El Kiosco', 11500, 4000),
  ('Torreón - El Pedregal', 11500, 4000),
  ('Torreón - Ex Hacienda la Merced', 11500, 4000),
  ('Torreón - Ex Hacienda los Ángeles', 11500, 4000),
  ('Torreón - Ferrocarrilera', 11500, 4000),
  ('Torreón - FOVISSSTE la Rosita', 11500, 4000),
  ('Torreón - FOVISSSTE Nueva los Ángeles', 11500, 4000),
  ('Torreón - Granjas San Isidro', 11500, 4000),
  ('Torreón - Jardines del Sol', 11500, 4000),
  ('Torreón - José de las Fuentes', 11500, 4000),
  ('Torreón - Joyas de Torreón', 11500, 4000),
  ('Torreón - Joyas del Oriente', 11500, 4000),
  ('Torreón - La Amistad', 11500, 4000),
  ('Torreón - La Arboleda', 11500, 4000),
  ('Torreón - La Ciénega', 11500, 4000),
  ('Torreón - La Cortina', 11500, 4000),
  ('Torreón - La Joya', 11500, 4000),
  ('Torreón - La Orquídea', 11500, 4000),
  ('Torreón - Las Julietas', 11500, 4000),
  ('Torreón - Las Puertas del Desierto', 11500, 4000),
  ('Torreón - Lindavista', 11500, 4000),
  ('Torreón - Los Almendros', 11500, 4000),
  ('Torreón - Los Almendros II', 11500, 4000),
  ('Torreón - Los Ciruelos', 11500, 4000),
  ('Torreón - Los Portones', 11500, 4000),
  ('Torreón - Los Virreyes', 11500, 4000),
  ('Torreón - Magisterio Iberoamericana', 11500, 4000),
  ('Torreón - Metalúrgica', 11500, 4000),
  ('Torreón - Nueva Aurora', 11500, 4000),
  ('Torreón - Nueva Provincia', 11500, 4000),
  ('Torreón - Nuevo San Isidro', 11500, 4000),
  ('Torreón - Oscar Flores Tapia', 11500, 4000),
  ('Torreón - Pedregal del Valle', 11500, 4000),
  ('Torreón - Perla del Mar del Norte', 11500, 4000),
  ('Torreón - Perla del Oriente', 11500, 4000),
  ('Torreón - Privadas de Santa Fe', 11500, 4000),
  ('Torreón - Puerta Real', 11500, 4000),
  ('Torreón - Quinta Isabella', 11500, 4000),
  ('Torreón - Quintas Anna', 11500, 4000),
  ('Torreón - Quintas San Isidro', 11500, 4000),
  ('Torreón - Real de San Agustín', 11500, 4000),
  ('Torreón - Residencial del Valle', 11500, 4000),
  ('Torreón - Residencial el Secreto', 11500, 4000),
  ('Torreón - Residencial la Rosa', 11500, 4000),
  ('Torreón - Residencial las Misiones', 11500, 4000),
  ('Torreón - Residencial las Torres', 11500, 4000),
  ('Torreón - Residencial los Llanos', 11500, 4000),
  ('Torreón - Residencial Portones Paraíso', 11500, 4000),
  ('Torreón - Residencial Rincón del Desierto', 11500, 4000),
  ('Torreón - Residencial Santiago', 11500, 4000),
  ('Torreón - Residencial Saulo', 11500, 4000),
  ('Torreón - Residencial Tecnológico', 11500, 4000),
  ('Torreón - Ricardo Flores Magón', 11500, 4000),
  ('Torreón - Rincón Aurora', 11500, 4000),
  ('Torreón - Rincón de la Hacienda', 11500, 4000),
  ('Torreón - Rincón de la Joya', 11500, 4000),
  ('Torreón - Rincón de las Nóas', 11500, 4000),
  ('Torreón - Rincón de los Nogales', 11500, 4000),
  ('Torreón - Rincón del Pedregal', 11500, 4000),
  ('Torreón - Rincón San Salvador', 11500, 4000),
  ('Torreón - Roma', 11500, 4000),
  ('Torreón - San Agustín', 11500, 4000),
  ('Torreón - San Luciano', 11500, 4000),
  ('Torreón - San Luis', 11500, 4000),
  ('Torreón - San Marcos', 11500, 4000),
  ('Torreón - Santa Bárbara', 11500, 4000),
  ('Torreón - Sección 38', 11500, 4000),
  ('Torreón - Toledo', 11500, 4000),
  ('Torreón - Valles del Nazas', 11500, 4000),
  ('Torreón - Veredas de la Joya', 11500, 4000),
  ('Torreón - Villa Jardín', 11500, 4000),
  ('Torreón - Villas de la Hacienda', 11500, 4000),
  ('Torreón - Villas la Rosita', 11500, 4000),
  ('Torreón - Villas Saltillo 400', 11500, 4000),
  ('Torreón - Villas San José', 11500, 4000),
  ('Torreón - Zacatecas', 11500, 4000),
  ('Torreón - Jardines Reforma', 10000, 6000),
  ('Torreón - Ciudad Industrial', 7000, 1500),
  ('Torreón - Ferropuerto', 7000, 1500),
  ('Torreón - Parque Industrial la Amistad', 7000, 1500),
  ('Torreón - Parque Industrial Lajat', 7000, 1500),
  ('Torreón - Parque Industrial las Américas', 7000, 1500),
  ('Torreón - Parque Industrial Oriente', 7000, 1500),
  ('Torreón - Pequeña Zona Industrial', 7000, 1500),
  ('Torreón - 20 de Noviembre', 6500, 1800),
  ('Torreón - 28 de Abril', 6500, 1800),
  ('Torreón - Abastos', 6500, 1800),
  ('Torreón - Aeropuerto', 6500, 1800),
  ('Torreón - Amistad', 6500, 1800),
  ('Torreón - Ampliación FOVISSSTE la Rosita', 6500, 1800),
  ('Torreón - Andares', 6500, 1800),
  ('Torreón - Antigua Aceitera', 6500, 1800),
  ('Torreón - Arenal', 6500, 1800),
  ('Torreón - Aviación', 6500, 1800),
  ('Torreón - Aviación San Ignacio', 6500, 1800),
  ('Torreón - Aviación San Ignacio Segunda Etapa', 6500, 1800),
  ('Torreón - Benito Juárez', 6500, 1800),
  ('Torreón - Bocanegra', 6500, 1800),
  ('Torreón - Braulio Fernández Aguirre', 6500, 1800),
  ('Torreón - Britania', 6500, 1800),
  ('Torreón - Buenos Aires', 6500, 1800),
  ('Torreón - Caleras de la Laguna', 6500, 1800),
  ('Torreón - Caleras Martínez', 6500, 1800),
  ('Torreón - Caleras Solares', 6500, 1800),
  ('Torreón - Camilo Torres', 6500, 1800),
  ('Torreón - Carmen Romano', 6500, 1800),
  ('Torreón - Carolinas', 6500, 1800),
  ('Torreón - Casa Blanca', 6500, 1800),
  ('Torreón - Conjunto de Todos los Santos', 6500, 1800),
  ('Torreón - Cuauhtémoc', 6500, 1800),
  ('Torreón - Cuca Orona', 6500, 1800),
  ('Torreón - Diana María Galindo', 6500, 1800),
  ('Torreón - División del Norte', 6500, 1800),
  ('Torreón - Durangueña', 6500, 1800),
  ('Torreón - El Arenal', 6500, 1800),
  ('Torreón - El Campanario', 6500, 1800),
  ('Torreón - El Capricho', 6500, 1800),
  ('Torreón - El Oasis', 6500, 1800),
  ('Torreón - El Pensador', 6500, 1800),
  ('Torreón - El Roble', 6500, 1800),
  ('Torreón - El Siglo de Torreón', 6500, 1800),
  ('Torreón - El Águila', 6500, 1800),
  ('Torreón - Elsa Hernández de las Fuentes', 6500, 1800),
  ('Torreón - Emiliano Zapata', 6500, 1800),
  ('Torreón - Estrella', 6500, 1800),
  ('Torreón - Eugenio Aguirre Benavides', 6500, 1800),
  ('Torreón - Ex Hacienda Antigua los Ángeles', 6500, 1800),
  ('Torreón - Felipe Ángeles', 6500, 1800),
  ('Torreón - Fidel Velázquez', 6500, 1800),
  ('Torreón - Florida Blanca', 6500, 1800),
  ('Torreón - FOVISSSTE Nueva California', 6500, 1800),
  ('Torreón - Francisco Villa', 6500, 1800),
  ('Torreón - Francisco Villa Poniente', 6500, 1800),
  ('Torreón - Guadalupe', 6500, 1800),
  ('Torreón - Gustavo Díaz Ordaz', 6500, 1800),
  ('Torreón - Hogares Ferrocarrileros', 6500, 1800),
  ('Torreón - Horizonte', 6500, 1800),
  ('Torreón - Independencia', 6500, 1800),
  ('Torreón - INFONAVIT Alamedas', 6500, 1800),
  ('Torreón - INFONAVIT Nueva California', 6500, 1800),
  ('Torreón - Jacarandas', 6500, 1800),
  ('Torreón - Jacobo Meyer', 6500, 1800),
  ('Torreón - Jesús Garcia Corona', 6500, 1800),
  ('Torreón - Jesús María del Bosque Rodríguez', 6500, 1800),
  ('Torreón - José López Portillo', 6500, 1800),
  ('Torreón - José Ramírez Mijares', 6500, 1800),
  ('Torreón - Justo Sierra', 6500, 1800),
  ('Torreón - La Dalia', 6500, 1800),
  ('Torreón - La Dalia Oriente', 6500, 1800),
  ('Torreón - La Hacienda Oriente', 6500, 1800),
  ('Torreón - La Merced', 6500, 1800),
  ('Torreón - La Merced Ampliación Fuentes', 6500, 1800),
  ('Torreón - La Merced II', 6500, 1800),
  ('Torreón - La Mina', 6500, 1800),
  ('Torreón - La Muralla', 6500, 1800),
  ('Torreón - La Victoria', 6500, 1800),
  ('Torreón - Las Arboledas', 6500, 1800),
  ('Torreón - Las Flores Cooperativa Habitacional', 6500, 1800),
  ('Torreón - Las Luisas', 6500, 1800),
  ('Torreón - Las Trojes', 6500, 1800),
  ('Torreón - Latinoamericano', 6500, 1800),
  ('Torreón - Leandro Rovirosa Wade', 6500, 1800),
  ('Torreón - Lomas del Campestre', 6500, 1800),
  ('Torreón - Los Arenales', 6500, 1800),
  ('Torreón - Los Monasterios', 6500, 1800),
  ('Torreón - Los Nogales', 6500, 1800),
  ('Torreón - Los Periodistas', 6500, 1800),
  ('Torreón - Los Rodríguez', 6500, 1800),
  ('Torreón - Los Sauces', 6500, 1800),
  ('Torreón - Los Ángeles I, II y III', 6500, 1800),
  ('Torreón - Lucio Cabañas', 6500, 1800),
  ('Torreón - Luis Donaldo Colosio', 6500, 1800),
  ('Torreón - Luis Horacio Salinas', 6500, 1800),
  ('Torreón - Maclovio Herrera', 6500, 1800),
  ('Torreón - Magdalenas', 6500, 1800),
  ('Torreón - María Mercado de López Sánchez', 6500, 1800),
  ('Torreón - Miguel Alemán', 6500, 1800),
  ('Torreón - Miguel de La Madrid', 6500, 1800),
  ('Torreón - Miguel Hidalgo', 6500, 1800),
  ('Torreón - Moctezuma', 6500, 1800),
  ('Torreón - Monumental Madero', 6500, 1800),
  ('Torreón - Morelos', 6500, 1800),
  ('Torreón - Narciso Mendoza', 6500, 1800),
  ('Torreón - Navarro', 6500, 1800),
  ('Torreón - Nueva Corona', 6500, 1800),
  ('Torreón - Nueva Creación', 6500, 1800),
  ('Torreón - Nueva Laguna Norte', 6500, 1800),
  ('Torreón - Nueva Laguna Sur', 6500, 1800),
  ('Torreón - Nueva Merced', 6500, 1800),
  ('Torreón - Nueva Rosita', 6500, 1800),
  ('Torreón - Nueva Villas California', 6500, 1800),
  ('Torreón - Nuevo México', 6500, 1800),
  ('Torreón - Palmas Aeropuerto', 6500, 1800),
  ('Torreón - Palmas la Rosita', 6500, 1800),
  ('Torreón - Palmas San Isidro', 6500, 1800),
  ('Torreón - Paraíso del Nazas', 6500, 1800),
  ('Torreón - Plan de Ayala', 6500, 1800),
  ('Torreón - Plan de San Luis', 6500, 1800),
  ('Torreón - Plaza Jumbo', 6500, 1800),
  ('Torreón - Polvorera', 6500, 1800),
  ('Torreón - Prados del Oriente', 6500, 1800),
  ('Torreón - Primera Rinconada de la Unión', 6500, 1800),
  ('Torreón - PROVITEC', 6500, 1800),
  ('Torreón - Quinta la Merced', 6500, 1800),
  ('Torreón - Residencial la Hacienda', 6500, 1800),
  ('Torreón - Residencial los Cedros', 6500, 1800),
  ('Torreón - Rinconada Zaragoza', 6500, 1800),
  ('Torreón - Rincón de la Merced', 6500, 1800),
  ('Torreón - Rincón del Valle', 6500, 1800),
  ('Torreón - Rincón San José', 6500, 1800),
  ('Torreón - Rincón San Ángel', 6500, 1800),
  ('Torreón - Rogelio Montemayor', 6500, 1800),
  ('Torreón - Rosario Villanueva', 6500, 1800),
  ('Torreón - Salvador Allende', 6500, 1800),
  ('Torreón - San Carlos', 6500, 1800),
  ('Torreón - San Felipe', 6500, 1800),
  ('Torreón - San José', 6500, 1800),
  ('Torreón - Santa Anita', 6500, 1800),
  ('Torreón - Santa Bárbara (Colonia)', 6500, 1800),
  ('Torreón - Santa Elena', 6500, 1800),
  ('Torreón - Santa María', 6500, 1800),
  ('Torreón - Santa Sofía', 6500, 1800),
  ('Torreón - Satélite de la Laguna', 6500, 1800),
  ('Torreón - Segunda Rinconada de la Unión', 6500, 1800),
  ('Torreón - Tierra y Libertad', 6500, 1800),
  ('Torreón - Torreón 2000', 6500, 1800),
  ('Torreón - Torreón Residencial', 6500, 1800),
  ('Torreón - Torreón y Anexas', 6500, 1800),
  ('Torreón - Universidad', 6500, 1800),
  ('Torreón - Vencedora', 6500, 1800),
  ('Torreón - Vicente Guerrero', 6500, 1800),
  ('Torreón - Victoria', 6500, 1800),
  ('Torreón - Villa Jacarandas', 6500, 1800),
  ('Torreón - Villas del Valle', 6500, 1800),
  ('Torreón - Villas Residenciales', 6500, 1800),
  ('Torreón - Vista Hermosa', 6500, 1800),
  ('Torreón - Zaragoza', 6500, 1800),
  ('Torreón - Zaragoza Norte', 6500, 1800),
  ('Torreón - Albia', 4200, 650),
  ('Torreón - Amapolas [Escobera]', 4200, 650),
  ('Torreón - Amapolas Uno', 4200, 650),
  ('Torreón - Ampuero (La Arenosa)', 4200, 650),
  ('Torreón - Anna', 4200, 650),
  ('Torreón - Antonio Guerrero', 4200, 650),
  ('Torreón - Antonio Noriega', 4200, 650),
  ('Torreón - Barreal de Guadalupe', 4200, 650),
  ('Torreón - Braulio Fernández Aguirre (Providencia)', 4200, 650),
  ('Torreón - Braña [Granja]', 4200, 650),
  ('Torreón - Campo Sagrado [Establo]', 4200, 650),
  ('Torreón - Carroceras', 4200, 650),
  ('Torreón - Ciudad de los Niños [Internado]', 4200, 650),
  ('Torreón - Cruz Colunga', 4200, 650),
  ('Torreón - Diana', 4200, 650),
  ('Torreón - Diez de Abril (El Queso)', 4200, 650),
  ('Torreón - Doce de Diciembre', 4200, 650),
  ('Torreón - El Cercado (El Perico)', 4200, 650),
  ('Torreón - El Chaparral', 4200, 650),
  ('Torreón - El Clavel (El Rosario)', 4200, 650),
  ('Torreón - El Cuatro', 4200, 650),
  ('Torreón - El Diamante', 4200, 650),
  ('Torreón - El Doce', 4200, 650),
  ('Torreón - El Duraznito (El Ranchito)', 4200, 650),
  ('Torreón - El Encino', 4200, 650),
  ('Torreón - El Estanque', 4200, 650),
  ('Torreón - El Mostrenco (Euskal)', 4200, 650),
  ('Torreón - El Pacífico', 4200, 650),
  ('Torreón - El Perú', 4200, 650),
  ('Torreón - El Perú (Albia Dos)', 4200, 650),
  ('Torreón - El Pozo de Calvo', 4200, 650),
  ('Torreón - El Águila (Ejido)', 4200, 650),
  ('Torreón - Elgera', 4200, 650),
  ('Torreón - Enrique Murey García', 4200, 650),
  ('Torreón - Enrique Solís (Sector Seis A)', 4200, 650),
  ('Torreón - Jalisco', 4200, 650),
  ('Torreón - Jesús María Echavarría [Recreativo]', 4200, 650),
  ('Torreón - Juan Eugenio', 4200, 650),
  ('Torreón - Juan Eugenio Cinco (Cuba)', 4200, 650),
  ('Torreón - Juan Eugenio Cinco (Noria Nueva York)', 4200, 650),
  ('Torreón - Juan Eugenio Número Dos', 4200, 650),
  ('Torreón - Juan Eugenio Número Uno', 4200, 650),
  ('Torreón - La Barranca', 4200, 650),
  ('Torreón - La Cigüeña', 4200, 650),
  ('Torreón - La Colonia', 4200, 650),
  ('Torreón - La Concha', 4200, 650),
  ('Torreón - La Conchita Roja', 4200, 650),
  ('Torreón - La Cuchilla', 4200, 650),
  ('Torreón - La Familia', 4200, 650),
  ('Torreón - La Flor de Jimulco', 4200, 650),
  ('Torreón - La Fortuna', 4200, 650),
  ('Torreón - La Joyita (Recreativo la Hacienda)', 4200, 650),
  ('Torreón - La Joyita Dos (Ismael Soto González)', 4200, 650),
  ('Torreón - La Magaña', 4200, 650),
  ('Torreón - La Mancha (Albia Sociedad)', 4200, 650),
  ('Torreón - La Noria (La Rosita)', 4200, 650),
  ('Torreón - La Noria del Perú', 4200, 650),
  ('Torreón - La Noria Once', 4200, 650),
  ('Torreón - La Nueva Colonia (Peralta)', 4200, 650),
  ('Torreón - La Palma', 4200, 650),
  ('Torreón - La Polka (Albia Sector Tres)', 4200, 650),
  ('Torreón - La Presa de la Flor', 4200, 650),
  ('Torreón - La Rosa', 4200, 650),
  ('Torreón - La Sagra', 4200, 650),
  ('Torreón - La Trinidad', 4200, 650),
  ('Torreón - Lagos', 4200, 650),
  ('Torreón - Las Moras', 4200, 650),
  ('Torreón - Los Azulejos [Campestre]', 4200, 650),
  ('Torreón - Los Álvarez (San Esteban)', 4200, 650),
  ('Torreón - Marsella', 4200, 650),
  ('Torreón - Mieleras [Aeropuerto]', 4200, 650),
  ('Torreón - Monte Alegre', 4200, 650),
  ('Torreón - Montolleras', 4200, 650),
  ('Torreón - Noria 773 (La Partida)', 4200, 650),
  ('Torreón - Noria Cuatro (La Joya)', 4200, 650),
  ('Torreón - Noria de la Sociedad', 4200, 650),
  ('Torreón - Noria de la Trinidad', 4200, 650),
  ('Torreón - Noria del Uno', 4200, 650),
  ('Torreón - Noria la Cinco la Paz', 4200, 650),
  ('Torreón - Noria Sector Dieciocho la Concha (Noria Uno)', 4200, 650),
  ('Torreón - Noria Sector Seis a la Concha', 4200, 650),
  ('Torreón - Nueva la Paz', 4200, 650),
  ('Torreón - Nueva Unión (San Alberto)', 4200, 650),
  ('Torreón - Nuevo Mieleras (La Tres)', 4200, 650),
  ('Torreón - Paso del Águila', 4200, 650),
  ('Torreón - Patricio González', 4200, 650),
  ('Torreón - Providencia', 4200, 650),
  ('Torreón - Quince de Mayo (Las Magdalenas)', 4200, 650),
  ('Torreón - Quinta San Nicolás [Club Hípico]', 4200, 650),
  ('Torreón - Ramos [Granja]', 4200, 650),
  ('Torreón - Ricardo Flores Magón (Ejido)', 4200, 650),
  ('Torreón - San Agustín (Ejido)', 4200, 650),
  ('Torreón - San Antonio', 4200, 650),
  ('Torreón - San Armando', 4200, 650),
  ('Torreón - San Esteban', 4200, 650),
  ('Torreón - San Gerardo (Cardenchal)', 4200, 650),
  ('Torreón - San Luis (Ejido)', 4200, 650),
  ('Torreón - Santa Fe [Granja Porcina]', 4200, 650),
  ('Torreón - Santa Gema', 4200, 650),
  ('Torreón - Santa María (Ejido)', 4200, 650),
  ('Torreón - Sector Cuatro la Concha', 4200, 650),
  ('Torreón - Sector Doce A Santa Fe', 4200, 650),
  ('Torreón - Sector Uno Kilómetro Doce', 4200, 650),
  ('Torreón - Sendas del Bosque', 4200, 650),
  ('Torreón - Siglo XXI', 4200, 650),
  ('Torreón - Sin Cabeza', 4200, 650),
  ('Torreón - Taller los Azulejos', 4200, 650),
  ('Torreón - Torreón [Club de Caza y Tiro]', 4200, 650),
  ('Torreón - Veredas de Santa Fe', 4200, 650),
  ('Torreón - Ávila Camacho (El Coronel)', 4200, 650),
  -- Gómez Palacio
  ('Gómez Palacio - Francisco Villa Campestre', 14000, 6000),
  ('Gómez Palacio - Quintas del Desierto', 14000, 6000),
  ('Gómez Palacio - Quintas del Desierto II', 14000, 6000),
  ('Gómez Palacio - Bellavista', 9000, 3000),
  ('Gómez Palacio - Chapala Oriente', 9000, 3000),
  ('Gómez Palacio - Del Valle', 9000, 3000),
  ('Gómez Palacio - Francisco Villa', 9000, 3000),
  ('Gómez Palacio - Geovillas San Ignacio', 9000, 3000),
  ('Gómez Palacio - INFONAVIT Santa Rosa', 9000, 3000),
  ('Gómez Palacio - La Feria', 9000, 3000),
  ('Gómez Palacio - María Luisa Prado de Mayagoitia', 9000, 3000),
  ('Gómez Palacio - Quintas Villa Nápoles', 9000, 3000),
  ('Gómez Palacio - Residencial Hamburgo', 9000, 3000),
  ('Gómez Palacio - Rinconada Bugambilias', 9000, 3000),
  ('Gómez Palacio - Santiago Papasquiaro', 9000, 3000),
  ('Gómez Palacio - Villa del Pedregal', 9000, 3000),
  ('Gómez Palacio - Villa Nápoles', 9000, 3000),
  ('Gómez Palacio - Villas las Misiones', 9000, 3000),
  ('Gómez Palacio - Parque Industrial II', 6500, 1300),
  ('Gómez Palacio - Parque Industrial Lagunero', 6500, 1300),
  ('Gómez Palacio - 15 de Diciembre', 6000, 1200),
  ('Gómez Palacio - 21 de Marzo', 6000, 1200),
  ('Gómez Palacio - Abraham Rosales', 6000, 1200),
  ('Gómez Palacio - Ampliación Bellavista', 6000, 1200),
  ('Gómez Palacio - Ampliación Sacramento', 6000, 1200),
  ('Gómez Palacio - Ampliación Santa Rosa', 6000, 1200),
  ('Gómez Palacio - Boringher', 6000, 1200),
  ('Gómez Palacio - Brittingham I', 6000, 1200),
  ('Gómez Palacio - Brittingham II', 6000, 1200),
  ('Gómez Palacio - Carlos A Herrera', 6000, 1200),
  ('Gómez Palacio - Central', 6000, 1200),
  ('Gómez Palacio - Cerro de la Pila', 6000, 1200),
  ('Gómez Palacio - Cuauhtémoc', 6000, 1200),
  ('Gómez Palacio - Del Bosque', 6000, 1200),
  ('Gómez Palacio - Deportiva', 6000, 1200),
  ('Gómez Palacio - División del Norte', 6000, 1200),
  ('Gómez Palacio - Doroteo Arango', 6000, 1200),
  ('Gómez Palacio - Ejidal', 6000, 1200),
  ('Gómez Palacio - El Centenario', 6000, 1200),
  ('Gómez Palacio - El Manantial', 6000, 1200),
  ('Gómez Palacio - El Paraíso', 6000, 1200),
  ('Gómez Palacio - El Polvorón', 6000, 1200),
  ('Gómez Palacio - Ernesto Herrera Zavala', 6000, 1200),
  ('Gómez Palacio - Expo Gómez Palacio', 6000, 1200),
  ('Gómez Palacio - Felipe Carrillo Puerto', 6000, 1200),
  ('Gómez Palacio - Francisco González de La Vega', 6000, 1200),
  ('Gómez Palacio - Francisco Pérez Ríos', 6000, 1200),
  ('Gómez Palacio - Guadalupe Victoria', 6000, 1200),
  ('Gómez Palacio - Hijos de Campesinos', 6000, 1200),
  ('Gómez Palacio - Hortensias', 6000, 1200),
  ('Gómez Palacio - Héctor Mayagoitia Domínguez', 6000, 1200),
  ('Gómez Palacio - Independencia', 6000, 1200),
  ('Gómez Palacio - INFONAVIT José Campillo Sainz', 6000, 1200),
  ('Gómez Palacio - Jacinto Canek', 6000, 1200),
  ('Gómez Palacio - Jardín', 6000, 1200),
  ('Gómez Palacio - José Rebollo Acosta', 6000, 1200),
  ('Gómez Palacio - La Central', 6000, 1200),
  ('Gómez Palacio - La Herradura', 6000, 1200),
  ('Gómez Palacio - Las Agavias', 6000, 1200),
  ('Gómez Palacio - Las Flores', 6000, 1200),
  ('Gómez Palacio - Las Fuentes', 6000, 1200),
  ('Gómez Palacio - Las Granjas', 6000, 1200),
  ('Gómez Palacio - Loma Real', 6000, 1200),
  ('Gómez Palacio - Los Viñedos', 6000, 1200),
  ('Gómez Palacio - María Inés Mata de Rendón', 6000, 1200),
  ('Gómez Palacio - Miguel Hidalgo', 6000, 1200),
  ('Gómez Palacio - Morales', 6000, 1200),
  ('Gómez Palacio - Mutualismo', 6000, 1200),
  ('Gómez Palacio - Nicolás Fernández', 6000, 1200),
  ('Gómez Palacio - Niños Héroes', 6000, 1200),
  ('Gómez Palacio - Noas', 6000, 1200),
  ('Gómez Palacio - Nueva los Ángeles', 6000, 1200),
  ('Gómez Palacio - Octaviano Rendón', 6000, 1200),
  ('Gómez Palacio - Otilio Montaño', 6000, 1200),
  ('Gómez Palacio - Pensiones', 6000, 1200),
  ('Gómez Palacio - Pequeña Propiedad la Encantada', 6000, 1200),
  ('Gómez Palacio - Primavera', 6000, 1200),
  ('Gómez Palacio - Pánfilo Natera', 6000, 1200),
  ('Gómez Palacio - Rafael Castellanos', 6000, 1200),
  ('Gómez Palacio - Rebollo Acosta', 6000, 1200),
  ('Gómez Palacio - Rinconada del Parque', 6000, 1200),
  ('Gómez Palacio - Rinconada Nápoles', 6000, 1200),
  ('Gómez Palacio - Rinconadas Hamburgo', 6000, 1200),
  ('Gómez Palacio - Rincón del Pedregal', 6000, 1200),
  ('Gómez Palacio - Rincón del Pedregal 2', 6000, 1200),
  ('Gómez Palacio - Rincón Dorado', 6000, 1200),
  ('Gómez Palacio - Roberto Fierro', 6000, 1200),
  ('Gómez Palacio - Sacramento', 6000, 1200),
  ('Gómez Palacio - Salvador Nava Marínez', 6000, 1200),
  ('Gómez Palacio - San Patricio', 6000, 1200),
  ('Gómez Palacio - San Ángel', 6000, 1200),
  ('Gómez Palacio - Tierra Blanca', 6000, 1200),
  ('Gómez Palacio - Tierra y Libertad', 6000, 1200),
  ('Gómez Palacio - Valle Azul', 6000, 1200),
  ('Gómez Palacio - Valle del Guadiana', 6000, 1200),
  ('Gómez Palacio - Veredas de Santa Rita', 6000, 1200),
  ('Gómez Palacio - Villa Alejandra', 6000, 1200),
  ('Gómez Palacio - Villa del Mar', 6000, 1200),
  ('Gómez Palacio - Villas San Antonio', 6000, 1200),
  ('Gómez Palacio - Zona Industrial y Secciones', 6000, 1200),
  ('Gómez Palacio - 6 de Octubre', 3500, 450),
  ('Gómez Palacio - Agrícola La Popular', 3500, 450),
  ('Gómez Palacio - Aquiles Serdán', 3500, 450),
  ('Gómez Palacio - Arturo Martínez Adame', 3500, 450),
  ('Gómez Palacio - Bella Unión', 3500, 450),
  ('Gómez Palacio - Berlín', 3500, 450),
  ('Gómez Palacio - Buendía', 3500, 450),
  ('Gómez Palacio - California', 3500, 450),
  ('Gómez Palacio - Chihuahuita (chihuahuita Nuevo)', 3500, 450),
  ('Gómez Palacio - Colonia Establera San Francisco', 3500, 450),
  ('Gómez Palacio - Competencia', 3500, 450),
  ('Gómez Palacio - Cuba', 3500, 450),
  ('Gómez Palacio - Dinamita', 3500, 450),
  ('Gómez Palacio - Dolores', 3500, 450),
  ('Gómez Palacio - El Barro', 3500, 450),
  ('Gómez Palacio - El Castillo', 3500, 450),
  ('Gómez Palacio - El Compás', 3500, 450),
  ('Gómez Palacio - El Junco', 3500, 450),
  ('Gómez Palacio - El Paraíso (Ejido)', 3500, 450),
  ('Gómez Palacio - El Quemado', 3500, 450),
  ('Gómez Palacio - El Recuerdo', 3500, 450),
  ('Gómez Palacio - El Retoño', 3500, 450),
  ('Gómez Palacio - El Rincón de Santa Cruz', 3500, 450),
  ('Gómez Palacio - El Triunfo', 3500, 450),
  ('Gómez Palacio - El Valle de Eureka', 3500, 450),
  ('Gómez Palacio - El Vergelito', 3500, 450),
  ('Gómez Palacio - Eureka de Media Luna (eureka)', 3500, 450),
  ('Gómez Palacio - Glorieta', 3500, 450),
  ('Gómez Palacio - Independencia (Ejido)', 3500, 450),
  ('Gómez Palacio - Jabonoso', 3500, 450),
  ('Gómez Palacio - Jerusalén', 3500, 450),
  ('Gómez Palacio - Jolo (19 de Octubre)', 3500, 450),
  ('Gómez Palacio - José María Morelos y Pavón', 3500, 450),
  ('Gómez Palacio - La Luz', 3500, 450),
  ('Gómez Palacio - La Paz', 3500, 450),
  ('Gómez Palacio - La Plata', 3500, 450),
  ('Gómez Palacio - La Tehua', 3500, 450),
  ('Gómez Palacio - La Vega', 3500, 450),
  ('Gómez Palacio - Las Huertas', 3500, 450),
  ('Gómez Palacio - Las Masitas', 3500, 450),
  ('Gómez Palacio - Las Playas', 3500, 450),
  ('Gómez Palacio - Los Ángeles', 3500, 450),
  ('Gómez Palacio - María Antonieta', 3500, 450),
  ('Gómez Palacio - Noe', 3500, 450),
  ('Gómez Palacio - Nuevo Jericó', 3500, 450),
  ('Gómez Palacio - Numancia', 3500, 450),
  ('Gómez Palacio - Providencia', 3500, 450),
  ('Gómez Palacio - Pueblo Nuevo (el Siete)', 3500, 450),
  ('Gómez Palacio - Puente de La Torreña', 3500, 450),
  ('Gómez Palacio - Reforma', 3500, 450),
  ('Gómez Palacio - Rinconada', 3500, 450),
  ('Gómez Palacio - Santa Clara', 3500, 450),
  ('Gómez Palacio - Santa Cruz Luján', 3500, 450),
  ('Gómez Palacio - Urbi Villa del Cedro', 3500, 450),
  ('Gómez Palacio - Viñedo', 3500, 450),
  -- Lerdo
  ('Lerdo - Cerrada Los Reyes', 11000, 4000),
  ('Lerdo - Club de Leones (La Lomita)', 11000, 4000),
  ('Lerdo - Villa de las Flores', 11000, 4000),
  ('Lerdo - Ampliación Lucio Cabañas', 8000, 2000),
  ('Lerdo - Bega', 8000, 2000),
  ('Lerdo - Carmen Carreón', 8000, 2000),
  ('Lerdo - Castilagua', 8000, 2000),
  ('Lerdo - Cerrada el Rosario', 8000, 2000),
  ('Lerdo - Cerrada Las Margaritas', 8000, 2000),
  ('Lerdo - Cerrada San Andrés', 8000, 2000),
  ('Lerdo - Cipreses', 8000, 2000),
  ('Lerdo - Conjunto Habitacional Cerrada San Mateo', 8000, 2000),
  ('Lerdo - Del Valle', 8000, 2000),
  ('Lerdo - Huerto Escondido', 8000, 2000),
  ('Lerdo - Javier Mina', 8000, 2000),
  ('Lerdo - José Revueltas', 8000, 2000),
  ('Lerdo - Los Doctores', 8000, 2000),
  ('Lerdo - Los Pinos', 8000, 2000),
  ('Lerdo - Lucio Cabañas', 8000, 2000),
  ('Lerdo - Luis Longoria', 8000, 2000),
  ('Lerdo - Montebello', 8000, 2000),
  ('Lerdo - Mártires del 68', 8000, 2000),
  ('Lerdo - Primavera', 8000, 2000),
  ('Lerdo - Privada Las Palmas', 8000, 2000),
  ('Lerdo - Quintas San Isidro', 8000, 2000),
  ('Lerdo - Residencial Jardines', 8000, 2000),
  ('Lerdo - Reyes Esquivel', 8000, 2000),
  ('Lerdo - Rincón del Periférico', 8000, 2000),
  ('Lerdo - Rincón las Huertas', 8000, 2000),
  ('Lerdo - San Antonio', 8000, 2000),
  ('Lerdo - San Daniel', 8000, 2000),
  ('Lerdo - San Felipe', 8000, 2000),
  ('Lerdo - San Gregorio', 8000, 2000),
  ('Lerdo - San Juan', 8000, 2000),
  ('Lerdo - San Ángel', 8000, 2000),
  ('Lerdo - Simón Zamora', 8000, 2000),
  ('Lerdo - 1 de Mayo', 5800, 900),
  ('Lerdo - Ampliación Las Flores', 5800, 900),
  ('Lerdo - Ampliación San Isidro', 5800, 900),
  ('Lerdo - Arboledas', 5800, 900),
  ('Lerdo - Armando del Castillo Franco', 5800, 900),
  ('Lerdo - Cerrada de Los Puentes', 5800, 900),
  ('Lerdo - Cesar G. Meraz', 5800, 900),
  ('Lerdo - Del Parque', 5800, 900),
  ('Lerdo - El Amparo', 5800, 900),
  ('Lerdo - El Cambio', 5800, 900),
  ('Lerdo - El Edén', 5800, 900),
  ('Lerdo - Fco. Sarabia', 5800, 900),
  ('Lerdo - Filiberto García M', 5800, 900),
  ('Lerdo - Genaro Vázquez', 5800, 900),
  ('Lerdo - Jardines de Lerdo', 5800, 900),
  ('Lerdo - La Reina', 5800, 900),
  ('Lerdo - La Rueda', 5800, 900),
  ('Lerdo - Las Ladrilleras', 5800, 900),
  ('Lerdo - Las Palmas', 5800, 900),
  ('Lerdo - Los Laureles', 5800, 900),
  ('Lerdo - Lázaro Cárdenas', 5800, 900),
  ('Lerdo - Mayagoitia', 5800, 900),
  ('Lerdo - Niños Héroes', 5800, 900),
  ('Lerdo - Nogales', 5800, 900),
  ('Lerdo - Nueva Rosita', 5800, 900),
  ('Lerdo - Nuevo Jerusalén', 5800, 900),
  ('Lerdo - Nva. Jerusalem', 5800, 900),
  ('Lerdo - Privada Rincón Lerdense', 5800, 900),
  ('Lerdo - Providencia', 5800, 900),
  ('Lerdo - Prudencia Jáuregui', 5800, 900),
  ('Lerdo - Rev. Emiliano Zapata', 5800, 900),
  ('Lerdo - Roberto Fierro', 5800, 900),
  ('Lerdo - Rosales', 5800, 900),
  ('Lerdo - Rosales II', 5800, 900),
  ('Lerdo - Sacramento', 5800, 900),
  ('Lerdo - Samaniego', 5800, 900),
  ('Lerdo - San Juanito', 5800, 900),
  ('Lerdo - U H SARH', 5800, 900),
  ('Lerdo - Unidos Venceremos', 5800, 900),
  ('Lerdo - Valle del Sol', 5800, 900),
  ('Lerdo - Benito Juárez', 3800, 450),
  ('Lerdo - El Polvorín', 3800, 450),
  ('Lerdo - La Carpa', 3800, 450),
  ('Lerdo - La Ermita', 3800, 450),
  ('Lerdo - La Ferrocarrilera', 3800, 450),
  ('Lerdo - La Rinconada', 3800, 450),
  ('Lerdo - 6 de Enero', 2200, 160),
  ('Lerdo - Chocolate', 2200, 160),
  ('Lerdo - El Refugio', 2200, 160),
  ('Lerdo - Javier Rojo Gómez (la Esperanza)', 2200, 160),
  ('Lerdo - La Campana', 2200, 160),
  ('Lerdo - La Gloria', 2200, 160),
  ('Lerdo - La Unión', 2200, 160),
  ('Lerdo - Las Piedras', 2200, 160),
  ('Lerdo - Monterrey', 2200, 160),
  ('Lerdo - Nuevo Graseros', 2200, 160),
  ('Lerdo - Rancho Grande (3 Hermanas) (Propiedad Privada)', 2200, 160),
  ('Lerdo - Río Nasas', 2200, 160),
  ('Lerdo - Salamanca', 2200, 160),
  ('Lerdo - San Carlos', 2200, 160),
  ('Lerdo - Santa Anita', 2200, 160)
on conflict (name) do nothing;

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

  -- Mensajes que llegaron por la página de un asesor (0164): también va ese asesor.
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

-- ─────────────────────────────────────────────
-- Aviso push cuando una propiedad le encaja a un prospecto (2026-12-01)
--
-- Mi día ya muestra «Propiedades nuevas para tus prospectos», pero hay que abrir el panel para verlo. La Edge Function
-- `prospecto-coincidencias` corre cada hora (solo de 8 am a 8 pm, hora de México) y avisa por push al asesor cuando entra una
-- propiedad nueva —o baja de precio— que le encaja a alguno de sus prospectos abiertos (los criterios de «qué busca» del prospecto;
-- la misma coincidencia de la pantalla Prospectos). Los prospectos sin asesor van a la oficina. Un solo push por asesor con todo lo
-- suyo. `property_match_pushes` recuerda qué novedad ya se avisó para no repetirla.
--
-- La pantalla funciona sin esto: el push solo es el aviso al teléfono; sin la función desplegada, o sin activar las notificaciones
-- en el dispositivo, el asesor ve la lista dentro del panel.
-- ⚠️ ORDEN: desplegar la función `prospecto-coincidencias` (sin verificar JWT, como las demás de cron) ANTES de correr este SQL, y
-- tener ya desplegada la versión actual de `enviar-push` (la que entiende advisorId y office).
-- ⚠️ Requiere la migración 0118 (rol de solo lectura: is_read_only_admin()) y la 0124 (cron_secret_for).
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

create table if not exists property_match_pushes (
  property_id uuid not null references properties(id) on delete cascade,
  kind text not null check (kind in ('new', 'priceDrop')),
  event_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (property_id, kind, event_at)
);

-- Solo la usa la función con la service role key (se salta RLS): con RLS activa y sin políticas, nadie más la lee ni la escribe.
alter table property_match_pushes enable row level security;

-- Cada hora en el minuto 15 (la función misma descarta lo que cae fuera de 8 am a 8 pm).
select cron.schedule(
  'prospecto-coincidencias',
  '15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/prospecto-coincidencias',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('prospecto-coincidencias')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Rol de «solo lectura» (migración 0118): toda tabla lleva sus tres políticas restrictivas, también esta (aunque solo la toque la
-- función con la service role key, que no pasa por RLS).
drop policy if exists "Solo lectura: no inserta" on property_match_pushes;
create policy "Solo lectura: no inserta" on property_match_pushes as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_match_pushes;
create policy "Solo lectura: no modifica" on property_match_pushes as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_match_pushes;
create policy "Solo lectura: no borra" on property_match_pushes as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- ─────────────────────────────────────────────
-- «Nosotros» con historia, certificaciones y foto (2026-12-23)
--
-- Se capturan en /admin/sitio y, mientras estén vacías, el sitio no muestra su espacio:
-- · Tres textos más en la lista de la 0157: `about.history`, `about.credentials` (una por renglón) y `about.photoCaption`.
--   La función es la misma de la 0157 con esas tres llaves; la lista y los límites son los de src/lib/siteTexts.js.
-- · La foto: `site_settings`, clave `about_photo` ({ "url": "https://…" } o {} si no hay), en el bucket público `site-photos`.
--   Solo sube y borra el equipo con el apartado `sitio`.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function site_texts_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  limits constant jsonb := jsonb_build_object(
    'hero.title', 120, 'hero.subtitle', 300,
    'home.tools.eyebrow', 60, 'home.tools.title', 120,
    'home.sell.eyebrow', 60, 'home.sell.title', 120, 'home.sell.text', 400, 'home.sell.cta', 60, 'home.sell.ctaSecondary', 60,
    'home.seoTitle', 70, 'home.seoDescription', 200,
    'about.title', 80, 'about.intro', 800, 'about.mission', 600, 'about.vision', 600, 'about.values', 300, 'about.paymentMethodsBody', 500,
    'about.history', 1500, 'about.credentials', 600, 'about.photoCaption', 140
  );
  lang record;
  item record;
begin
  if jsonb_typeof(p_value) <> 'object' then return false; end if;
  for lang in select key, value from jsonb_each(p_value) loop
    if lang.key not in ('es', 'en') or jsonb_typeof(lang.value) <> 'object' then return false; end if;
    for item in select key, value from jsonb_each(lang.value) loop
      if not limits ? item.key then return false; end if;
      if jsonb_typeof(item.value) <> 'string' then return false; end if;
      if length(item.value #>> '{}') > (limits ->> item.key)::int then return false; end if;
      if (item.value #>> '{}') ~ '(\{\{|\}\}|\$t\()' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table site_settings drop constraint if exists site_settings_about_photo_check;
alter table site_settings add constraint site_settings_about_photo_check check (
  key <> 'about_photo'
  or value = '{}'::jsonb
  or coalesce(jsonb_typeof(value -> 'url') = 'string' and value ->> 'url' ~ '^https://' and length(value ->> 'url') <= 500, false)
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view site photos" on storage.objects;
create policy "Public can view site photos" on storage.objects
  for select using (bucket_id = 'site-photos');

drop policy if exists "Personal con sitio sube fotos del sitio" on storage.objects;
create policy "Personal con sitio sube fotos del sitio" on storage.objects
  for insert with check (bucket_id = 'site-photos' and has_admin_section('sitio'));

drop policy if exists "Personal con sitio borra fotos del sitio" on storage.objects;
create policy "Personal con sitio borra fotos del sitio" on storage.objects
  for delete using (bucket_id = 'site-photos' and has_admin_section('sitio'));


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


-- ─────────────────────────────────────────────
-- No perder datos del panel (2026-12-29)
-- Auditoría 986, 1006, 1017, 1039, 1080 y 1161.
-- · Papelera de clientes y mensajes (`deleted_at`) y de documentos de clientes (tabla aparte, para que el portal y los
--   demás lectores no vean lo borrado). Nada se borra solo: se restaura o se borra para siempre desde la papelera.
-- · Las ventas guardan el precio de lista del día en que se registran: cambiar el precio después no mueve la utilidad.
-- · Siempre queda al menos una persona con el apartado «roles».
-- · El recordatorio de WhatsApp al cliente se revisa cada hora (antes una vez al día, a las 6 de la tarde).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Clientes ──
alter table clients add column if not exists deleted_at timestamptz;
create index if not exists idx_clients_deleted on clients (deleted_at) where deleted_at is not null;

-- Las columnas nuevas de una vista van al final, así que `create or replace` basta.
create or replace view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, (contrasena_portal is not null) as tiene_contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa, financiamiento,
  fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
  dh_apellido_paterno, dh_apellido_materno, dh_nombres, dh_curp, dh_rfc,
  dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal,
  dh_telefono_casa, dh_telefono_trabajo, dh_telefono_celular,
  tags, purchase_date, deleted_at
from clients;
grant select on clients_decrypted to authenticated;

-- Mandar a la papelera apaga el enlace del portal de ese cliente (al restaurar se crea uno nuevo si hace falta).
create or replace function client_trashed_revokes_portal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update client_portal_tokens set active = false where client_id = new.id and active;
  return new;
end;
$$;

drop trigger if exists trg_client_trashed on clients;
create trigger trg_client_trashed after update of deleted_at on clients
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function client_trashed_revokes_portal();

-- El aviso de «este contacto ya existe» no cuenta a los clientes de la papelera.
do $$
declare
  def text;
begin
  select pg_get_functiondef(p.oid) into def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'find_contact_duplicates';
  assert def is not null, 'no existe la función find_contact_duplicates';
  if def !~ 'c\.deleted_at is null' then
    def := regexp_replace(def, 'from clients c(\s+)where \(', 'from clients c\1where c.deleted_at is null and (');
    assert def ~ 'c\.deleted_at is null', 'no se pudo actualizar find_contact_duplicates';
    execute def;
  end if;
end $$;

-- ── Mensajes ──
alter table contact_messages add column if not exists deleted_at timestamptz;
create index if not exists idx_contact_messages_deleted on contact_messages (deleted_at) where deleted_at is not null;

-- ── Documentos de clientes ──
-- La fila completa se guarda como jsonb: así las columnas que se agreguen después a client_documents también se conservan.
create table if not exists client_documents_trash (
  id uuid primary key,
  client_id uuid not null references clients(id) on delete cascade,
  file_path text,
  data jsonb not null,
  deleted_at timestamptz not null default now()
);
create index if not exists idx_client_documents_trash_client on client_documents_trash (client_id, deleted_at desc);

alter table client_documents_trash enable row level security;
revoke all on client_documents_trash from anon;
drop policy if exists "Rol con apartado clientes maneja client_documents_trash" on client_documents_trash;
create policy "Rol con apartado clientes maneja client_documents_trash" on client_documents_trash for all to authenticated
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));
drop policy if exists "Dos pasos para datos sensibles" on client_documents_trash;
create policy "Dos pasos para datos sensibles" on client_documents_trash as restrictive for all to authenticated
  using (mfa_ok()) with check (mfa_ok());
drop policy if exists "Solo lectura: no inserta" on client_documents_trash;
create policy "Solo lectura: no inserta" on client_documents_trash as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_documents_trash;
create policy "Solo lectura: no modifica" on client_documents_trash as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_documents_trash;
create policy "Solo lectura: no borra" on client_documents_trash as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- Mover entre las dos tablas en una sola operación. Con los permisos de quien llama (las políticas de arriba aplican).
create or replace function trash_client_document(p_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  d client_documents;
begin
  delete from client_documents where id = p_id returning * into d;
  if d.id is null then
    raise exception 'No se encontró el documento o no tienes acceso' using errcode = '42501';
  end if;
  insert into client_documents_trash (id, client_id, file_path, data) values (d.id, d.client_id, d.file_path, to_jsonb(d));
end;
$$;

create or replace function restore_client_document(p_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  t client_documents_trash;
begin
  delete from client_documents_trash where id = p_id returning * into t;
  if t.id is null then
    raise exception 'No se encontró el documento o no tienes acceso' using errcode = '42501';
  end if;
  insert into client_documents select * from jsonb_populate_record(null::client_documents, t.data);
end;
$$;

revoke all on function trash_client_document(uuid) from public, anon;
revoke all on function restore_client_document(uuid) from public, anon;
grant execute on function trash_client_document(uuid) to authenticated;
grant execute on function restore_client_document(uuid) to authenticated;

-- La papelera no alarga la conservación de la papelería: lo que cumple los 3 años también se depura ahí.
create or replace function papeleria_vencida()
returns table (kind text, id uuid, client_id uuid, bucket text, file_path text, last_activity timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') and not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;

  return query
  select 'documento'::text, d.id, d.client_id, 'client-documents'::text, d.file_path, _client_last_activity(d.client_id)
  from client_documents d
  where _client_last_activity(d.client_id) < now() - papeleria_retention()
  union all
  select 'documento_papelera'::text, d.id, d.client_id, 'client-documents'::text, d.file_path, _client_last_activity(d.client_id)
  from client_documents_trash d
  where _client_last_activity(d.client_id) < now() - papeleria_retention()
  union all
  -- Expedientes de avalúo de la Agenda: con cliente, cuenta su actividad; sin cliente, la fecha de la cita (o de la subida).
  select 'expediente'::text, e.id, a.client_id, 'agenda-expedientes'::text, e.file_path,
         case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
  from agenda_expedientes e
  join agenda_citas a on a.id = e.cita_id
  where case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
        < now() - papeleria_retention();
end;
$$;

revoke all on function papeleria_vencida() from public, anon;
grant execute on function papeleria_vencida() to authenticated, service_role;

-- ── Precio de lista al vender ──
alter table ventas add column if not exists precio_lista numeric;

create or replace function venta_freeze_list_price()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.precio_lista is null then
    select price into new.precio_lista from properties where id = new.property_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_venta_list_price on ventas;
create trigger trg_venta_list_price before insert on ventas
  for each row execute function venta_freeze_list_price();

-- Las ventas que ya estaban se quedan con el precio que tiene hoy la propiedad (el que ya usaban los reportes).
update ventas v set precio_lista = p.price from properties p where p.id = v.property_id and v.precio_lista is null;

-- La pantalla de Utilidad necesita leer ese precio.
drop policy if exists "Rol con apartado liquidaciones lee ventas" on ventas;
create policy "Rol con apartado liquidaciones lee ventas" on ventas for select to authenticated
  using (has_admin_section('liquidaciones'));

-- ── Siempre queda un administrador ──
create or replace function keep_one_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Dos personas quitándose a la vez esperan turno.
  perform pg_advisory_xact_lock(hashtext('keep_one_admin'));
  if not exists (
    select 1 from admin_access aa join admin_roles ar on ar.id = aa.role_id where 'roles' = any(ar.sections)
  ) then
    raise exception 'Debe quedar al menos un administrador: antes da ese permiso a otra persona' using errcode = '23514';
  end if;
  return null;
end;
$$;

create or replace function admin_access_was_admin(p_role_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from admin_roles where id = p_role_id and 'roles' = any(sections)) $$;

drop trigger if exists trg_keep_one_admin_delete on admin_access;
create trigger trg_keep_one_admin_delete after delete on admin_access
  for each row when (admin_access_was_admin(old.role_id)) execute function keep_one_admin();
drop trigger if exists trg_keep_one_admin_update on admin_access;
create trigger trg_keep_one_admin_update after update of role_id on admin_access
  for each row when (admin_access_was_admin(old.role_id)) execute function keep_one_admin();
drop trigger if exists trg_keep_one_admin_role on admin_roles;
create trigger trg_keep_one_admin_role after update of sections on admin_roles
  for each row when ('roles' = any(old.sections) and not ('roles' = any(new.sections))) execute function keep_one_admin();

-- ── Recordatorio de cita por WhatsApp: cada hora ──
-- La función decide según la hora de México qué toca (ver supabase/functions/agenda-recordatorio-cliente).
select cron.schedule(
  'agenda-recordatorio-cliente',
  '0 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/agenda-recordatorio-cliente',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('agenda-recordatorio-cliente')
    ),
    body := '{}'::jsonb
  );
  $$
);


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


-- ─────────────────────────────────────────────
-- Portada del blog: descripción y pie de foto (2026-12-29)
-- La descripción la leen los lectores de pantalla y Google; el pie sale debajo de la foto. (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table blog_posts add column if not exists cover_alt text;
alter table blog_posts add column if not exists cover_caption text;


-- ─────────────────────────────────────────────
-- Ver y pausar una alerta desde su enlace de baja (2026-12-29)
-- La página de baja dice cuál alerta es y permite pausarla 30 días. Solo responde a quien tiene el token del enlace; no entrega
-- nombre ni teléfono. ⚠️ Antes de pausar alertas, volver a publicar la función «alertas-propiedades» (la que respeta la pausa).
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table property_alerts add column if not exists paused_until timestamptz;

create or replace function alert_describe(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('kind', a.kind, 'criteria', a.criteria, 'property', p.title, 'active', a.active, 'paused_until', a.paused_until)
  from property_alerts a
  left join properties p on p.id = a.property_id and p.active = true
  where a.unsubscribe_token = p_token;
$$;

create or replace function alert_pause(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare until_date timestamptz := now() + interval '30 days';
begin
  update property_alerts set paused_until = until_date where unsubscribe_token = p_token and active = true;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'paused_until', until_date);
end;
$$;

revoke all on function alert_describe(text) from public;
revoke all on function alert_pause(text) from public;
grant execute on function alert_describe(text) to anon, authenticated;
grant execute on function alert_pause(text) to anon, authenticated;


-- ─────────────────────────────────────────────
-- Quién y cuándo pidió confirmar una cita (2026-12-29)
-- Desde «Mi día» se pide la confirmación por WhatsApp y no quedaba marca: dos personas podían escribirle al mismo cliente.
-- Sin correr esto se sigue escribiendo igual; solo no se ve quién ya lo hizo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas add column if not exists confirm_asked_at timestamptz;
alter table agenda_citas add column if not exists confirm_asked_by text;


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


-- ─────────────────────────────────────────────
-- Historial y avisos que faltaban en el panel (2026-12-29)
-- Quién editó una propiedad, por qué se mandó a la papelera, dónde está publicada, historial de precios de unidades, segunda
-- búsqueda de un prospecto, aviso al nuevo asesor, registro de exportaciones, resultado de las alertas, nombre del personal,
-- informes mensuales en una sola consulta y captura de pantalla al reportar un problema.
-- Sin correr esto el panel sigue funcionando; solo faltan esos datos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists second_search jsonb;
alter table property_alerts add column if not exists last_send_at timestamptz;
alter table property_alerts add column if not exists last_send_error text;
alter table admin_access add column if not exists display_name text;

create table if not exists property_trash_notes (
  property_id uuid primary key references properties(id) on delete cascade,
  reason text not null,
  actor text default auth.email(),
  at timestamptz not null default now()
);
alter table property_trash_notes enable row level security;
drop policy if exists "Quien maneja propiedades anota la papelera" on property_trash_notes;
create policy "Quien maneja propiedades anota la papelera" on property_trash_notes for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on property_trash_notes;
create policy "Solo lectura: no inserta" on property_trash_notes as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_trash_notes;
create policy "Solo lectura: no modifica" on property_trash_notes as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_trash_notes;
create policy "Solo lectura: no borra" on property_trash_notes as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create table if not exists property_publications (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  channel text not null,
  url text,
  since date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists idx_property_publications_property on property_publications(property_id);
alter table property_publications enable row level security;
drop policy if exists "Quien maneja propiedades anota dónde está publicada" on property_publications;
create policy "Quien maneja propiedades anota dónde está publicada" on property_publications for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on property_publications;
create policy "Solo lectura: no inserta" on property_publications as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_publications;
create policy "Solo lectura: no modifica" on property_publications as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_publications;
create policy "Solo lectura: no borra" on property_publications as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create table if not exists development_price_log (
  id bigint generated always as identity primary key,
  development_id uuid not null references developments(id) on delete cascade,
  unit text not null,
  old_price numeric,
  new_price numeric,
  actor text,
  at timestamptz not null default now()
);
create index if not exists idx_development_price_log on development_price_log(development_id, at desc);
alter table development_price_log enable row level security;
drop policy if exists "Quien maneja propiedades ve precios de unidades" on development_price_log;
create policy "Quien maneja propiedades ve precios de unidades" on development_price_log for select using (has_admin_section('propiedades'));
revoke insert, update, delete, truncate on development_price_log from anon, authenticated;

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on development_price_log;
create policy "Solo lectura: no inserta" on development_price_log as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on development_price_log;
create policy "Solo lectura: no modifica" on development_price_log as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on development_price_log;
create policy "Solo lectura: no borra" on development_price_log as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function log_development_prices() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into development_price_log (development_id, unit, old_price, new_price, actor)
  select new.id, n.u ->> 'number', (o.u ->> 'price')::numeric, (n.u ->> 'price')::numeric, auth.email()
  from jsonb_array_elements(coalesce(new.units, '[]'::jsonb)) n(u)
  join jsonb_array_elements(coalesce(old.units, '[]'::jsonb)) o(u) on o.u ->> 'number' = n.u ->> 'number'
  where (o.u ->> 'price') is distinct from (n.u ->> 'price');
  return new;
end $$;
revoke execute on function log_development_prices() from public, anon, authenticated;
drop trigger if exists trg_log_development_prices on developments;
create trigger trg_log_development_prices after update of units on developments
for each row execute function log_development_prices();

-- Quién cambió qué en una propiedad (sale del registro de actividad, que solo ve el apartado Roles).
create or replace function get_property_edits(p_id uuid)
returns table (at timestamptz, actor text, action text, changed text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_admin_section('propiedades') or has_admin_section('naves_industriales')) then
    raise exception 'Sin acceso al apartado Propiedades' using errcode = '42501';
  end if;
  return query
    select a.at, a.actor, a.action, a.changed from audit_log a
    where a.table_name in ('properties', 'property_advisors') and a.row_id = p_id::text
    order by a.at desc limit 200;
end $$;
revoke all on function get_property_edits(uuid) from public, anon;
grant execute on function get_property_edits(uuid) to authenticated;

-- Descargas de datos personales en Actividad.
alter table audit_log drop constraint if exists audit_log_action_check;
alter table audit_log add constraint audit_log_action_check check (action in ('INSERT', 'UPDATE', 'DELETE', 'EXPORT'));
create or replace function log_data_export(p_table text, p_count int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_table <> 'clients' or not has_admin_section('clientes') or is_read_only_admin() then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  insert into audit_log (actor, table_name, action, label) values (auth.email(), p_table, 'EXPORT', greatest(p_count, 0)::text || ' registros');
end $$;
revoke all on function log_data_export(text, int) from public, anon;
grant execute on function log_data_export(text, int) to authenticated;

-- Los informes del mes en una sola consulta.
create or replace function visit_reports(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_admin_section('visitas') then
    raise exception 'Sin acceso al apartado Visitas' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(i, _visit_report_payload(i)) from unnest(p_ids) i), '{}'::jsonb);
end $$;
revoke all on function visit_reports(uuid[]) from public, anon;
grant execute on function visit_reports(uuid[]) to authenticated;

-- Al reasignar un prospecto, el nuevo asesor recibe el aviso en su teléfono con los últimos contactos.
create or replace function notify_prospect_reassigned() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  recent text;
begin
  if new.advisor_id is not null and new.advisor_id is distinct from old.advisor_id then
    begin
      select string_agg(concat_ws(': ', c.channel, c.note), ' · ' order by c.at desc) into recent
      from (select channel, note, at from prospecto_contactos where prospecto_id = new.id order by at desc limit 2) c;
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object(
          'advisorId', new.advisor_id,
          'title', 'Te asignaron un prospecto: ' || new.name,
          'body', left(coalesce(recent, new.looking_for, 'Todavía sin contactos anotados.'), 150),
          'url', '/admin/prospectos/' || new.id
        )
      );
    exception when others then
      raise warning 'No se pudo avisar la reasignación: %', sqlerrm; -- el cambio de asesor se guarda igual
    end;
  end if;
  return new;
end $$;
revoke execute on function notify_prospect_reassigned() from public, anon, authenticated;
drop trigger if exists trg_notify_prospect_reassigned on prospectos;
create trigger trg_notify_prospect_reassigned after update of advisor_id on prospectos
for each row execute function notify_prospect_reassigned();

-- Capturas al reportar un problema: las sube cualquiera del equipo y solo las ve el apartado Roles.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('problem-screenshots', 'problem-screenshots', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "El equipo sube capturas de problemas" on storage.objects;
create policy "El equipo sube capturas de problemas" on storage.objects for insert to authenticated
  with check (bucket_id = 'problem-screenshots' and exists (select 1 from admin_access a where a.email = lower(auth.email())));
drop policy if exists "El apartado roles ve capturas de problemas" on storage.objects;
create policy "El apartado roles ve capturas de problemas" on storage.objects for select to authenticated
  using (bucket_id = 'problem-screenshots' and has_admin_section('roles'));


-- ─────────────────────────────────────────────
-- Secretaría, testimonios, bitácora, comisiones, solicitudes y accesos (2026-12-29)
-- Auditoría 1072, 1078, 1108, 1109, 1141, 1162, 1164, 1165, 1166, 1167, 1169, 1174 y 1175.
-- Solo agrega columnas y funciones: nada se borra ni cambia lo ya capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Secretaría: llave ligada a la propiedad, devolución prometida, correcciones con constancia y firma ──
alter table secretaria_llaves add column if not exists property_id uuid references properties(id) on delete set null;
alter table secretaria_llaves add column if not exists due_at timestamptz;
alter table secretaria_llaves add column if not exists signature text check (signature is null or char_length(signature) <= 300000);
alter table secretaria_llaves add column if not exists edits jsonb not null default '[]';
alter table secretaria_documentos add column if not exists signature text check (signature is null or char_length(signature) <= 300000);
alter table secretaria_documentos add column if not exists edits jsonb not null default '[]';

-- Cada corrección deja quién, cuándo y cómo estaba antes (la devolución de una llave no es una corrección).
create or replace function secretaria_keep_edit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  skip text[] := array['edits', 'signature', 'returned_at', 'signed_reception'];
  antes jsonb;
begin
  select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb) into antes
  from jsonb_each(to_jsonb(old) - skip) o
  where (to_jsonb(new) -> o.key) is distinct from o.value;
  new.edits := old.edits;
  if antes <> '{}'::jsonb then
    new.edits := old.edits || jsonb_build_object('at', now(), 'by', auth.email(), 'before', antes);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_secretaria_edit on secretaria_llaves;
create trigger trg_secretaria_edit before update on secretaria_llaves for each row execute function secretaria_keep_edit();
drop trigger if exists trg_secretaria_edit on secretaria_documentos;
create trigger trg_secretaria_edit before update on secretaria_documentos for each row execute function secretaria_keep_edit();

-- ── Testimonios: autorización para publicar, orden y destacado ──
alter table testimonials add column if not exists consent_on date;
alter table testimonials add column if not exists sort_order integer not null default 0;
alter table testimonials add column if not exists featured boolean not null default false;

-- ── Bitácora: proveedor, forma de pago y reembolso ──
alter table property_log add column if not exists proveedor text check (proveedor is null or char_length(proveedor) <= 120);
alter table property_log add column if not exists forma_pago text check (forma_pago is null or forma_pago in ('efectivo', 'transferencia', 'tarjeta', 'cheque'));
alter table property_log add column if not exists reembolsado boolean not null default false;

-- ── Comisiones: cómo se pagó ──
alter table commissions add column if not exists paid_method text check (paid_method is null or paid_method in ('efectivo', 'transferencia', 'tarjeta', 'cheque'));
alter table commissions add column if not exists paid_reference text check (paid_reference is null or char_length(paid_reference) <= 120);

-- ── Gastos: una cotización corregida es una versión nueva; la anterior se conserva ──
alter table expense_reports add column if not exists replaces_id uuid references expense_reports(id) on delete set null;

-- ── Avalúo y crédito: en qué van ──
alter table solicitudes_avaluo add column if not exists estatus text not null default 'pedido' check (estatus in ('pedido', 'visita', 'entregado', 'cancelado'));
alter table solicitudes_avaluo add column if not exists valuador text check (valuador is null or char_length(valuador) <= 120);
alter table solicitudes_avaluo add column if not exists costo numeric check (costo is null or costo >= 0);
alter table solicitudes_avaluo add column if not exists fecha_prometida date;
alter table solicitudes_credito add column if not exists estatus text not null default 'capturada' check (estatus in ('capturada', 'ingresada', 'dictaminada', 'firmada', 'rechazada'));
alter table solicitudes_credito add column if not exists seguimiento_el date;
alter table solicitudes_credito add column if not exists prospecto_id uuid references prospectos(id) on delete set null;

-- ── Derechos ARCO: rectificación y oposición, con fecha límite y estado ──
alter table arco_requests drop constraint if exists arco_requests_kind_check;
alter table arco_requests add constraint arco_requests_kind_check check (kind in ('acceso', 'cancelacion', 'rectificacion', 'oposicion'));
alter table arco_requests add column if not exists status text not null default 'atendida' check (status in ('abierta', 'atendida'));
alter table arco_requests add column if not exists due_on date;

-- 20 días hábiles (sin contar sábados ni domingos; los festivos no se descuentan, así la fecha nunca queda más tarde de lo debido).
create or replace function arco_fecha_limite(p_desde date)
returns date
language sql
immutable
as $$
  select d::date from generate_series(p_desde + 1, p_desde + 40, interval '1 day') as g(d)
  where extract(isodow from d) < 6 order by d offset 19 limit 1;
$$;

create or replace function arco_registrar(p_query text, p_kind text)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e text;
  p text;
  nuevo uuid;
begin
  if is_read_only_admin() then raise exception 'Tu rol es de solo lectura' using errcode = '42501'; end if;
  perform arco_guard();
  if p_kind not in ('rectificacion', 'oposicion') then
    raise exception 'Tipo de solicitud no válido' using errcode = '22023';
  end if;
  select o_email, o_phone into e, p from arco_parse(p_query);
  insert into arco_requests (kind, subject_hash, performed_by, status, due_on)
  values (p_kind, encode(sha256(convert_to(coalesce(e, p), 'utf8')), 'hex'), arco_actor(), 'abierta', arco_fecha_limite((now() at time zone 'America/Monterrey')::date))
  returning id into nuevo;
  return nuevo;
end;
$$;

create or replace function arco_atender(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if is_read_only_admin() then raise exception 'Tu rol es de solo lectura' using errcode = '42501'; end if;
  perform arco_guard();
  update arco_requests set status = 'atendida' where id = p_id;
end;
$$;

revoke execute on function arco_fecha_limite(date) from public, anon;
revoke execute on function arco_registrar(text, text), arco_atender(uuid) from public, anon;
grant execute on function arco_registrar(text, text), arco_atender(uuid) to authenticated;

-- ── Accesos: cuándo entró cada quien por última vez (solo para quien maneja los accesos) ──
create or replace function admin_last_sign_ins()
returns table (email text, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select lower(a.email), max(u.last_sign_in_at)
  from admin_access a join auth.users u on lower(u.email) = lower(a.email)
  where has_admin_section('roles')
  group by 1;
$$;

revoke execute on function admin_last_sign_ins() from public, anon;
grant execute on function admin_last_sign_ins() to authenticated;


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


-- ─────────────────────────────────────────────
-- Utilidad, firmantes, aviso de firma, rentas, lecturas del blog y días cerrados (2026-12-29)
-- Auditoría 1083, 1099, 1105, 1126, 1154 y 1173.
-- Solo agrega columnas, tablas y avisos: nada se borra ni cambia lo ya capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Utilidad: quién cambió los números y cuáles eran (1083) ──
create table if not exists liquidacion_history (
  id bigint generated always as identity primary key,
  property_id uuid not null references properties(id) on delete cascade,
  changed_at timestamptz not null default now(),
  changed_by text,
  before jsonb not null
);
create index if not exists idx_liquidacion_history on liquidacion_history (property_id, changed_at desc);
alter table liquidacion_history enable row level security;
drop policy if exists "Rol con apartado liquidaciones ve los cambios" on liquidacion_history;
create policy "Rol con apartado liquidaciones ve los cambios" on liquidacion_history for select using (has_admin_section('liquidaciones'));
revoke insert, update, delete, truncate on liquidacion_history from anon, authenticated;
grant select on liquidacion_history to authenticated;
drop policy if exists "Solo lectura: no inserta" on liquidacion_history;
create policy "Solo lectura: no inserta" on liquidacion_history as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on liquidacion_history;
create policy "Solo lectura: no modifica" on liquidacion_history as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on liquidacion_history;
create policy "Solo lectura: no borra" on liquidacion_history as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function liquidacion_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  antes jsonb;
begin
  select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb) into antes
  from jsonb_each(to_jsonb(old) - array['updated_at', 'usuario_actualizo']) o
  where (to_jsonb(new) -> o.key) is distinct from o.value;
  if antes <> '{}'::jsonb then
    insert into liquidacion_history (property_id, changed_by, before) values (old.property_id, auth.email(), antes);
  end if;
  return new;
end;
$$;
revoke execute on function liquidacion_keep_history() from public, anon, authenticated;
drop trigger if exists trg_liquidacion_history on liquidaciones;
create trigger trg_liquidacion_history before update on liquidaciones for each row execute function liquidacion_keep_history();

-- ── Firmas: varios firmantes del mismo documento (1099) ──
alter table signing_requests add column if not exists group_id uuid;
grant update (group_id) on signing_requests to authenticated;

-- ── Firmas: aviso al teléfono en cuanto el cliente firma (1105) ──
create or replace function signing_notify_signed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'firmado' and old.status is distinct from 'firmado' then
    -- El aviso nunca estorba la firma: si algo falla, la firma se guarda igual.
    begin
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object('section', 'documentos_legales', 'title', 'Documento firmado',
                                   'body', left(new.signer_name || ' firmó ' || new.title, 150), 'url', '/admin/firmas')
      );
    exception when others then
      null;
    end;
  end if;
  return new;
end;
$$;
revoke execute on function signing_notify_signed() from public, anon, authenticated;
drop trigger if exists trg_signing_notify_signed on signing_requests;
create trigger trg_signing_notify_signed after update on signing_requests for each row execute function signing_notify_signed();

-- ── Rentas: cuándo vence cada una (1126) ──
alter table ventas add column if not exists lease_end date;

-- ── Blog: cuántas personas leyeron cada artículo (1173) ──
create table if not exists blog_post_views (
  post_id uuid not null references blog_posts(id) on delete cascade,
  visitor_id uuid not null,
  viewed_on date not null default current_date,
  primary key (post_id, visitor_id, viewed_on)
);
alter table blog_post_views enable row level security;
drop policy if exists "Rol con apartado blog ve las lecturas" on blog_post_views;
create policy "Rol con apartado blog ve las lecturas" on blog_post_views for select using (has_admin_section('blog'));
revoke insert, update, delete, truncate on blog_post_views from anon, authenticated;
grant select on blog_post_views to authenticated;
drop policy if exists "Solo lectura: no inserta" on blog_post_views;
create policy "Solo lectura: no inserta" on blog_post_views as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on blog_post_views;
create policy "Solo lectura: no modifica" on blog_post_views as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on blog_post_views;
create policy "Solo lectura: no borra" on blog_post_views as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function record_blog_view(p_slug text, p_visitor_id uuid)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  -- La visita del propio equipo no cuenta.
  insert into blog_post_views (post_id, visitor_id)
  select id, p_visitor_id from blog_posts
  where slug = p_slug and published and p_visitor_id is not null and coalesce(auth.role(), 'anon') <> 'authenticated'
  on conflict do nothing;
$$;
revoke all on function record_blog_view(text, uuid) from public;
grant execute on function record_blog_view(text, uuid) to anon, authenticated;

create or replace function blog_view_counts()
returns table (post_id uuid, readers bigint)
language sql
stable
security definer
set search_path = public
as $$
  select v.post_id, count(distinct v.visitor_id) from blog_post_views v where has_admin_section('blog') group by v.post_id;
$$;
revoke all on function blog_view_counts() from public, anon;
grant execute on function blog_view_counts() to authenticated;

-- ── Visitas: sin horarios en los días cerrados de la oficina (1154) ──
create or replace function visit_free_slots(p_advisor_id uuid, p_from date, p_to date, p_exclude_cita uuid default null)
returns table (fecha date, hora time)
language plpgsql
security definer
set search_path = public
as $$
declare
  s advisor_visit_settings;
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  earliest timestamp;
  slot_len interval;
  i int;
  d date;
  w record;
  slot_start timestamp;
begin
  select * into s from advisor_visit_settings where advisor_id = p_advisor_id;
  if not found or not s.enabled then return; end if;

  earliest := now_mx + make_interval(hours => s.min_notice_hours);
  slot_len := make_interval(mins => s.slot_minutes);
  p_from := greatest(p_from, now_mx::date);
  p_to := least(p_to, now_mx::date + s.horizon_days);

  for i in 0 .. (p_to - p_from) loop
    d := p_from + i;
    if exists (select 1 from advisor_time_off o where o.advisor_id = p_advisor_id and d between o.fecha_inicio and o.fecha_fin) then
      continue;
    end if;
    -- 1154: días cerrados para toda la oficina (Sitio → datos del negocio).
    if exists (select 1 from site_settings st where st.key = 'office' and coalesce(st.value -> 'closed', '[]'::jsonb) ? to_char(d, 'YYYY-MM-DD')) then
      continue;
    end if;

    for w in
      select a.start_time, a.end_time from advisor_availability a
      where a.advisor_id = p_advisor_id and a.weekday = extract(dow from d)::int
      order by a.start_time
    loop
      slot_start := d + w.start_time;
      while slot_start + slot_len <= d + w.end_time loop
        if slot_start >= earliest and not exists (
          select 1 from agenda_citas c
          where c.advisor_id = p_advisor_id
            and c.fecha = d
            and c.hora is not null
            and c.status <> 'cancelada'
            and (p_exclude_cita is null or c.id <> p_exclude_cita)
            and (d + c.hora) < slot_start + slot_len
            and (d + c.hora) + make_interval(mins => c.duracion_min) > slot_start
        ) then
          fecha := d;
          hora := slot_start::time;
          return next;
        end if;
        slot_start := slot_start + slot_len;
      end loop;
    end loop;
  end loop;
end;
$$;

revoke all on function visit_free_slots(uuid, date, date, uuid) from public;


-- ─────────────────────────────────────────────
-- Expediente compartido con enlace que vence y resumen diario por correo (2026-12-29)
-- Auditoría 1122 y 1159.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Enlaces del expediente para el notario o el banco (1122) ──
-- El enlace solo no basta: hace falta el código de 6 números, que se muestra una vez. A los 5 códigos mal se bloquea.
create table if not exists client_file_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  client_id uuid not null references clients(id) on delete cascade,
  label text check (label is null or char_length(label) <= 120),
  code_hash text not null,
  failed_attempts int not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_client_file_shares on client_file_shares (client_id, created_at desc);
create table if not exists client_file_share_opens (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references client_file_shares(id) on delete cascade,
  opened_at timestamptz not null default now(),
  ip text
);
create index if not exists idx_client_file_share_opens on client_file_share_opens (share_id, opened_at desc);

alter table client_file_shares enable row level security;
alter table client_file_share_opens enable row level security;
revoke insert, update, delete, truncate on client_file_shares, client_file_share_opens from anon, authenticated;
grant select on client_file_shares, client_file_share_opens to authenticated;
grant update (revoked_at) on client_file_shares to authenticated;

drop policy if exists "Clientes ve sus enlaces de expediente" on client_file_shares;
create policy "Clientes ve sus enlaces de expediente" on client_file_shares for select using (has_admin_section('clientes'));
drop policy if exists "Clientes revoca enlaces de expediente" on client_file_shares;
create policy "Clientes revoca enlaces de expediente" on client_file_shares for update using (has_admin_section('clientes')) with check (has_admin_section('clientes'));
drop policy if exists "Clientes ve quién abrió el expediente" on client_file_share_opens;
create policy "Clientes ve quién abrió el expediente" on client_file_share_opens for select using (has_admin_section('clientes'));
drop policy if exists "Dos pasos para datos sensibles" on client_file_shares;
create policy "Dos pasos para datos sensibles" on client_file_shares as restrictive for all to authenticated using (mfa_ok()) with check (mfa_ok());
drop policy if exists "Solo lectura: no inserta" on client_file_shares;
create policy "Solo lectura: no inserta" on client_file_shares as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_file_shares;
create policy "Solo lectura: no modifica" on client_file_shares as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_file_shares;
create policy "Solo lectura: no borra" on client_file_shares as restrictive for delete to authenticated using (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no inserta" on client_file_share_opens;
create policy "Solo lectura: no inserta" on client_file_share_opens as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_file_share_opens;
create policy "Solo lectura: no modifica" on client_file_share_opens as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_file_share_opens;
create policy "Solo lectura: no borra" on client_file_share_opens as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function client_share_create(p_client_id uuid, p_days int default 7, p_label text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  new_code text := _signing_new_code();
  r client_file_shares;
begin
  if not has_admin_section('clientes') or not mfa_ok() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if is_read_only_admin() then
    raise exception 'Tu rol es de solo lectura' using errcode = '42501';
  end if;
  insert into client_file_shares (client_id, label, code_hash, expires_at, created_by)
  values (p_client_id, nullif(left(btrim(coalesce(p_label, '')), 120), ''), 'pending', now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 30))), auth.email())
  returning * into r;
  update client_file_shares set code_hash = _signing_code_hash(r.token, new_code) where id = r.id;
  return jsonb_build_object('token', r.token, 'code', new_code, 'expires_at', r.expires_at);
end;
$$;
revoke execute on function client_share_create(uuid, int, text) from public, anon;
grant execute on function client_share_create(uuid, int, text) to authenticated;

-- Solo la función del servidor (service role) valida el código y anota quién abrió.
create or replace function client_share_open(p_token text, p_code text, p_ip text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r client_file_shares;
begin
  select * into r from client_file_shares where token = p_token for update;
  -- Inexistente, vencido o revocado se contestan igual.
  if not found or r.revoked_at is not null or r.expires_at <= now() then return jsonb_build_object('error', 'not_found'); end if;
  if r.failed_attempts >= 5 then return jsonb_build_object('error', 'locked'); end if;
  if r.code_hash <> _signing_code_hash(p_token, p_code) then
    update client_file_shares set failed_attempts = failed_attempts + 1 where id = r.id;
    return jsonb_build_object('error', 'invalid_code');
  end if;
  insert into client_file_share_opens (share_id, ip) values (r.id, left(p_ip, 60));
  return jsonb_build_object('client_id', r.client_id, 'expires_at', r.expires_at);
end;
$$;
revoke execute on function client_share_open(text, text, text) from public, anon, authenticated;
grant execute on function client_share_open(text, text, text) to service_role;

-- ── Resumen diario por correo para quien lo pida en «Mis avisos» (1159): 8:00 a. m. de México ──
select cron.schedule(
  'resumen-correo-diario',
  '0 14 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/resumen-correo-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('resumen-correo-diario')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- 1060: el folio de cada inspección nueva es consecutivo (INSP-00001) y ya no cambia.
-- Los folios que ya se emitieron se quedan como están.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create sequence if not exists property_inspection_folio_seq;
revoke all on sequence property_inspection_folio_seq from public, anon, authenticated;

create or replace function property_inspection_set_folio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n bigint;
begin
  if tg_op = 'UPDATE' then
    new.folio := old.folio;
    return new;
  end if;
  if coalesce(trim(new.folio), '') = '' then
    loop
      n := nextval('property_inspection_folio_seq');
      new.folio := 'INSP-' || case when n < 100000 then lpad(n::text, 5, '0') else n::text end;
      exit when not exists (select 1 from property_inspections where folio = new.folio);
    end loop;
  elsif new.folio ~ '^INSP-[0-9]{5,9}$' then
    -- Al restaurar un respaldo llegan folios ya emitidos: el contador sigue desde el mayor.
    n := substring(new.folio from 6)::bigint;
    perform setval('property_inspection_folio_seq', greatest(n, (select last_value from property_inspection_folio_seq)));
  end if;
  return new;
end $$;

revoke all on function property_inspection_set_folio() from public, anon, authenticated;

drop trigger if exists property_inspection_folio on property_inspections;
create trigger property_inspection_folio before insert or update on property_inspections
  for each row execute function property_inspection_set_folio();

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

-- ── Anotar como aplicadas (para llevar la cuenta con `npm run db:migrate`) ──
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('0120', 'seguridad_lectura_publica_correo_del_staff_y_limites_por_ip'),
  ('0121', 'plantilla_membretada_solo_para_roles_con_acceso'),
  ('0122', 'ubicacion_aproximada_por_propiedad_coordenadas_exactas_solo_para_el_'),
  ('0123', 'enlaces_con_token_vigencia_visible_y_el_informe_del_vendedor_'),
  ('0124', 'un_secreto_distinto_por_funcion_programada_derivado_del_maestro'),
  ('0125', 'papeleria_de_clientes_se_conserva_3_anos_y_despues_se_depura'),
  ('0126', 'vistas_por_ip_limites_de_mensajes_novedades_sin_llave_maestra_y_conteo_sin_vendidas'),
  ('0127', 'derechos_arco_consultar_y_borrar_los_datos_de_una_persona'),
  ('0128', 'estatus_rentada_para_propiedades_en_renta'),
  ('0129', 'depuracion_de_chats_mensajes_prospectos_y_contratos'),
  ('0130', 'las_vistas_de_una_ficha_no_cuentan_al_equipo_ni_a_los_robots'),
  ('0131', 'indices_para_lo_que_mas_se_consulta'),
  ('0132', 'updated_at_de_propiedades_lo_pone_la_base'),
  ('0133', 'mas_datos_en_la_propiedad_terreno_y_construccion_mantenimien'),
  ('0134', 'propiedades_destacar_a_mano_papelera_archivar_vendidas_propi'),
  ('0135', 'conteo_de_propiedades_por_zona_y_nombres_en_ingles_de_amenid'),
  ('0136', 'fotos_con_descripcion_y_espacio_y_tipo_de_cita_en_la_agenda'),
  ('0137', 'blog_categoria_etiquetas_autor_seo_version_en_ingles_y_publi'),
  ('0138', 'testimonios_con_foto_video_fecha_origen_y_propiedad'),
  ('0139', 'clientes_con_etiquetas_y_fecha_de_compra'),
  ('0140', 'prospectos_con_tipo_de_credito_monto_preaprobado_urgencia_y'),
  ('0141', 'mensajes_con_spam_y_bloqueo_plantillas_editables_y_novedades'),
  ('0142', 'ventas_con_fuente_y_precio_de_cierre'),
  ('0143', 'firmas_con_visto_abierto_y_recordatorios'),
  ('0144', 'citas_en_serie_y_no_avisar_la_baja_de_precio'),
  ('0145', 'ajustes_del_sitio_con_interruptor_de_temporada'),
  ('0146', 'avisame_si_se_libera_una_propiedad_apartada'),
  ('0147', 'ciudades_del_sitio_editables'),
  ('0148', 'renombrar_una_zona_de_una_sola_vez'),
  ('0149', 'historial_de_precios_de_materiales'),
  ('0150', 'casas_abiertas'),
  ('0151', 'preferencias_de_avisos_por_usuario'),
  ('0152', 'operaciones_compartidas_con_otras_inmobiliarias'),
  ('0153', 'enlace_de_avance_de_obra_para_el_cliente'),
  ('0154', 'rol_de_solo_lectura_en_las_tablas_y_funciones_nuevas'),
  ('0155', 'datos_del_negocio_editables_validados_en_la_base'),
  ('0156', 'la_operacion_de_venta_se_llama_venta_y_no_compra'),
  ('0157', 'textos_del_sitio_editables_validados_en_la_base'),
  ('0158', 'privadas_residenciales_en_desarrollos'),
  ('0159', 'formas_de_pago_y_apartados_de_desarrollos'),
  ('0160', 'contrasena_del_portal_solo_con_permiso_y_domicilio_por_parte'),
  ('0161', 'locales_comerciales_con_apartado_propio'),
  ('0162', 'zonas_por_colonia_francisco_i_madero_san_pedro_y_matamoros'),
  ('0163', 'colonias_faltantes_de_torreon_gomez_palacio_y_lerdo'),
  ('0164', 'pagina_y_tarjeta_digital_del_asesor'),
  ('0165', 'aviso_push_cuando_una_propiedad_le_encaja_a_un_prospecto'),
  ('0166', 'nosotros_con_historia_certificaciones_y_foto'),
  ('0167', 'ultima_vez_que_funciono_cada_envio_automatico'),
  ('0168', 'no_perder_datos_del_panel'),
  ('0169', 'orden_del_equipo_en_nosotros'),
  ('0170', 'descripcion_y_pie_de_la_portada_del_blog'),
  ('0171', 'ver_y_pausar_una_alerta'),
  ('0172', 'quien_y_cuando_pidio_confirmar_una_cita'),
  ('0173', 'campos_que_faltaban_en_el_panel'),
  ('0174', 'historial_y_avisos_del_panel'),
  ('0175', 'secretaria_testimonios_bitacora_comisiones_solicitudes_y_acc'),
  ('0176', 'tarifas_plantillas_metas_reporte_actividad_y_tramites'),
  ('0177', 'utilidad_firmantes_rentas_blog_y_dias_cerrados'),
  ('0178', 'expediente_compartido_y_resumen_por_correo'),
  ('0179', 'folio_de_inspeccion_consecutivo'),
  ('0180', 'cada_mensaje_del_sitio_se_vuelve_prospecto_solo')
on conflict (version) do nothing;

-- Comprobación: debe devolver 0180 (la última versión anotada).
select max(version) as ultima_migracion_anotada from supabase_migrations.schema_migrations;
