
-- ─────────────────────────────────────────────
-- Rol de visita solo lectura (2026-12-02)
--
-- Para quien viene a ver el panel sin tocar nada (por ejemplo, un abogado que revisa cómo está armada la administración):
-- un rol marcado `read_only` que puede MIRAR los apartados que se le den, pero la base de datos no le deja escribir en
-- ninguna tabla ni archivo, aunque alguien llamara a la API de Supabase directo saltándose la pantalla.
--
-- Cuatro piezas:
--   1) `admin_roles.read_only`: la bandera. Se marca desde /admin/roles.
--   2) Un rol de solo lectura SOLO puede tener apartados de la lista de abajo (propiedades, naves, zonas, asesores, blog y
--      testimonios). Nunca clientes, prospectos, mensajes, liquidaciones/comisiones, gastos, reportes, documentos legales,
--      agenda, visitas, roles…: así no hay forma de darle por error algo sensible ni algo que escriba por funciones.
--      Si algún día se agrega un apartado a esa lista, se cambia aquí Y en READ_ONLY_SECTION_KEYS de
--      src/lib/accessControl.js (una prueba revisa que coincidan).
--   3) Una política RESTRICTIVA de insert/update/delete en TODAS las tablas de `public` y en `storage.objects`: se suma («y»)
--      a las políticas de cada apartado, así que aunque el rol tuviera 'propiedades', escribir en properties le da error.
--      Una prueba de SQL (supabase/testdb/tests/09_rol_solo_lectura.sql) falla si alguna tabla nueva se queda sin ella.
--   4) Lo único del lado de lectura que cualquier cuenta con sesión alcanzaba y no es de un apartado —las notas internas del
--      equipo y la lista de correos con acceso— se le cierra al rol de solo lectura (puede ver solo su propio acceso).
--
-- Se crea además el rol «Visita» (solo lectura) ya listo; solo falta darle el correo de la persona en /admin/roles.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table admin_roles add column if not exists read_only boolean not null default false;

-- El rol «admin» nunca es de solo lectura (es el único que puede gestionar accesos), y uno de solo lectura solo puede
-- tener los apartados de la lista (ver arriba).
alter table admin_roles drop constraint if exists admin_roles_read_only_check;
alter table admin_roles add constraint admin_roles_read_only_check check (
  not read_only
  or (slug <> 'admin' and sections <@ array['propiedades', 'naves_industriales', 'zonas', 'asesores', 'blog', 'testimonios']::text[])
);

-- ¿La cuenta que hace la llamada tiene un rol de solo lectura? Misma forma que has_admin_section() (security definer para
-- poder consultar admin_access/admin_roles desde las políticas sin recursión).
create or replace function is_read_only_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from admin_access aa
    join admin_roles ar on ar.id = aa.role_id
    where aa.email = auth.email()
      and ar.read_only
  );
$$;

revoke all on function is_read_only_admin() from public;
grant execute on function is_read_only_admin() to authenticated;

-- Una política restrictiva por comando en cada tabla (insert/update/delete no admiten una sola política «for all» sin
-- también restringir el select). `(select …)` hace que la función se evalúe una sola vez por consulta, no por fila.
-- Las funciones `security definer` (avisos, registro de dispositivos, reporte de errores…) y las claves de servicio no pasan
-- por RLS, así que lo propio de la cuenta que ya iba por ahí sigue funcionando.
do $$
declare
  t record;
begin
  for t in
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
  loop
    execute format('drop policy if exists "Solo lectura: no inserta" on public.%I', t.name);
    execute format('create policy "Solo lectura: no inserta" on public.%I as restrictive for insert to authenticated with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no modifica" on public.%I', t.name);
    execute format('create policy "Solo lectura: no modifica" on public.%I as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no borra" on public.%I', t.name);
    execute format('create policy "Solo lectura: no borra" on public.%I as restrictive for delete to authenticated using (not (select is_read_only_admin()))', t.name);
  end loop;
end $$;

-- Archivos (fotos, videos, documentos): tampoco se suben, reemplazan ni borran.
drop policy if exists "Solo lectura: no sube archivos" on storage.objects;
create policy "Solo lectura: no sube archivos" on storage.objects as restrictive for insert to authenticated
  with check (not (select is_read_only_admin()));

drop policy if exists "Solo lectura: no reemplaza archivos" on storage.objects;
create policy "Solo lectura: no reemplaza archivos" on storage.objects as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));

drop policy if exists "Solo lectura: no borra archivos" on storage.objects;
create policy "Solo lectura: no borra archivos" on storage.objects as restrictive for delete to authenticated
  using (not (select is_read_only_admin()));

-- Lectura: las notas internas eran de «cualquier cuenta con sesión» y la lista de accesos también. Al rol de solo lectura
-- se le cierran (de la lista de accesos conserva su propia fila: es como la app sabe qué rol tiene).
drop policy if exists "Solo lectura: sin notas internas" on internal_notes;
create policy "Solo lectura: sin notas internas" on internal_notes as restrictive for select to authenticated
  using (not (select is_read_only_admin()));

drop policy if exists "Solo lectura: solo su propio acceso" on admin_access;
create policy "Solo lectura: solo su propio acceso" on admin_access as restrictive for select to authenticated
  using (not (select is_read_only_admin()) or email = auth.email());

-- El rol ya listo. Lo único que falta es darle el correo de la persona en /admin/roles → Accesos.
insert into admin_roles (slug, name, sections, read_only)
values ('visita', 'Visita', array['propiedades', 'naves_industriales', 'zonas', 'asesores', 'blog', 'testimonios'], true)
on conflict (slug) do nothing;
