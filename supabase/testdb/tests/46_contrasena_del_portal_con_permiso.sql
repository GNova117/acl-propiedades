-- Contraseña del portal de crédito del cliente (0160): se guarda cifrada; la lista/ficha (clients_decrypted) ya no la trae,
-- solo si hay una; verla es el permiso «contrasenas_portal» (de entrada solo el rol admin), una por una y con registro de
-- quién la vio; el rol de solo lectura nunca la ve; guardar null la conserva y "" la borra. Y el enlace de registro guarda el
-- domicilio por partes.
begin;

insert into admin_access (email, role_id) values
  ('jefa46@ejemplo.mx', (select id from admin_roles where slug = 'admin')),
  ('asesor46@ejemplo.mx', (select id from admin_roles where slug = 'asesores')),
  ('visita46@ejemplo.mx', (select id from admin_roles where slug = 'visita'));
-- Aunque a la visita le den los dos apartados, es de solo lectura: no la ve.
update admin_roles set sections = sections || array['clientes', 'contrasenas_portal'] where slug = 'visita';

insert into clients (id, name, type, financiamiento, contrasena_portal) values
  ('00000000-0000-0000-0000-000000004601', 'Ana Prueba', 'comprador', 'infonavit', 'Secreta#1'),
  ('00000000-0000-0000-0000-000000004602', 'Beto Prueba', 'comprador', 'bancario', null);
insert into perfilamientos_comprador (id, cliente_id, nombre, fecha_nacimiento, domicilio, contrasena_portal) values
  ('00000000-0000-0000-0000-000000004611', '00000000-0000-0000-0000-000000004601', 'Ana Prueba', '1990-01-01', 'Calle 1', 'DelPerfil#1');

do $$
declare
  missing text;
begin
  assert (select 'contrasenas_portal' = any(sections) from admin_roles where slug = 'admin'), 'el rol admin trae el permiso nuevo';
  assert not (select 'contrasenas_portal' = any(sections) from admin_roles where slug = 'asesores'), 'el rol asesores no lo trae';
  assert (select left(contrasena_portal, 6) = 'encv1:' from clients where id = '00000000-0000-0000-0000-000000004601'), 'se guarda cifrada';

  -- La vista trae TODAS las columnas de clients menos la contraseña (si no, al editar se pierden datos, como pasó con
  -- las etiquetas y la fecha de compra), y no la trae a ella. `profile` (jsonb de 0005) queda fuera: la base de producción
  -- no la tiene (su tabla es anterior a 0005) y la vista fallaría allí.
  select string_agg(c.column_name, ', ') into missing
  from information_schema.columns c
  where c.table_schema = 'public' and c.table_name = 'clients' and c.column_name not in ('contrasena_portal', 'profile')
    and not exists (
      select 1 from information_schema.columns v
      where v.table_schema = 'public' and v.table_name = 'clients_decrypted' and v.column_name = c.column_name
    );
  assert missing is null, 'faltan en clients_decrypted (agrégalas a la vista): ' || coalesce(missing, '');
  assert not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clients_decrypted' and column_name = 'contrasena_portal'),
    'clients_decrypted no debe traer la contraseña';
  assert exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clients_decrypted' and column_name = 'tiene_contrasena_portal'),
    'clients_decrypted dice si tiene contraseña';
end $$;

-- ── Asesor (tiene «clientes», no «contrasenas_portal») ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000004601","email":"asesor46@ejemplo.mx","role":"authenticated"}', true);
do $$
begin
  assert (select tiene_contrasena_portal from clients_decrypted where id = '00000000-0000-0000-0000-000000004601'), 'el asesor ve que tiene contraseña';
  assert not (select tiene_contrasena_portal from clients_decrypted where id = '00000000-0000-0000-0000-000000004602'), 'y que el otro no tiene';
  assert (select contrasena_portal from perfilamientos_comprador_decrypted where id = '00000000-0000-0000-0000-000000004611') is null,
    'en el perfilamiento la recibe vacía';
  begin
    perform client_portal_password('00000000-0000-0000-0000-000000004601');
    assert false, 'el asesor sin el permiso no debe poder verla';
  exception when insufficient_privilege then
    null;
  end;
  assert (select count(*) from client_portal_password_views) = 0, 'el asesor no ve quién consultó contraseñas';
  begin
    insert into client_portal_password_views (client_id, viewed_by) values ('00000000-0000-0000-0000-000000004601', 'falso@ejemplo.mx');
    assert false, 'nadie escribe directo en el registro de consultas';
  exception when insufficient_privilege then
    null;
  end;

  -- Guardar el cliente sin tocar la contraseña (null, como lo manda la pantalla) la conserva; capturar una nueva sí puede.
  update clients set name = 'Ana Prueba López', contrasena_portal = null where id = '00000000-0000-0000-0000-000000004601';
  update perfilamientos_comprador set nombre = 'Ana P.', contrasena_portal = null where id = '00000000-0000-0000-0000-000000004611';
  update clients set contrasena_portal = 'Nueva#2' where id = '00000000-0000-0000-0000-000000004602';
end $$;
reset role;

