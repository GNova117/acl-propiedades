-- Orden del equipo en Nosotros y descripción de la portada del blog: el número de orden lo pone la oficina (no el propio asesor),
-- team_advisors lo respeta y el blog guarda la descripción y el pie de la portada.
begin;

insert into advisors (id, name, show_in_team, active) values
  ('00000000-0000-0000-0000-0000000090a1', 'Ana Primera Alfabética', true, true),
  ('00000000-0000-0000-0000-0000000090a2', 'Zoe Dirección', true, true);
update advisors set sort_order = null;
alter table advisors disable trigger trg_advisors_guard_self_edit;
update advisors set sort_order = 1 where id = '00000000-0000-0000-0000-0000000090a2';
alter table advisors enable trigger trg_advisors_guard_self_edit;

insert into admin_roles (slug, name, sections) values ('prueba-asesor-90', 'Asesor de prueba 90', array['prospectos']);
insert into admin_access (email, role_id, advisor_id) values
  ('ana90@prueba.mx', (select id from admin_roles where slug = 'prueba-asesor-90'), '00000000-0000-0000-0000-0000000090a1');

do $$
begin
  assert (select name from team_advisors() limit 1) = 'Zoe Dirección', 'quien tiene número sale antes que el orden alfabético';
end $$;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claim.email', 'ana90@prueba.mx', true);
do $$
begin
  update advisors set sort_order = 1 where id = '00000000-0000-0000-0000-0000000090a1';
  assert (select sort_order from advisors where id = '00000000-0000-0000-0000-0000000090a1') is null, 'el asesor no cambia su lugar';
end $$;
reset role;

do $$
begin
  insert into blog_posts (title, slug, body, cover_alt, cover_caption) values ('Prueba 90', 'prueba-90', 'x', 'Una casa', 'Fachada');
  assert (select cover_alt from blog_posts where slug = 'prueba-90') = 'Una casa', 'se guarda la descripción';
end $$;

rollback;
