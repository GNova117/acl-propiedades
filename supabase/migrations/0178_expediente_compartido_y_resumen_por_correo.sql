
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
