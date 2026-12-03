-- Rol de solo lectura (con CUALQUIER apartado): mira lo que se le dio, pero la base de datos no le deja escribir NADA (ni
-- tablas, ni archivos, ni funciones que escriben); los roles normales siguen igual. Además falla si alguna tabla de `public`
-- se queda sin su política de solo lectura o si una función con sesión que escribe no tiene el candado (migraciones 0118 y 0119).
begin;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'abogado@ejemplo.mx'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'jefa@ejemplo.mx'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'asesor@ejemplo.mx'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'auditor@ejemplo.mx');

insert into admin_access (email, role_id) values
  ('abogado@ejemplo.mx', (select id from admin_roles where slug = 'visita')),
  ('jefa@ejemplo.mx', (select id from admin_roles where slug = 'admin')),
  ('asesor@ejemplo.mx', (select id from admin_roles where slug = 'asesores'));

insert into storage.buckets (id, name) values ('property-images', 'property-images') on conflict do nothing;
insert into zones (name, price_per_m2) values ('Zona de prueba', 1000);
insert into properties (title, type, price, area_m2, zone, address, lat, lng, code)
values ('Casa semilla', 'casa', 1500000, 120, 'Zona de prueba', 'Calle 2', 25.5, -103.4, 'SEMILLA-1');
insert into internal_notes (entity_type, entity_id, author_email, body)
values ('property', gen_random_uuid(), 'jefa@ejemplo.mx', 'Nota de una propiedad');

-- ─── El rol «Visita» viene de fábrica y es de solo lectura ───
do $$
begin
  assert (select read_only from admin_roles where slug = 'visita'), 'el rol Visita debe venir marcado como solo lectura';
  assert not (select read_only from admin_roles where slug = 'admin'), 'el administrador nunca es de solo lectura';
end $$;

-- ─── Un rol de solo lectura puede tener cualquier apartado; solo el administrador no puede serlo ───
do $$
begin
  begin
    update admin_roles set read_only = true where slug = 'admin';
    assert false, 'el rol admin no puede marcarse de solo lectura';
  exception when check_violation then null;
  end;
  -- Con apartados «sensibles» y hasta con todos
  insert into admin_roles (slug, name, sections, read_only)
  values ('auditor', 'Auditor', array['propiedades', 'clientes', 'prospectos', 'agenda', 'documentos_legales', 'liquidaciones', 'roles'], true);
  -- y un rol normal con apartados sensibles sigue siendo válido
  insert into admin_roles (slug, name, sections) values ('contabilidad', 'Contabilidad', array['clientes', 'liquidaciones', 'gastos']);
end $$;

insert into admin_access (email, role_id) values ('auditor@ejemplo.mx', (select id from admin_roles where slug = 'auditor'));

insert into clients (id, name, type) values ('cccccccc-0000-0000-0000-000000000001', 'Cliente semilla', 'comprador');
insert into prospectos (id, name) values ('dddddddd-0000-0000-0000-000000000001', 'Prospecto semilla');
insert into internal_notes (entity_type, entity_id, author_email, body)
values ('client', 'cccccccc-0000-0000-0000-000000000001', 'jefa@ejemplo.mx', 'Nota de un cliente');
insert into agenda_citas (titulo, fecha, status, advisor_id) values ('Cita solicitada', current_date + 1, 'solicitada', null);

-- ─── La visita: lee lo suyo, no escribe nada ───
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"abogado@ejemplo.mx","role":"authenticated"}', true);

