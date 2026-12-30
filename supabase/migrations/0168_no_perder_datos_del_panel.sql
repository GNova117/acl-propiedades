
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
