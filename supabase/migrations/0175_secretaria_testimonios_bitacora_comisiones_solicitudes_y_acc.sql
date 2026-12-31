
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
