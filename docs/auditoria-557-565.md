# Auditoría: puntos 557–565 (decimotercera tanda)

Revisión del 9 de diciembre de 2026 sobre el sitio compilado (modo demostración), en computadora (1366×800) y teléfono (390×844 y 375×667), ya con la tanda 534–556. Se corrigieron todos los puntos.

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones, secretos ni funciones de Vercel nuevas.** La política de seguridad (`vercel.json`) no cambia: el script nuevo (558) es un archivo del propio sitio, no va escrito dentro del HTML.

## Hecho

| # | Qué cambió |
|---|---|
| 557 | **La burbuja del chat tapaba «Mapa» o el buscador** en celulares chicos (375×667): quedaba encima del botón «Lista / Mapa» del listado, de rentas y de las páginas de zona. Ahora la burbuja se oculta (con una transición corta) mientras se cruza con el buscador, los filtros rápidos o la barra «Lista / Mapa», y vuelve a aparecer en cuanto se baja y ya no tapa nada. Esas piezas se marcan con `data-chat-avoid` (`src/pages/Properties.jsx`); cualquier otra se puede marcar igual. |
| 558 | **Cada página pide su propio código desde el primer momento, y el inicio ya no viaja con todas.** Antes, al abrir una ficha desde Google o WhatsApp, el navegador bajaba y corría todo el código inicial y solo entonces pedía el de la ficha y sus textos; mientras tanto se veía «Cargando…». Ahora, al compilar, se arma una lista «ruta → archivos» con las rutas públicas de `src/App.jsx`. Un script chico (`assets/route-preload-<huella>.js`, 2.5 kB comprimido, `async` en el `<head>`) pide desde el HTML el código, los estilos y los textos de la página que se abrió. La app espera a tener esa página antes de pintar (máximo 8 s), así que **ya no aparece «Cargando…» al entrar directo**. El inicio pasó a cargarse aparte (`lazyRoute`); desde otra página se baja solo, sin estorbar, a los 4 s. **La carga inicial bajó de 207.6 a 188.7 kB de JavaScript y de 14.5 a 7.6 kB de CSS**, comprimidos. Con 4G lenta y un celular lento (simulado), mediana de 8–10 cargas: **ficha**, contenido 5.0 → 4.7 s y foto principal (LCP) 5.2 → 4.8 s; **listado**, contenido 4.5 → 3.9 s y LCP 5.0 → 4.5 s; **privada**, contenido 4.7 → 4.3 s y LCP 5.0 → 3.9 s; **inicio**, igual (3.9 s, dentro del ruido). |
| 559 | **Fotos de muestra en varios tamaños.** Las fotos de muestra (Unsplash) se bajaban siempre a 1000 px, también en celular. Ahora llevan `srcset` con 320, 480, 640 y 800 px más el original (`stockSrcSet` en `src/lib/imageSizes.js`): el celular baja la de 480 o 640. Aplica a las tarjetas del listado y del inicio, a las de desarrollos y a las casas abiertas del inicio. Las fotos que suben los asesores ya tenían sus tamaños. |
| 560 | **Formatos de número reutilizados.** Cada precio o superficie creaba su propio formateador (`Intl.NumberFormat`): al abrir una privada se creaban 326, en el inicio 116, en el listado 110 y en la ficha 66. Ahora se crea uno por idioma y formato, y se reutiliza (`numberFormat()` en `src/lib/numberFormat.js`): **3, 2, 2 y 2**. Se cambió en los precios, superficies, planes de pago, el panel (reportes, embudo, datos de venta) y los documentos. |
| 561 | **Controles de al menos 24 px de alto.** Tenían menos: las opciones «WhatsApp / correo» del aviso de precio (ficha), las barras de la calculadora de mensualidad y del simulador, las casillas de la tabla del simulador de crédito y los enlaces de créditos de una privada. Ahora miden de 24 a 40 px; las opciones y las barras muestran la mano al pasar el ratón. |
| 562 | **Preguntas frecuentes de una zona con el mismo estilo que las de la ficha.** Eran renglones sueltos con otra letra y otro espacio. Ahora ambas usan las mismas tarjetas, con «+» / «–» y una zona de toque de 44 px (`src/components/FaqList.css`). |
| 563 | **Ficha: «¿A cuánto queda…?» y «Calcula tu mensualidad» iban pegadas** (0 px entre ellas). Ahora hay 20 px. |
| 564 | **Datos de una zona en celular.** Las tres cifras (disponibles, precio típico, $/m²) iban una debajo de otra y ocupaban media pantalla. Ahora van de dos en dos; si sobra una, ocupa el renglón completo. |
| 565 | **Título de /calculadora** (en Google y en la pestaña). Medía 63 caracteres y Google lo cortaba. Ahora es «¿Cuánto vale tu casa en Torreón? \| ACL Propiedades», en inglés «How much is your home worth in Torreón? \| ACL Propiedades» (50 y 57 caracteres). |

## Notas

- Carga inicial después de esta tanda: **188.7 de 275 kB** de JavaScript y **7.6 de 15 kB** de CSS, comprimidos.
- **Una página pública nueva** va dentro de `PUBLIC_ROUTES` en `src/App.jsx`, declarada con `lazyPage(...)` y con la forma `<Route path="/ruta" element={<PublicLayout><Pagina …`. Así la lista «ruta → archivos» (`scripts/routePreload.js`) la encuentra. Si no, la página funciona igual, pero se ve «Cargando…» al entrar directo. `scripts/routePreload.test.js` lee el `App.jsx` real y falla si dejan de encontrarse las rutas conocidas.
- El inicio usa `lazyRoute(...)` y no `lazyPage(...)`: sus textos siguen en el núcleo de traducciones, porque es la página a la que más se entra.
- Para formatear números en algo que se pinta muchas veces, usar `numberFormat(locale, opciones)` en vez de `new Intl.NumberFormat(...)`.
- Revisión en el navegador de esta tanda: `e2e/auditoria-557-565.spec.js`.
