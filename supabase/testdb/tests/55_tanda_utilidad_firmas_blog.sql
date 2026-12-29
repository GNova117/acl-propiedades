-- 0171: historial de utilidad y lecturas del blog.
begin;

insert into properties (id, title, type, price, area_m2, zone, address, lat, lng)
values ('00000000-0000-0000-0000-000000005501', 'Casa 55', 'casa', 1, 1, 'Zona de prueba', 'Calle 5', 25.5, -103.4);
insert into liquidaciones (property_id, costo_total) values ('00000000-0000-0000-0000-000000005501', 100);
update liquidaciones set costo_total = 200 where property_id = '00000000-0000-0000-0000-000000005501';
insert into blog_posts (slug, title, body, published) values ('nota-55', 'Nota', 'Texto', true);
select record_blog_view('nota-55', '00000000-0000-0000-0000-0000000055aa');
select record_blog_view('nota-55', '00000000-0000-0000-0000-0000000055aa');

do $$
begin
  assert (select before ->> 'costo_total' = '100' from liquidacion_history where property_id = '00000000-0000-0000-0000-000000005501'), 'guarda lo de antes';
  assert (select count(*) = 1 from blog_post_views), 'una lectura por persona al día';
end $$;

rollback;
