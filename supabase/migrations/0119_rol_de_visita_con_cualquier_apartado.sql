-- ─────────────────────────────────────────────
-- Rol de visita con cualquier apartado (2026-12-03)
--
-- En 0118 un rol de solo lectura solo podía tener 6 apartados «seguros». Ahora quien administra los roles puede darle
-- CUALQUIER apartado (clientes, prospectos, liquidaciones, documentos legales…): lo verá, pero no podrá modificar nada.
-- Que no escriba lo garantiza la base de datos, no la pantalla:
--   1) Las políticas restrictivas de 0118 (insert/update/delete en todas las tablas y en storage.objects) no dependen del
--      apartado, así que siguen cerrando la escritura con cualquier apartado que tenga.
--   2) Lo que 0118 cerraba «en bloque» al rol de solo lectura (notas internas y lista de accesos) ahora depende del apartado:
--      ve las notas de lo que sí tiene (clientes, prospectos, propiedades) y la lista de accesos solo si tiene «roles».
--   3) Las funciones `security definer` NO pasan por RLS, así que las que escriben y son de un apartado (reclamar una solicitud
--      de visita, enlace de agenda, fusionar prospectos, crear/regenerar firmas) ahora rechazan a un rol de solo lectura.
--      Las propias de la cuenta (dispositivos, reporte de problemas) no cambian. Una prueba de SQL falla si alguna función
--      nueva con sesión que escribe no tiene el candado ni está en la lista de excepciones.
--   4) Se quita la restricción de apartados de `admin_roles_read_only_check`; solo queda que el rol «admin» no sea de solo lectura.
-- (bloque re-ejecutable: usa «create or replace», «drop policy if exists»…)
-- ─────────────────────────────────────────────

-- 4) Cualquier apartado; el administrador sigue sin poder ser de solo lectura.
alter table admin_roles drop constraint if exists admin_roles_read_only_check;
alter table admin_roles add constraint admin_roles_read_only_check check (not read_only or slug <> 'admin');

-- 2) Lectura que depende del apartado.
drop policy if exists "Solo lectura: sin notas internas" on internal_notes;
drop policy if exists "Solo lectura: notas de lo que sí tiene" on internal_notes;
create policy "Solo lectura: notas de lo que sí tiene" on internal_notes as restrictive for select to authenticated
  using (
    not (select is_read_only_admin())
    or has_admin_section(case entity_type when 'client' then 'clientes' when 'prospect' then 'prospectos' else 'propiedades' end)
  );

drop policy if exists "Solo lectura: solo su propio acceso" on admin_access;
create policy "Solo lectura: solo su propio acceso" on admin_access as restrictive for select to authenticated
  using (not (select is_read_only_admin()) or email = auth.email() or has_admin_section('roles'));

-- 3) Candado en las funciones que escriben saltándose RLS. Se inserta como primera instrucción del cuerpo (después del primer
-- «begin»), así que cualquier cambio futuro del cuerpo hay que hacerlo conservando esa línea (la prueba 09 lo revisa).
do $$
declare
  fn text;
  def text;
  guard constant text := E'begin\n  if is_read_only_admin() then raise exception ''Tu rol es de solo lectura'' using errcode = ''42501''; end if;';
begin
  foreach fn in array array['claim_visit_request', 'create_agenda_feed_token', 'merge_prospects', 'signing_create', 'signing_regenerate_code']
  loop
    select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = fn;
    assert def is not null, 'no existe la función ' || fn;

    if def !~ 'is_read_only_admin' then
      -- Primer «begin» al inicio de línea después del «as $function$» (las declaraciones quedan antes). Tolera sangría,
      -- espacios al final y saltos de línea de Windows (\r\n), que quedan en el cuerpo si la función se pegó desde allí.
      def := regexp_replace(def, E'\n[ \t]*begin[ \t]*\r?\n', E'\n' || guard || E'\n', 'i');
      assert def ~ 'is_read_only_admin', 'no se pudo poner el candado de solo lectura en ' || fn;
      execute def;
    end if;
  end loop;
end $$;