do $$
declare n int;
begin
  assert is_read_only_admin(), 'la visita debe reconocerse como solo lectura';
  assert has_admin_section('propiedades'), 'la visita sí ve propiedades';
  assert not has_admin_section('clientes'), 'la visita no tiene clientes';
  assert not has_admin_section('liquidaciones'), 'la visita no tiene liquidaciones';

  -- Lee lo público y lo suyo
  assert (select count(*) from zones where name = 'Zona de prueba') = 1, 'la visita puede leer zonas';
  assert exists (select 1 from admin_roles where slug = 'visita'), 'la visita puede leer su rol';

  -- No escribe: ni siquiera en lo que SÍ tiene como apartado (zonas, propiedades, asesores…)
  begin
    insert into zones (name, price_per_m2) values ('Zona nueva', 1);
    assert false, 'la visita no debe poder insertar zonas';
  exception when insufficient_privilege then null;
  end;
  update zones set price_per_m2 = 999999 where name = 'Zona de prueba';
  get diagnostics n = row_count;
  assert n = 0, 'la visita no debe poder modificar zonas (modificó ' || n || ')';
  delete from zones where name = 'Zona de prueba';
  get diagnostics n = row_count;
  assert n = 0, 'la visita no debe poder borrar zonas (borró ' || n || ')';

  begin
    insert into properties (title, type, price, area_m2, zone, address, lat, lng, code)
    values ('Casa de la visita', 'casa', 1, 1, 'Zona de prueba', 'Calle 1', 25.5, -103.4, 'VISITA-1');
    assert false, 'la visita no debe poder insertar propiedades';
  exception when insufficient_privilege then null;
  end;
  update properties set price = 1 where code = 'SEMILLA-1';
  get diagnostics n = row_count;
  assert n = 0, 'la visita no debe poder cambiar el precio de una propiedad (cambió ' || n || ')';

  begin
    insert into storage.objects (bucket_id, name) values ('property-images', 'x/intruso.jpg');
    assert false, 'la visita no debe poder subir archivos';
  exception when insufficient_privilege then null;
  end;

  -- Lo que antes veía «cualquier cuenta con sesión» ahora depende de su apartado: tiene propiedades (ve esa nota), no clientes
  assert (select count(*) from internal_notes where entity_type = 'property') = 1, 'la visita ve las notas de propiedades (tiene ese apartado)';
  assert (select count(*) from internal_notes where entity_type = 'client') = 0, 'la visita no ve las notas de clientes (no tiene ese apartado)';
  assert (select count(*) from clients) = 0, 'la visita no ve clientes';
  assert (select count(*) from admin_access) = 1 and exists (select 1 from admin_access where email = 'abogado@ejemplo.mx'),
    'la visita solo ve su propio acceso, no los correos del equipo';
end $$;

reset role;

-- ─── El auditor: solo lectura con clientes, prospectos, agenda, documentos legales… ve todo eso y no escribe nada ───
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000004","email":"auditor@ejemplo.mx","role":"authenticated"}', true);

do $$
declare n int;
begin
  assert is_read_only_admin(), 'el auditor es de solo lectura';
  assert has_admin_section('clientes') and has_admin_section('prospectos') and has_admin_section('liquidaciones'), 'el auditor tiene esos apartados';

  -- Lee lo sensible que se le dio
  assert (select count(*) from clients) = 1, 'el auditor ve clientes';
  assert (select count(*) from prospectos) = 1, 'el auditor ve prospectos';
  assert (select count(*) from internal_notes where entity_type = 'client') = 1, 'el auditor ve las notas de clientes';
  assert (select count(*) from admin_access) >= 4, 'el auditor ve la lista de accesos (tiene «roles»)';

  -- No escribe en nada de eso
  update clients set name = 'Cambiado' where id = 'cccccccc-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'el auditor no debe poder modificar clientes (modificó ' || n || ')';
  delete from prospectos where id = 'dddddddd-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'el auditor no debe poder borrar prospectos (borró ' || n || ')';
  begin
    insert into clients (name, type) values ('Intruso', 'comprador');
    assert false, 'el auditor no debe poder insertar clientes';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into admin_access (email, role_id) values ('intruso@ejemplo.mx', (select id from admin_roles where slug = 'admin'));
    assert false, 'el auditor no debe poder darse (ni dar) accesos aunque vea «roles»';
  exception when insufficient_privilege then null;
  end;
  update admin_roles set sections = array['propiedades'] where slug = 'auditor';
  get diagnostics n = row_count;
  assert n = 0, 'el auditor no debe poder cambiar roles';

  -- Las funciones con sesión que escriben saltándose RLS también lo rechazan
  begin perform claim_visit_request((select id from agenda_citas where titulo = 'Cita solicitada'), null);
    assert false, 'claim_visit_request debe rechazar al solo lectura';
  exception when insufficient_privilege then null; end;
  begin perform create_agenda_feed_token();
    assert false, 'create_agenda_feed_token debe rechazar al solo lectura';
  exception when insufficient_privilege then null; end;
  begin perform merge_prospects('dddddddd-0000-0000-0000-000000000001', gen_random_uuid());
    assert false, 'merge_prospects debe rechazar al solo lectura';
  exception when insufficient_privilege then null; end;
  begin perform signing_create(null, null, 'x', 'y', 'z', 7);
    assert false, 'signing_create debe rechazar al solo lectura';
  exception when insufficient_privilege then null; end;
  begin perform signing_regenerate_code(gen_random_uuid());
    assert false, 'signing_regenerate_code debe rechazar al solo lectura';
  exception when insufficient_privilege then null; end;
  assert (select status from agenda_citas where titulo = 'Cita solicitada') = 'solicitada', 'la cita solicitada sigue sin tomarse';
