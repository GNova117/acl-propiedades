-- Blog (0135): campos nuevos, versión en inglés y publicación programada (RLS).
begin;

insert into blog_posts (id, title, slug, body, published, published_at, category, tags, author_name, title_en)
values
  ('00000000-0000-0000-0000-0000000000e1', 'Ya publicado', 'ya-publicado-prueba', 'x', true, now() - interval '1 day', 'Comprar', array['credito','infonavit'], 'Equipo ACL', 'Already published'),
  ('00000000-0000-0000-0000-0000000000e2', 'Programado', 'programado-prueba', 'x', true, now() + interval '2 days', null, '{}', null, null),
  ('00000000-0000-0000-0000-0000000000e3', 'Borrador', 'borrador-prueba', 'x', false, null, null, '{}', null, null);

do $$
declare ok boolean;
begin
  assert (select category = 'Comprar' and tags = array['credito','infonavit'] and author_name = 'Equipo ACL' and title_en = 'Already published'
          from blog_posts where id = '00000000-0000-0000-0000-0000000000e1'), 'guarda los campos nuevos';
  begin
    update blog_posts set tags = array['a','b','c','d','e','f','g','h','i'] where id = '00000000-0000-0000-0000-0000000000e1'; ok := true;
  exception when check_violation then ok := false; end;
  assert not ok, 'no más de 8 etiquetas';
end $$;

-- El público solo ve lo publicado cuya fecha ya llegó.
set local role anon;
do $$
begin
  assert (select count(*) from blog_posts where id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e3')) = 1,
    'anon ve solo el publicado cuya fecha ya llegó (no el programado ni el borrador)';
  assert exists (select 1 from blog_posts where id = '00000000-0000-0000-0000-0000000000e1'), 'el publicado sí';
end $$;

rollback;
