# Panel más cómodo para los asesores (segunda tanda)

Sigue a `docs/panel-asesor-tanda-1.md`. Son los dos puntos de la revisión del 18 de diciembre de 2026 que llevaban más
trabajo: elegir la propiedad al registrar una visita y qué hacer cuando Mi día no tiene pendientes.

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones, secretos ni funciones de Vercel nuevas.** Todo sale
de datos que ya existían (propiedades, citas de la Agenda y prospectos).

## Hecho

| Qué | Cambio |
|---|---|
| **Registrar visita: buscador de propiedad** | Antes era una lista desplegable con todo el inventario. Ahora es un campo donde se escribe el código (basta el número: «1003» encuentra «ACL-1003»), el título, la colonia o la calle, sin importar acentos ni mayúsculas (`src/components/PropertyCombobox.jsx`, `src/lib/visitPropertyPicker.js`). Las propiedades del asesor salen primero y marcadas «Tuya». Se maneja con teclado (↑ ↓ Enter Esc) y, con una sola coincidencia, Enter la elige. Escribir encima de una propiedad elegida la suelta, para no guardar una distinta de la que dice el campo. En el teléfono, deslizar la lista no elige nada: se elige al tocar. |
| **Registrar visita: citas de hoy** | Si se abre en blanco (desde Visitas o el botón «+»), arriba aparece «¿Es de una cita de hoy?» con las citas pendientes de hoy que tienen propiedad (`todaysVisitCitas`). Al tocar una se llenan la propiedad, la fecha y hora, el asesor y el nombre y teléfono de quien visitó, igual que «Registrar visita» desde la Agenda o Mi día (`citaToVisitPrefill`); al guardar, la cita queda realizada. Si ya se llega con los datos de una cita, o desde el informe de una propiedad, no se ofrecen. |
| **Mi día con el día libre** | Antes solo decía «Día libre 🎉». Ahora, si hay algo útil, agrega «Si te sobra tiempo:» con (1) los **prospectos sin seguimiento 7+ días** (la misma regla del filtro de Prospectos y de Equipo hoy), con los primeros nombres y «Ver prospectos» (`/admin/prospectos?filtro=olvidados`), y (2) las **fichas incompletas** de propiedades disponibles (la misma «ficha completa» de Propiedades), para un asesor solo las suyas, con «Completar ficha» (si es una, abre su edición) o «Completar fichas» (`/admin/propiedades?filtro=incompletas&estatus=disponible&mias=1`). Las naves industriales tienen su propio apartado y no entran. Lógica en `src/lib/freeDaySuggestions.js`. |
| **Propiedades desde un enlace** | Acepta `?filtro=incompletas` (enciende «Solo fichas incompletas») y `?mias=1` (enciende «Solo mis propiedades» esa vez, sin cambiar lo que el asesor dejó elegido). El filtro por estatus trata una propiedad sin estatus como «disponible», igual que el sitio público. |

## Pruebas

- Unitarias: `src/lib/visitPropertyPicker.test.js` y `src/lib/freeDaySuggestions.test.js`.
- En el navegador (PC y teléfono): la segunda parte de `e2e/panel-asesor-amigable.spec.js` (buscar y soltar la propiedad,
  llenar desde una cita de hoy, Día libre con sus dos enlaces). Las pruebas que elegían la propiedad en la lista vieja
  usan ahora `elegirPropiedadVisita` de `e2e/fixtures.js`.
- El modo demo entra como oficina (sin asesor ligado): «Tuya» y las fichas «tuyas» se cubren con las pruebas unitarias y se
  revisaron a mano con el rol «Asesores».

## Siguiente

La tercera tanda (listas y botones que no cabían en el teléfono) está en `docs/panel-asesor-tanda-3.md`.
