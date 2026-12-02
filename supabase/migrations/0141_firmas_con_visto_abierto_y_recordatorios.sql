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