end $$;

reset role;

-- ─── El administrador: todo sigue igual ───
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","email":"jefa@ejemplo.mx","role":"authenticated"}', true);

do $$
declare n int;
begin
  assert not is_read_only_admin(), 'el administrador no es de solo lectura';
  insert into zones (name, price_per_m2) values ('Zona del admin', 5);
  update zones set price_per_m2 = 6 where name = 'Zona del admin';
  get diagnostics n = row_count;
  assert n = 1, 'el administrador sí modifica zonas';
  delete from zones where name = 'Zona del admin';
  get diagnostics n = row_count;
  assert n = 1, 'el administrador sí borra zonas';
  assert (select count(*) from internal_notes) = 2, 'el administrador sí ve las notas internas';
  assert (select count(*) from admin_access) >= 3, 'el administrador sí ve todos los accesos';
  assert create_agenda_feed_token() is not null, 'el administrador sí puede usar las funciones con candado';
end $$;

reset role;

-- ─── Un asesor (rol normal con propiedades): sigue pudiendo escribir en lo suyo ───
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","email":"asesor@ejemplo.mx","role":"authenticated"}', true);

do $$
declare n int;
begin
  assert not is_read_only_admin(), 'el asesor no es de solo lectura';
  insert into internal_notes (entity_type, entity_id, author_email, body) values ('property', gen_random_uuid(), 'asesor@ejemplo.mx', 'Nota del asesor');
  assert (select count(*) from internal_notes) = 3, 'el asesor sigue pudiendo escribir y leer notas internas';
  insert into properties (title, type, price, area_m2, zone, address, lat, lng, code)
  values ('Casa del asesor', 'casa', 1, 1, 'Zona de prueba', 'Calle 3', 25.5, -103.4, 'ASESOR-1');
  update properties set price = 2 where code = 'SEMILLA-1';
  get diagnostics n = row_count;
  assert n = 1, 'el asesor sí cambia el precio de una propiedad';
end $$;

reset role;

-- ─── Ninguna tabla se queda sin la política (una tabla nueva debe sumarse en una migración, ver 0118) ───
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
    and (
      select count(*) from pg_policies p
      where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'RESTRICTIVE'
        and p.policyname in ('Solo lectura: no inserta', 'Solo lectura: no modifica', 'Solo lectura: no borra')
    ) <> 3;
  assert missing is null, 'tablas sin la política de solo lectura (agrega su bloque en una migración nueva, como el 0118): ' || missing;
  assert (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'Solo lectura%') = 3,
    'storage.objects debe tener sus 3 políticas de solo lectura';
end $$;

-- ─── Toda función con sesión que escribe saltándose RLS debe tener el candado (o ser propia de la cuenta) ───
-- Si esto falla: pon `if is_read_only_admin() then raise exception 'Tu rol es de solo lectura' using errcode = '42501'; end if;`
-- como primera línea del cuerpo (ver 0119), o, si lo que escribe es solo de la propia cuenta, agrégala a la lista de abajo.
do $$
declare
  missing text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into missing
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
    and has_function_privilege('authenticated', p.oid, 'execute')
    and not has_function_privilege('anon', p.oid, 'execute')
    and p.prorettype <> 'trigger'::regtype
    and p.proname not in ('touch_admin_device', 'forget_other_admin_devices', 'report_user_problem')
    and pg_get_functiondef(p.oid) ~* '(insert\s+into|update\s+[a-z_."]+\s+set|delete\s+from)'
    and pg_get_functiondef(p.oid) !~ 'is_read_only_admin';
  assert missing is null, 'funciones con sesión que escriben y no rechazan al rol de solo lectura: ' || missing;
end $$;

rollback;
