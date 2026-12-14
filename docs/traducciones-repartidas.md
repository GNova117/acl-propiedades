# Traducciones repartidas (núcleo, páginas y panel)

**Por qué:** las traducciones en español viajaban completas en la carga inicial del sitio (≈ 82 KB comprimidos) aunque el 40 % de los textos solo los usan las pantallas de `/admin`. Con cada tanda de funciones el JavaScript inicial se acercaba al tope de 275 KB (llegó a 273.2 KB). Ahora el sitio público carga solo lo que usa y el panel baja el resto al entrar: **la carga inicial bajó de 273.2 a 243.6 KB (−29.6 KB comprimidos)**.

**548 · tercera parte, «páginas»:** el núcleo seguía llevando los textos de todas las páginas públicas (ficha, aviso de privacidad, términos, simuladores, portal de clientes…) aunque el inicio solo usa el marco del sitio. Ahora el núcleo lleva solo lo que pinta `src/main.jsx` sin abrir ninguna página diferida (el marco, el inicio y lo que comparten), y los textos de las demás páginas públicas viajan en `{es,en}.pages.json`, que se baja junto con la primera página diferida que se abre. El núcleo en español pasó de ≈ 55 KB a ≈ 15 KB comprimidos.

## Cómo se trabaja (no cambia nada para quien escribe textos)

- Los textos se siguen escribiendo en `src/i18n/locales/es.json` y `en.json`: son la **fuente**.
- `npm run i18n:split` (se corre solo antes de `npm run dev` y `npm run build`, y en el servidor de pruebas e2e) genera `src/i18n/locales/generated/{es,en}.{core,pages,admin}.json`. Esos archivos **se suben al repositorio**; una prueba (`src/i18n/split.test.js`) falla si están desactualizados o si núcleo + páginas + panel no suman exactamente el archivo fuente, o si una llave queda en dos partes.
- En el navegador: `src/i18n/index.js` carga el núcleo (español en la carga inicial; inglés cuando se pide). Las páginas públicas diferidas se declaran en `src/App.jsx` con `lazyPage(...)` (`src/i18n/lazyPage.js`) en vez de `lazy(...)`: el código de la página y `ensurePagesLocale()` se bajan a la vez, así que la página nunca se pinta con llaves crudas. Una página pública nueva **tiene que** usar `lazyPage` (y, desde 558, ir dentro de `PUBLIC_ROUTES`; ver `docs/auditoria-557-565.md`); las del panel siguen con `lazy` porque `AuthShell` ya espera sus textos. El inicio se declara con `lazyRoute` (558): su código va aparte, pero sus textos siguen en el núcleo. Al entrar a `/admin/*`, `AuthShell` espera `ensureAdminLocale()` (español + idioma activo del panel) antes de pintar nada: ninguna pantalla del panel muestra una llave cruda mientras se bajan. Si se cambia de idioma dentro del panel, el nuevo idioma trae también sus textos del panel.

## Cómo se decide qué va en cada parte

`scripts/localeSplitLib.js` parte de `src/main.jsx` y sigue las importaciones **sin entrar a `src/pages/admin`**:

- **Núcleo:** lo que mencionan los archivos que se cargan sin abrir ninguna página diferida (sigue las importaciones dinámicas, salvo las de las páginas `lazyPage` de `src/App.jsx`; el inicio, con `lazyRoute`, sí cuenta).
- **Páginas:** lo que mencionan los archivos que solo alcanzan esas páginas diferidas, y que el núcleo no tiene.
- **Panel:** lo que no menciona ningún archivo público.

Un grupo de textos (o un subgrupo, `grupo.subgrupo`) va a la parte más temprana que lo mencione. En los archivos que traducen (usan `t(`, `useTranslation`, `<Trans>`…) cuenta todo el código; en los que no traducen (servicios, utilidades) solo cuentan los textos entre comillas, para que un nombre de tabla como `"prospects"` o una propiedad como `visits.filter` no arrastren grupos enteros al núcleo. Ante la duda (llaves armadas con variables, nombres sueltos entre comillas), va a la parte más temprana. Un componente que usan el sitio y el panel cuenta como público.

## Si una pantalla pública muestra una llave cruda

Significa que se pide un texto de una forma que el análisis no ve (por ejemplo, `t(`${grupo}.titulo`)` con `grupo` definido solo en un archivo del panel). Se agrega ese grupo o `grupo.subgrupo` a `src/i18n/coreKeys.json` (`keep`) y se corre `npm run i18n:split`. La revisión `e2e/i18n-reparto.spec.js` recorre las pantallas públicas y del panel (las de `e2e/rutas.js`), en español y en inglés, y falla ante cualquier llave cruda; también comprueba que el sitio público no pida el paquete del panel, y que el inicio no pida el de las páginas.
