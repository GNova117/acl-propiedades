
-- ─────────────────────────────────────────────
-- Locales comerciales con apartado propio (2026-12-18)
-- Los locales comerciales (tipo `local_comercial`) ya no se listan en /propiedades junto con casas y departamentos:
-- tienen su propio apartado público, /locales-comerciales (como /terrenos y /naves-industriales). El apartado filtra por
-- `properties.type = 'local_comercial'`, así que los locales ya publicados pasan solos, sin tocarlos.
-- 1. El tipo se asegura en el catálogo (si alguien lo había borrado o el proyecto es nuevo).
-- 2. Por si algún local se dio de alta con otra clave parecida (p. ej. «Locales» → `locales`), se pasa a
--    `local_comercial` y esa clave, ya sin propiedades, se quita del catálogo para que no quede un tipo duplicado vacío.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

insert into property_types (key, label) values ('local_comercial', 'Local Comercial')
on conflict (key) do nothing;

update properties set type = 'local_comercial'
where type in ('local', 'locales', 'locales_comerciales', 'local_comerciales', 'localcomercial');

delete from property_types pt
where pt.key in ('local', 'locales', 'locales_comerciales', 'local_comerciales', 'localcomercial')
  and not exists (select 1 from properties p where p.type = pt.key);
