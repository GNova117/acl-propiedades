-- Firmas con «visto / abierto» y recordatorios (0141).
begin;

insert into signing_requests (token, title, signer_name, document_b64, doc_sha256, code_hash, expires_at)
values (repeat('a', 64), 'Contrato vigente', 'Ana', 'JVBERi0=', repeat('0', 64), _signing_code_hash(repeat('a', 64), '123456'), now() + interval '3 days');
insert into signing_requests (token, title, signer_name, document_b64, doc_sha256, code_hash, expires_at)
values (repeat('b', 64), 'Contrato vencido', 'Beto', 'JVBERi0=', repeat('0', 64), 'x', now() - interval '1 day');

do $$
declare r jsonb; v timestamptz;
begin
  assert (select viewed_at is null and opened_at is null and reminder_count = 0 and last_reminder_at is null from signing_requests where token = repeat('a', 64)), 'parten sin visto ni abierto';

  -- Abrir el enlace anota «visto» una sola vez.
  r := signing_info(repeat('a', 64));
  assert r ->> 'status' = 'pendiente' and r ->> 'title' = 'Contrato vigente', 'signing_info sigue respondiendo igual';
  select viewed_at into v from signing_requests where token = repeat('a', 64);
  assert v is not null, 'el enlace queda como visto';
  perform signing_info(repeat('a', 64));
  assert (select viewed_at = v from signing_requests where token = repeat('a', 64)), 'el primer visto no se pisa';
  assert (select opened_at is null from signing_requests where token = repeat('a', 64)), 'ver el enlace no es abrir el documento';

  -- Un enlace vencido o inexistente no cuenta como visto.
  assert signing_info(repeat('b', 64)) ->> 'status' = 'expirado', 'vencido se reporta vencido';
  assert (select viewed_at is null from signing_requests where token = repeat('b', 64)), 'un enlace vencido no se anota como visto';
  assert signing_info(repeat('9', 64)) is null, 'token inexistente = null';

  -- Código malo: no abre; código bueno: anota «abierto».
  r := signing_open(repeat('a', 64), '000000');
  assert r ->> 'error' = 'invalid_code', 'código malo no abre';
  assert (select opened_at is null from signing_requests where token = repeat('a', 64)), 'código malo no anota abierto';
  r := signing_open(repeat('a', 64), '123456');
  assert r ->> 'title' = 'Contrato vigente' and r ->> 'document_b64' is not null, 'código bueno abre el documento';
  assert (select opened_at is not null from signing_requests where token = repeat('a', 64)), 'código bueno anota abierto';
end $$;

-- El personal anota recordatorios; no puede tocar el visto ni el abierto.
set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
do $$
declare ok boolean;
begin
  begin update signing_requests set viewed_at = null where token = repeat('a', 64); ok := true; exception when insufficient_privilege then ok := false; end;
  assert not ok, 'el personal no puede borrar el visto';
  begin update signing_requests set opened_at = null where token = repeat('a', 64); ok := true; exception when insufficient_privilege then ok := false; end;
  assert not ok, 'el personal no puede borrar el abierto';
end $$;
reset role;

rollback;
