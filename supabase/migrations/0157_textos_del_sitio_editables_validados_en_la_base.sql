-- ─────────────────────────────────────────────
-- Textos del sitio editables, validados en la base (2026-12-03)
--
-- Auditoría 457: el encabezado del inicio, el bloque de vender, las herramientas, el título y la descripción para Google y la página
-- «Nosotros» se editan en /admin/sitio, en español y en inglés, y se guardan en `site_settings` con la clave `texts`
-- ({ "es": { "hero.title": "…" }, "en": { … } }). No hace falta tabla nueva (la 0145 ya sirve y su escritura ya exige el apartado
-- `sitio`); esto agrega la misma revisión que hace la pantalla para que una escritura directa a la API tampoco guarde un texto que no
-- está en la lista, demasiado largo, que no es texto o que lleve las llaves de i18next (`{{…}}`, `$t(`) con las que se pueden armar
-- textos raros. La lista y los límites son los de src/lib/siteTexts.js.
-- (re-ejecutable: «create or replace» y «drop constraint if exists»)
-- ─────────────────────────────────────────────

create or replace function site_texts_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  limits constant jsonb := jsonb_build_object(
    'hero.title', 120, 'hero.subtitle', 300,
    'home.tools.eyebrow', 60, 'home.tools.title', 120,
    'home.sell.eyebrow', 60, 'home.sell.title', 120, 'home.sell.text', 400, 'home.sell.cta', 60, 'home.sell.ctaSecondary', 60,
    'home.seoTitle', 70, 'home.seoDescription', 200,
    'about.title', 80, 'about.intro', 800, 'about.mission', 600, 'about.vision', 600, 'about.values', 300, 'about.paymentMethodsBody', 500
  );
  lang record;
  item record;
begin
  if jsonb_typeof(p_value) <> 'object' then return false; end if;
  for lang in select key, value from jsonb_each(p_value) loop
    if lang.key not in ('es', 'en') or jsonb_typeof(lang.value) <> 'object' then return false; end if;
    for item in select key, value from jsonb_each(lang.value) loop
      if not limits ? item.key then return false; end if;
      if jsonb_typeof(item.value) <> 'string' then return false; end if;
      if length(item.value #>> '{}') > (limits ->> item.key)::int then return false; end if;
      if (item.value #>> '{}') ~ '(\{\{|\}\}|\$t\()' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table site_settings drop constraint if exists site_settings_texts_check;
alter table site_settings add constraint site_settings_texts_check check (key <> 'texts' or site_texts_valid(value));
