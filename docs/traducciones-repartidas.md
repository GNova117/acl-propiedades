# Traducciones repartidas (núcleo y panel)

**Por qué:** las traducciones en español viajaban completas en la carga inicial del sitio (≈ 82 KB comprimidos) aunque el 40 % de los textos solo los usan las pantallas de `/admin`. Con cada tanda de funciones el JavaScript inicial se acercaba al tope de 275 KB (llegó a 273.2 KB). Ahora el sitio público carga solo lo que usa y el panel baja el resto al entrar: **la carga inicial bajó de 273.2 a 243.6 KB (−29.6 KB comprimidos)**.

## Cómo se trabaja (no cambia nada para quien escribe textos)

- Los textos se siguen escribiendo en `src/i18n/locales/es.json` y `en.json`: son la **fuente**.
- `npm run i18n:split` (se corre solo antes de `npm run dev` y `npm run build`, y en el servidor de pruebas e2e) genera `src/i18n/locales/generated/{es,en}.{core,admin}.json`. Esos archivos **se suben al repositorio**; una prueba (`src/i18n/split.test.js`) falla si están desactualizados o si núcleo + panel no suman exactamente el archivo fuente.
- En el navegador: `src/i18n/index.js` carga el núcleo (español en la carga inicial; inglés cuando se pide). Al entrar a `/admin/*`, `AuthShell` espera `ensureAdminLocale()` (español + idioma activo del panel) antes de pintar nada: ninguna pantalla del panel muestra una llave cruda mientras se bajan. Si se cambia de idioma dentro del panel, el nuevo idioma trae también sus textos del panel.

## Cómo se decide qué es «del panel»

`scripts/localeSplitLib.js` parte de `src/main.jsx`, sigue las importaciones (también las dinámicas) **sin entrar a `src/pages/admin`**, y junta el texto de todos los archivos que el sitio público puede cargar. Un grupo de textos (o un subgrupo, `grupo.subgrupo`) es «del panel» solo si **ninguno** de esos archivos lo menciona. Ante la duda (llaves armadas con variables, nombres sueltos), va al núcleo. Un componente que usan el sitio y el panel cuenta como público.

## Si una pantalla pública muestra una llave cruda

Significa que se pide un texto de una forma que el análisis no ve (por ejemplo, `t(`${grupo}.titulo`)` con `grupo` definido solo en un archivo del panel). Se agrega ese grupo o `grupo.subgrupo` a `src/i18n/coreKeys.json` (`keep`) y se corre `npm run i18n:split`. La revisión `e2e/i18n-reparto.spec.js` recorre las pantallas públicas y del panel (las de `e2e/rutas.js`), en español y en inglés, y falla ante cualquier llave cruda; también comprueba que el sitio público no pida el paquete del panel.
