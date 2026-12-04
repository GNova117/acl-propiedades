-- ─────────────────────────────────────────────
-- Rol de solo lectura en las tablas nuevas (2026-12-03)
--
-- Las migraciones 0118 y 0119 (rol de visita de solo lectura) pusieron una política restrictiva de insert/update/delete en
-- TODAS las tablas que existían entonces. Las tablas que se crearon después (de la 0120 a la 0153) no la tienen, y la prueba
-- 09 exige que ninguna se quede sin ella. Este bloque las suma: es el mismo ciclo de 0118, así que también cubre cualquier
-- tabla que falte y no toca las que ya la tienen.
--
-- Igual con las funciones `security definer` que escriben (no pasan por RLS): las que se crearon después de la 0119 reciben el
-- mismo candado «if is_read_only_admin() then raise exception…» como primera instrucción (ver 0119). `arco_buscar` solo lo
-- aplica cuando va a registrar la consulta (la búsqueda sola es lectura).
-- (bloque re-ejecutable: «drop policy if exists» y luego «create policy»)
-- ─────────────────────────────────────────────

do $$
declare
  t record;
begin
  for t in
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
      and (
        select count(*) from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'RESTRICTIVE'
          and p.policyname in ('Solo lectura: no inserta', 'Solo lectura: no modifica', 'Solo lectura: no borra')
      ) <> 3
  loop
    execute format('drop policy if exists "Solo lectura: no inserta" on public.%I', t.name);
    execute format('create policy "Solo lectura: no inserta" on public.%I as restrictive for insert to authenticated with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no modifica" on public.%I', t.name);
    execute format('create policy "Solo lectura: no modifica" on public.%I as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no borra" on public.%I', t.name);
    execute format('create policy "Solo lectura: no borra" on public.%I as restrictive for delete to authenticated using (not (select is_read_only_admin()))', t.name);
  end loop;
end $$;

do $$
declare
  fn record;
  def text;
begin
  for fn in
    select * from (values
      ('arco_buscar', 'p_registrar'),
      ('arco_cancelar', null),
      ('datos_activar', null),
      ('rename_zone', null)
    ) as v(name, only_when)
  loop
    select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = fn.name;
    assert def is not null, 'no existe la función ' || fn.name;

    if def !~ 'is_read_only_admin' then
      def := regexp_replace(
        def,
        E'\n[ \t]*begin[ \t]*\r?\n',
        E'\nbegin\n  if ' || coalesce(fn.only_when || ' and ', '') || E'is_read_only_admin() then raise exception \'Tu rol es de solo lectura\' using errcode = \'42501\'; end if;\n',
        'i'
      );
      assert def ~ 'is_read_only_admin', 'no se pudo poner el candado de solo lectura en ' || fn.name;
      execute def;
    end if;
  end loop;
end $$;
