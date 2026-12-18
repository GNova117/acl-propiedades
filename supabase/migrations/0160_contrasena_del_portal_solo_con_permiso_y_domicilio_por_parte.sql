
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
