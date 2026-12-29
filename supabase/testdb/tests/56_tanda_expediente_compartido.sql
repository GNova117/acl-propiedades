-- 0172: el enlace del expediente pide código, se bloquea y anota quién abrió.
begin;

insert into clients (id, name, type) values ('00000000-0000-0000-0000-000000005601', 'Cliente 56', 'comprador');
insert into client_file_shares (client_id, token, code_hash, expires_at)
values ('00000000-0000-0000-0000-000000005601', repeat('a', 64), _signing_code_hash(repeat('a', 64), '123456'), now() + interval '1 day');

do $$
declare
  t text := repeat('a', 64);
  i int;
begin
  assert client_share_open(t, '000000') ->> 'error' = 'invalid_code', 'código mal';
  assert client_share_open(t, '123456', '10.0.0.1') ->> 'client_id' = '00000000-0000-0000-0000-000000005601', 'abre';
  assert (select count(*) = 1 from client_file_share_opens), 'queda anotado';
  for i in 1..4 loop perform client_share_open(t, '000000'); end loop;
  assert client_share_open(t, '123456') ->> 'error' = 'locked', 'se bloquea';
  update client_file_shares set failed_attempts = 0, revoked_at = now();
  assert client_share_open(t, '123456') ->> 'error' = 'not_found', 'revocado';
  assert not has_function_privilege('anon', 'client_share_open(text, text, text)', 'execute'), 'el público no la llama directo';
end $$;

rollback;
