# Auditoría: puntos 546–556 (duodécima tanda)

Revisión del 9 de diciembre de 2026 sobre el sitio compilado (modo demostración), en computadora (1366×800) y teléfono (390×844), ya con la tanda 534–545. Se corrigieron todos los puntos.

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones ni secretos nuevos.** Cambian dos funciones de Vercel:

- `middleware.js`: en el inicio agrega la cabecera `Link` que precarga la foto de portada.
- `api/sitemap.js`: ahora incluye /desarrollos y las fotos de cada desarrollo.

## Hecho

| # | Qué cambió |
|---|---|
| 546 | **Desarrollos del inicio en celular.** La franja estaba centrada como en computadora. Con dos o más tarjetas al 85 %, la primera quedaba cortada a la izquierda y no se podía deslizar hasta ella. Ahora empieza a la izquierda. Con un solo desarrollo, la tarjeta ocupa todo el ancho. |
| 547 | **Foto de portada del inicio.** Era un fondo de CSS a tamaño completo, que el navegador descubría tarde. Ahora es una imagen (`<img>`) con cuatro tamaños (640 a 1920 px) y prioridad alta. En el inicio, `middleware.js` manda una cabecera `Link` que la precarga desde la primera respuesta. Solo se precarga en el inicio. Con una foto propia configurada (`VITE_HERO_IMAGE_URL`) se usa esa, sin tamaños (ver `src/lib/heroMedia.js`). En celular con 4G lenta, la foto pasó de estar lista a los ~9.5 s a **~1.7 s**. |
| 548 | **Traducciones en tres partes.** El núcleo llevaba los textos de todas las páginas públicas aunque el inicio solo usa el marco. Ahora hay tres partes: **núcleo** (marco del sitio e inicio), **páginas** (las demás páginas públicas, que se bajan con la primera que se abre) y **panel**. Las páginas públicas diferidas se declaran con `lazyPage(...)` (`src/i18n/lazyPage.js`), que baja el código y los textos a la vez. El núcleo en español pasó de ~55 a **15.3 kB** comprimidos. **El JavaScript inicial bajó de 248.3 a 207.6 kB.** Detalles y reglas en `docs/traducciones-repartidas.md`. |
| 549 | **Listado.** La foto más grande al abrir /propiedades es la de la primera tarjeta. Tenía `loading="lazy"` y esperaba a que el navegador confirmara que estaba en pantalla; con 4G lenta llegaba a los 4.9–5.2 s. Ahora la primera foto de las dos primeras tarjetas se pide de inmediato y con prioridad alta. Aplica a /propiedades, rentas, terrenos y las páginas de ciudad y colonia. Las demás siguen esperando. |
| 550 | **Modelos de una privada o torre en celular.** Cada tarjeta medía 455–494 px (foto 3:2 a todo lo ancho). Ahora es una fila como la de los lotes (535): foto chica a la izquierda, datos a la derecha y la descripción en dos renglones. Mide **193–216 px**. La sección de modelos bajó de ~2,100 a **~1,070 px**. En computadora no cambia. |
| 551 | **Ficha de un lote o depto.** Solo ofrecía WhatsApp. Ahora también tiene: **«Quiero que me llamen»**, que cierra la ficha, baja al formulario de la página con el lote, el modelo y la forma de pago elegida ya escritos, y deja el cursor en el primer dato que falte; y **«Llamar»** (`tel:`). «Copiar enlace» queda como enlace de texto. Las miniaturas de fotos decían solo «1», «2»…; ahora dicen **«Foto 1 de 5»** y marcan la que se está viendo. |
| 552 | **Sitemap.** No incluía /desarrollos, y los desarrollos iban sin fotos. Ahora /desarrollos se lista cuando hay al menos uno publicado, con la fecha del más reciente. Cada desarrollo lleva su portada y su galería para Google Imágenes, igual que las propiedades (`developmentSitemapUrls` en `server/sitemapXml.js`). |
| 553 | **Títulos en orden para lectores de pantalla.** Varias páginas saltaban del título principal (h1) a h3: los filtros del listado, Contacto, Nosotros (y las tarjetas de asesores, en h4), Aviso de privacidad, Mi espacio y las tarjetas de /desarrollos. En celular, las tarjetas del listado quedaban justo debajo del h1. Ahora esos títulos son h2 con el mismo aspecto. El listado tiene un h2 «Resultados» que no se ve. El saludo de temporada del inicio quedaba fuera de toda región de la página; ahora es una región complementaria «Saludo de temporada». La revisión automática (axe: `heading-order` y `region`) pasa limpia en las páginas públicas. |
| 554 | **Página de una ciudad o colonia.** La franja de datos (disponibles, precio típico, $/m²) aparecía después de cargar y empujaba 82 px hacia abajo el listado que ya se veía. Ahora, mientras llegan los datos, se pinta la franja vacía con su altura. |
| 555 | **Horario de la oficina en un renglón.** Contacto y Nosotros repetían los días: «Lunes a viernes: 8:00 AM - 2:00 PM» y otra vez «Lunes a viernes: 4:00 PM - 6:00 PM». Ahora dicen **«Lunes a viernes: 8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM»**, también en inglés («… and …»). La vista previa del horario en /admin/sitio dice lo mismo. |
| 556 | **Panel en celular, texto de al menos 12 px.** Pasaron a 12 px: las etiquetas de la barra inferior (11.5 px), el contador de la campana de avisos (10.9 px), el título de «Atajos» (11.2 px), los días de la semana de la agenda (9.9 px) y los meses de la gráfica de reportes (9.6 px). En la gráfica, con más de 8 meses se nombra uno sí y uno no para que quepan. Cada barra sigue diciendo su mes a los lectores de pantalla, y el botón de ver como tabla los muestra todos. |

## Notas

- Carga inicial después de esta tanda: **207.6 de 275 kB** de JavaScript y **14.5 de 15 kB** de CSS, comprimidos. El CSS inicial sigue justo: lo nuevo de esta tanda va en el CSS de cada página.
- **Una página pública nueva debe declararse con `lazyPage(...)`, no con `lazy(...)`.** Si no, sus textos no se bajan y aparecen llaves crudas. `e2e/i18n-reparto.spec.js` recorre todas las pantallas en español y en inglés y falla ante cualquier llave cruda. También comprueba que el inicio no pida la parte «páginas».
- Las pruebas unitarias de componentes de páginas diferidas deben esperar `ensurePagesLocale()` antes de pintar (ver `src/components/ContactRequestCard.test.jsx`).
- Revisión en el navegador de esta tanda: `e2e/auditoria-546-556.spec.js`.