do $$
begin
  assert (select _decrypt_portal_password(contrasena_portal) is null from clients where id = '00000000-0000-0000-0000-000000004601'),
    'sin sesión de alguien con permiso, descifrar regresa null';
  assert (select extensions.pgp_sym_decrypt(decode(substring(contrasena_portal from 7), 'base64'), 'frase-de-prueba-larga-y-aleatoria') from clients where id = '00000000-0000-0000-0000-000000004601') = 'Secreta#1',
    'guardar con null conservó la contraseña del cliente';
  assert (select extensions.pgp_sym_decrypt(decode(substring(contrasena_portal from 7), 'base64'), 'frase-de-prueba-larga-y-aleatoria') from perfilamientos_comprador where id = '00000000-0000-0000-0000-000000004611') = 'DelPerfil#1',
    'guardar con null conservó la del perfilamiento';
  assert (select left(contrasena_portal, 6) = 'encv1:' from clients where id = '00000000-0000-0000-0000-000000004602'), 'la nueva del asesor también se cifra';
end $$;

-- ── Visita (solo lectura, aunque tenga los dos apartados) ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000004602","email":"visita46@ejemplo.mx","role":"authenticated"}', true);
do $$
begin
  assert not can_view_portal_passwords(), 'la visita no puede ver contraseñas';
  begin
    perform client_portal_password('00000000-0000-0000-0000-000000004601');
    assert false, 'la visita no debe poder verla';
  exception when insufficient_privilege then
    null;
  end;
  assert (select contrasena_portal from perfilamientos_comprador_decrypted where id = '00000000-0000-0000-0000-000000004611') is null,
    'la visita recibe vacía la del perfilamiento';
end $$;
reset role;

-- ── Administrador (tiene el permiso) ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000004603","email":"jefa46@ejemplo.mx","role":"authenticated"}', true);
do $$
begin
  assert can_view_portal_passwords(), 'el administrador puede ver contraseñas';
  assert client_portal_password('00000000-0000-0000-0000-000000004601') = 'Secreta#1', 'el administrador ve la contraseña en claro';
  assert client_portal_password('00000000-0000-0000-0000-000000004602') = 'Nueva#2', 'y la que capturó el asesor';
  assert (select contrasena_portal from perfilamientos_comprador_decrypted where id = '00000000-0000-0000-0000-000000004611') = 'DelPerfil#1',
    'y la del perfilamiento';
  assert (select count(*) from client_portal_password_views where viewed_by = 'jefa46@ejemplo.mx') = 2, 'cada consulta queda registrada';
  assert (select count(*) from client_portal_password_views where client_id = '00000000-0000-0000-0000-000000004601') = 1, 'con el cliente consultado';

  -- "" la borra
  update clients set contrasena_portal = '' where id = '00000000-0000-0000-0000-000000004602';
  assert not (select tiene_contrasena_portal from clients_decrypted where id = '00000000-0000-0000-0000-000000004602'), 'una cadena vacía la borra';
  assert client_portal_password('00000000-0000-0000-0000-000000004602') is null, 'sin contraseña regresa null';
  assert (select count(*) from client_portal_password_views) = 2, 'pedir una que no existe no deja registro';
end $$;
reset role;

-- ── Enlace de registro: domicilio por partes ──
insert into client_intake_links (token, type, created_by) values (repeat('9', 32), 'comprador', 'asesor@acl.mx');
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true), set_config('request.headers', '{"x-forwarded-for":"10.46.0.1","user-agent":"UA prueba"}', true);
do $$
declare r jsonb;
begin
  r := client_intake_submit(repeat('9', 32), $j${
    "name":"Carla Domicilio","phone":"6181234567","dh_calle_numero":"av. juárez 120","dh_colonia":"centro",
    "dh_municipio":"durango","dh_estado":"durango","dh_codigo_postal":"34 000","dh_telefono_casa":"6188000000",
    "razon_social":"AUTOMOTRIZ ELFER, S.A. DE C.V.","registro_patronal":"A4081503104","tel_empresa":"6181112233"
  }$j$, 'v1');
  assert r = '{"ok":true}'::jsonb, 'el registro con domicilio por partes responde ok: ' || r::text;
end $$;
reset role;

do $$
declare c clients;
begin
  select * into c from clients where name = 'Carla Domicilio';
  assert c.dh_calle_numero = 'AV. JUÁREZ 120' and c.dh_colonia = 'CENTRO' and c.dh_municipio = 'DURANGO' and c.dh_estado = 'DURANGO',
    'las partes del domicilio se guardan en mayúsculas';
  assert c.dh_codigo_postal = '34000', 'el C.P. queda en 5 dígitos';
  assert c.dh_telefono_casa = '6188000000', 'el teléfono de casa se guarda';
  assert c.domicilio = 'AV. JUÁREZ 120, CENTRO, DURANGO, DURANGO, C.P. 34000', 'sin domicilio de una línea se arma con las partes: ' || coalesce(c.domicilio, 'null');
  assert c.razon_social = 'AUTOMOTRIZ ELFER, S.A. DE C.V.' and c.registro_patronal = 'A4081503104', 'la empresa se guarda como llega';
end $$;

rollback;
