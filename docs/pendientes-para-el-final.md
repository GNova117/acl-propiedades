# Pendientes para el final (lista maestra)

Acuerdo: las 400 mejoras se hacen por tandas. **Lo que necesita rediseño, decisión tuya, datos de tu negocio o SQL se va guardando aquí** y se hace todo junto al final, para no estar batallando. Esta lista se actualiza en cada tanda: lo que se hace se mueve a la tabla «Hecho» del documento de su tanda y sale de aquí.

Numeración = la de `docs/auditoria-areas-de-oportunidad.md` (101–506).

## Cómo se maneja el SQL

- Todo el SQL nuevo se escribe como migración (`npm run migration:new -- "Qué hace"`), con su prueba en `supabase/testdb/tests/`.
- **Todo junto, para pegarlo una sola vez:** `supabase/pendiente-de-aplicar-0120-en-adelante.sql` (se regenera con `npm run sql:pendiente`; una prueba vigila que esté al día). Hoy trae las migraciones **0120 a 0157**. Al final de cada tanda con SQL nuevo se regenera y ese mismo archivo crece.
- **Numeración:** `0118` y `0119` son del rol de visita de solo lectura (ya en `main`, no están en este archivo). Las de esta rama empezaban en 0118 y se renumeraron a partir de la **0120** al juntar con `main`; la **0154** da a las tablas y funciones creadas después de la 0119 la misma protección de solo lectura. Si ya habías pegado las 0118 y 0119 de `main`, pega este archivo completo igual: cada bloque es re-ejecutable.
- Las funciones que dependen de SQL **se programan al final** (junto con su migración), no antes: así el sitio nunca queda esperando algo que la base todavía no tiene.

## A. Necesitan diseño o decisión tuya (sin SQL)

**Inicio y navegación**: 277 «Nosotros» con historia, años, certificaciones y fotos.

**Ficha y tarjetas**: completo (251 hecho).

**Accesibilidad que toca varias pantallas**: completa (249, 250, 252–255, 257–261 hechos; la prueba automática revisa 63 pantallas).

**Estilos globales**: completo (281, 294 y 322 hechos).

**Panel (diseño)**: completo. Hechos: 325, 326, 329, 330, 331, 332, 333, 334, 335, 336, 337.

**Idioma**: 517 títulos y descripciones de las propiedades en inglés (decidir entre un campo en inglés capturado a mano o un botón «Traducir con IA»; cualquiera de los dos necesita columnas nuevas, ver `docs/auditoria-507-520.md`).

**Contenido que solo tú puedes dar**: 199 texto propio por ciudad · 358 «te respondemos en X horas» (promesa de negocio) · 359 proceso y comisión en «Vende tu casa» · 365 créditos Fovissste, Cofinavit y Unamos · 366 enlace de precalificación Infonavit · 370 página de servicios (remodelación y construcción) · 390–394 guías, glosario y costos del comprador · 422 plantillas de descripción.

## B. Se pueden construir sin SQL (se hacen antes del final)

Ya hechos en `docs/auditoria-A-y-B.md`: 351, 357, 360, 368, 376 (pies²), 378, 381, 383, 388, 389, 396, 400, 402, 403, 404, 405, 406, 408, 409, 411, 416, 421, 427, 430, 431, 437, 440, 442 (motor), 443, 445, 446, 447, 448, 449, 461, 463, 467, 469, 470, 472, 480, 482, 486, 487, 490, 491, 492, 493, 494, 450, 452 (al editar), 465, 499 (hook común), 501, 502, 503, 505 (SQL en el CI). 364 (calculadora unificada con «Vende tu casa») ya está hecho. 500 (reglas compartidas entre backends) también está hecho. De la tanda 507–520 queda 518: datos estructurados en los listados (lista de propiedades y migas de pan) y un título más claro en /calculadora (ver `docs/auditoria-507-520.md`).

## C. Necesitan Supabase / SQL (se hacen al final, con todo el SQL junto)

**Propiedad y catálogo**: 375 página pública por asesor (**no se hace**: contradice que la ficha no muestre al asesor; ver `docs/auditoria-C.md`) · 346 (ya hecho en el cliente). Hechos en la tanda 1 (`docs/auditoria-C.md`): 339, 341, 342, 343, 344 (etiquetas), 377, 385, 386, 338 (datos). Tanda 2: 311, 412, 426, 454, 455. Tanda 3: 340, 344 (filtro), 401, 424, 172 (amenidades; los tipos propios quedan). Tanda 4: 256, 468, 432, 433. Tanda 5 (blog): 200, 418. Tanda 6: 374, 419, 444. Tanda 7: 435, 436 · Tanda 8: 413 · Tanda 9: 428, 429, 471, 473 · Tanda 10: 441 y precio de cierre · Tanda 11: 438, 439 · Tanda 12: 434 y «no avisar» la baja de precio · Tanda 13: 453, 387 · Tanda 14: 338 (sección `/rentas`), 506 (ciudades editables) · Tanda 15: 504 (renombrar una zona con alertas y prospectos) · Tanda 16: 425 (en negociación) · Tanda 17: 452 (alzas de precio de materiales) · Tanda 18: 371 (casas abiertas) · Tanda 19: 464 (preferencias de avisos) · Tanda 20: 466 (operaciones compartidas) · Tanda 21: 451 (avance de obra por enlace) · Tanda 22: 456 (datos del negocio editables) · Tanda 23: 481 (la venta se llama `venta`; publicar la migración 0156 ANTES que el sitio y volver a desplegar `alertas-propiedades`) · Tanda 24: 457 (textos del sitio editables, migración 0157), 474 (un solo contacto: Clientes y panel cuentan a los prospectos sin convertir), 235 (visor 360° sin three.js) y 179 (Secretaría traducida).

**Contenido y marketing**: 372 referidos · 373 boletín.

**Panel y operación**: 414 permisos de solo lectura por sección (hecho) · 457 textos del sitio editables (hecho: lista cerrada de textos del inicio y de Nosotros; los demás siguen en los archivos de traducción) · 474 un solo contacto (hecho en lo que se ve y se captura; las dos tablas siguen separadas, ver `docs/auditoria-C.md` Tanda 24).

## D. Necesitan datos o cuentas tuyas

213 identificadores de Meta Pixel y Google Ads · 225 proveedor de mapas con llave (MapTiler, Stadia o Mapbox) · 236 región del proyecto de Supabase (para fijar la de Vercel) · 365–366 datos de créditos · 237–238 PDFs ya hechos y plantilla optimizada (hace falta el archivo final de diseño).

## E. Rendimiento y estructura (se hacen antes del final, pero con revisión)

Hechos (ver `docs/auditoria-A-y-B.md` y `docs/auditoria-C.md`): 221, 226, 229, 234, 235 (visor 360° propio), 179 (Secretaría traducida), 483–485 (CI), 492 y 495. 203 se mantiene como decisión (no se hace). Construcción se queda en español por decisión documentada.
