# Auditoría: puntos 534–545 (undécima tanda)

Revisión del 9 de diciembre de 2026 sobre el sitio compilado (modo demostración), en computadora (1366×800) y teléfono (390×844), ya con las formas de pago y apartados de los desarrollos (#66). La numeración sigue a la de la tanda anterior (521–533). En esta tanda se corrigieron todos los puntos.

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones ni secretos nuevos.** En GitHub aparece un trabajo nuevo, `lighthouse-mobile` (ver 539).

## Hecho

| # | Qué cambió |
|---|---|
| 534 | En el mapa de la ficha de una propiedad, el botón «Pantalla completa» quedaba encima del selector **Calles/Satélite** de Leaflet, y no se podía cambiar a vista satélite (en celular y en computadora). Ahora el botón va debajo del selector. Cuando se abre el selector, su lista queda encima del botón. |
| 535 | **Lotes y departamentos en celular.** Cada tarjeta medía unos 406 px, con una foto grande que se repetía en todos los lotes del mismo modelo. Ahora es una fila: una foto chica a la izquierda y los datos a la derecha. Mide unos **175 px**, y la etiqueta «Esquina» o «Frente a área verde» va junto al título. La lista de lotes de la privada bajó de 5,371 a **2,520 px**, y la página completa de 13,868 a **10,647 px**. En computadora no cambia. |
| 536 | **Formas de pago.** (1) Ahora es la primera pestaña de la barra de secciones («Formas de pago · Modelos · Plano…»), en el mismo orden que en la página. (2) El aviso «Montos de ejemplo con el precio desde $…» se repetía en cada tarjeta; ahora aparece una sola vez, después de la explicación. En una tarjeta con descuento y varias partes se dice cuánto se paga en total. Con pago único no hace falta, porque el monto ya es el total. (3) En celular las tarjetas se deslizan de lado y se asoma la siguiente, así que la sección bajó de 836 a **467 px**. Cuando la lista se desliza, se puede mover con el teclado, y los lectores de pantalla dicen «3 formas de pago; desliza de lado para verlas todas». En computadora no es una parada más del tabulador. |
| 537 | En la tarjeta del carrusel del inicio en celular (291 px), la clave se partía en «ACL-» y «1004», y el «·» quedaba lejos de la ciudad. Ahora cada pieza va entera; si no caben juntas, la fila baja completa al siguiente renglón. |
| 538 | **El celular muestra algo desde el primer momento.** Con 4G lenta, la pantalla se quedaba en blanco unos **4 segundos** mientras bajaba y corría el JavaScript (~250 kB). Ahora el HTML ya trae el logo, en la misma pantalla de marca de siempre (`scripts/bootSplash.js` lo agrega al compilar), y la app lo quita al montarse. Cuando sigue la pantalla de marca de React, el cambio no se nota. Antes de que la app ponga el tema, el logo sigue el modo claro u oscuro del sistema. Sin JavaScript se oculta para que se lea el aviso; si en 20 s la app no arranca, se quita solo. Además, las reglas para guardar desde el panel (`backendRules`, con expedientes, comisiones y perfilamiento) ya no se bajan en cada página pública, sino solo al guardar. El JavaScript inicial bajó de 250.9 a **248.3 kB**. |
| 539 | La prueba de velocidad y accesibilidad de **Lighthouse ahora también corre en celular** (`lighthouserc.mobile.json`, trabajo `lighthouse-mobile`): inicio, listado, ficha y privada, con la emulación de teléfono y red lenta de Lighthouse. Falla por accesibilidad < 0.9 o desplazamiento de diseño > 0.1. La velocidad solo avisa: primer pintado > 3 s, LCP > 4 s o bloqueo > 600 ms. |
| 540 | Los botones del mapa tenían su nombre en inglés: «Zoom in», «Zoom out» y «Layers». Ahora dicen **«Acercar», «Alejar» y «Tipo de mapa: calles o satélite»**, en el mapa de propiedades y en el de la calculadora. En inglés siguen en inglés. |
| 541 | **Mapa de disponibilidad de la torre.** El modelo de cada departamento medía 9.9 px; ahora mide 12 px. En lo vendido solo se tacha el número: tachado, el nombre del modelo en letra chica no se alcanzaba a leer. El cuadro «Vendido» de la leyenda casi no se veía; ahora tiene un borde más marcado. |
| 542 | En la ficha de un lote en celular, «COMERCIALIZA» se salía de su recuadro cuando el nombre de la desarrolladora era largo (109 px de texto en 99 px). Ahora esa parte no se encoge, y el nombre de la desarrolladora es el que pasa a otro renglón. |
| 543 | **Textos que Google cortaba.** Las descripciones de /desarrollos, /nosotros y /aviso-de-privacidad medían 163, 169 y 196 caracteres; ahora miden 135, 141 y 99. Las de /nosotros y /aviso-de-privacidad tienen su propio texto para Google; el texto de la página no cambia. El título de /comparar-creditos bajó de 68 a 54 caracteres («Compara Infonavit, banco o contado | ACL Propiedades»). Además, cualquier descripción de más de 158 caracteres (la de una propiedad, o un texto editado en el panel) se recorta en la última palabra completa con «…» (`src/lib/seoText.js`). La vista previa de /desarrollos en WhatsApp (`middleware.js`) ahora dice lo mismo que la página. |
| 544 | /desarrollos y /blog mandan a Google la **lista de lo que se ve** (`ItemList`), igual que los listados de propiedades: los desarrollos del tipo elegido y los artículos de la página. |
| 545 | GitHub avisaba que `actions/checkout`, `actions/setup-node` y `actions/cache` v4 usan Node 20, que ya está obsoleto. Se pasaron a **v5** en `ci.yml` y `backup.yml`. |

## Notas

- El CSS inicial va en **14.6 de 15 kB** (comprimido). Lo que se agregue de estilo global conviene ponerlo en el CSS de su página, o subir el tope a propósito.
- La pantalla de arranque solo existe en el sitio compilado (`npm run build`). Con `npm run dev` no aparece, porque ahí el CSS llega por JavaScript.
- Medición en celular, emulado con 4G lenta y el procesador 4 veces más lento, sobre el sitio sin comprimir:
  - **Primer pintado:** bajó de 4.0–4.6 s a **1.1 s** en inicio, listado, ficha y privada.
  - **El contenido completo (LCP):** sigue en 4–5.4 s. Depende del JavaScript, que solo bajó 2.6 kB. Lo que queda de la carga inicial (desarrollos, visitas, blog) lo usa el propio inicio, así que bajarlo más pide separar el inicio en partes. Eso queda para otra tanda.
- Primera corrida de Lighthouse en celular (en GitHub, sobre este PR): accesibilidad y desplazamiento de diseño pasan en las cuatro páginas. La velocidad solo avisa:
  - Rendimiento del inicio: **0.41**.
  - LCP: 5.5 a 7.8 s.
  - Bloqueo en el inicio: 1.3 s.
  - Primer pintado: ~3.9 s.

  El primer pintado de Lighthouse no refleja la pantalla de arranque. Lighthouse no espera de verdad con red lenta: calcula los tiempos a partir de una carga rápida. En esa carga rápida el JavaScript ya llegó cuando la página pinta, así que el cálculo lo cuenta antes del primer pintado. Medido con la red y el procesador frenados de verdad, el primer pintado es de 1.1 s (ver arriba). Los avisos de LCP y bloqueo sí son reales: son el siguiente paso (separar el inicio en partes).

## Pruebas

- Unitarias: `npm test` (311 archivos). Nuevas:
  - `scripts/bootSplash.test.js`: la pantalla de arranque en el HTML.
  - `src/lib/seoText.test.js`: el recorte de descripciones.
- e2e nuevo: `e2e/auditoria-534-545.spec.js`. Revisa:
  - El selector de capas alcanzable y los nombres en español del mapa.
  - La clave entera en la tarjeta.
  - La fila compacta de lotes en celular.
  - Formas de pago en la barra, el aviso una vez y el deslizamiento en celular.
  - El mapa de la torre.
  - «Comercializa» sin desbordarse.
  - Longitud de descripciones y títulos.
  - `ItemList` en /desarrollos y /blog.
  - La pantalla de arranque en el HTML, quitada al montar.
- Se actualizó `auditoria-521-532.spec.js`: la barra de secciones ahora empieza con «Formas de pago».
- Lint: 20 avisos, los mismos de antes (tope: 20). Verificación de tipos, esquema y traducciones: sin errores. Peso: 248.3 kB de JavaScript inicial (tope 275) y 14.6 kB de CSS (tope 15).
