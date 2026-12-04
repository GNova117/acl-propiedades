# Grupo C (necesita SQL), por tandas

Cada tanda trae su migración (todas se juntan en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`, que se pega **una sola vez** en el SQL Editor), su prueba de SQL en `supabase/testdb/tests/` y las pantallas que la usan.

## Tanda 1 · Más datos en la propiedad (migración 0133)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor de Supabase (o solo la migración `0133`; es re-ejecutable).
2. Publicar el sitio. El orden no importa: si el sitio se publica **antes** que el SQL, guardar una propiedad sigue funcionando (sin los datos nuevos); si alguien captura uno de los datos nuevos antes de correr el SQL, el panel muestra el error en vez de tirar lo que escribió.

### Hecho

| # | Qué cambió |
|---|---|
| 341 | Terreno y construcción por separado (`land_m2`, `built_m2`). `area_m2` sigue siendo la superficie principal con la que se filtra. |
| 342 | Cuota de mantenimiento mensual (MXN) en casas y departamentos. |
| 343 | Datos de terreno: frente, fondo, uso de suelo y topografía (los servicios ya existían). |
| 344 | Créditos que acepta la propiedad (Infonavit, Fovissste, bancario, contado), como etiquetas en la ficha. Solo salen en venta. |
| 377 | Naves: potencia eléctrica (kVA), distancia a carretera y a aduana, parque industrial (andenes y altura ya existían). |
| 385 | «Privada o fraccionamiento cerrado»: dato en la ficha y filtro del listado («Solo en privada…», `?privada=1`, con su chip). |
| 386 | Departamentos: piso, elevador (sí/no) y cajones asignados. |
| 338 (datos) | Condiciones de renta: depósito, mascotas, amueblado, plazo mínimo y fecha de disponibilidad, en el formulario y en la ficha. **La sección `/rentas` con sus filtros no se hizo** (ver abajo). |
| 339 | Precio por m² en la ficha y en las tarjetas (solo ventas) y orden «Menor precio por m²». Lo calcula la base (`price_per_m2`, construcción en casa y departamento, terreno en terreno, superficie principal si falta); el modo demo usa la misma regla. |
| (extra) | Al agregar la columna calculada, la prueba de `updated_at` (0132) detectó que su disparador creía que había cambios en cada guardado; la 0133 lo corrige. |

Todo es opcional: lo que se deja vacío no se muestra. Las propiedades existentes no cambian.

### Cómo está hecho

- `src/lib/propertyExtras.js`: reglas puras (normalizar lo del formulario, precio por m², créditos, respaldo si la base aún no tiene las columnas); `propertyExtrasRows.js`: filas de la ficha.
- `src/lib/backendRules.js` (`propertyFields`) las incluye, así que el modo demo y Supabase guardan lo mismo.
- Formulario: bloque «Más datos (opcionales)» (paso Características), con los campos que corresponden al tipo y a si es renta.

### Pendiente de esta tanda

- **338**: la sección propia `/rentas` con filtros de precio mensual, amueblado, mascotas, depósito, plazo y disponibilidad. Los datos ya se capturan; falta la pantalla y los filtros (conviene hacerla cuando haya rentas reales cargadas).
- **344** como *filtro* («solo con Infonavit»): hoy son etiquetas.
- **340** («solo rebajadas» y orden «Rebajadas»): no entra en esta tanda.

### Pruebas

- SQL: `21_datos_nuevos_de_propiedad.sql` (precio por m², validaciones, créditos permitidos). Unitarias: `propertyExtras`, `propertyExtrasRows`, filtro/chip y demo backend. e2e: `e2e/grupo-c-datos-propiedad.spec.js`.

## Tanda 2 · Gestión de propiedades (migración 0134)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0134`; es re-ejecutable). Crea las columnas `featured_at`, `deleted_at`, `archived_at` y `faqs`, las tablas `property_owners` y `property_archive_rule`, las funciones `ventas_por_archivar` y `archivar_vendidas` y el trabajo diario `archivar-vendidas` (08:10 UTC).
2. Publicar el sitio. Si se publica **antes** que el SQL: el listado y guardar propiedades siguen funcionando (se reintenta sin las columnas nuevas), el inicio no tiene fijadas, y papelera/propietario/regla muestran «necesita correr el SQL» o no hacen nada hasta entonces.

### Hecho

| # | Qué cambió |
|---|---|
| 455 | «Destacar en el inicio» / «Quitar de destacadas» en el menú «Más» de cada propiedad disponible. Las fijadas salen primero en las destacadas del inicio (la más reciente arriba) y luego siguen eligiéndose solas por rebaja y fecha. En el listado llevan la etiqueta «Destacada». |
| 454 | «Eliminar» ahora es **«Mover a la papelera»** (también en lote): la propiedad queda inactiva (el público no la ve) y desaparece del listado, pero se puede restaurar. Nueva pantalla **Papelera y archivo** (`/admin/propiedades/papelera`): restaurar o **eliminar para siempre** (con confirmación; ahí sí se borran fotos, visitas y bitácora). Al restaurar vuelve como borrador. |
| 412 | «Archivar» a mano (menú «Más») y regla automática: las vendidas con más de N días (30–3650, por omisión 180) se archivan solas cada día (inactivas, con marca; conservan todo el historial). **Viene apagada**; se enciende en Papelera y archivo, donde también dice cuántas archivaría hoy. La fecha es la de la venta registrada (o, sin venta, la última vez que cambió la propiedad). Se restauran desde la misma pantalla. |
| 426 | Propietario (cliente vendedor) ligado a la propiedad, desde el paso «Publicar» del formulario. Vive en una tabla aparte solo para el personal (la API pública no lo devuelve). «Avisar al dueño» ahora va dirigido a su nombre y abre WhatsApp directo con su número. |
| 311 | Preguntas frecuentes propias (hasta 10, con pregunta y respuesta) en el formulario; la ficha las suma a las que arma sola y salen también en los datos estructurados de búsqueda. Las filas incompletas no se guardan. |
| (extra) | En la lista de propiedades había un estatus «Rentada» repetido en el filtro; se quitó el duplicado. |

### Cómo está hecho

- `src/lib/propertyTrash.js` (papelera/archivo), `soldArchive.js` (misma regla que la función SQL), `propertyFaqs.js`; `propertyExtras.js` ahora incluye `faqs` en el respaldo por si la base aún no tiene la columna.
- Los dos backends (demo y Supabase) tienen los mismos métodos: `trashProperty`, `restoreProperty`, `archiveProperty`, `setPropertyFeatured`, `getPropertyOwner`/`setPropertyOwner`, `getArchiveRule`/`saveArchiveRule`, `countSoldToArchive`. En el modo demo no hay trabajo diario: la regla se aplica al abrir Papelera y archivo.

### Pendiente de esta tanda

- **425** («en negociación»): toca todas las pantallas que enumeran estatus; conviene hacerlo aparte.
- Avisar por correo antes de vaciar la papelera: no hay vaciado automático (a propósito: los archivos de Storage se limpian desde la app al eliminar para siempre).

### Pruebas

- SQL: `22_propiedades_papelera_archivo_y_mas.sql`. Unitarias: `propertyTrash`, `soldArchive`, `propertyFaqs`, `propertyExtras`, `propertyBadges`. e2e: `e2e/grupo-c-gestion-propiedades.spec.js`.

## Tanda 3 · Listado y filtros (migración 0135)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0135`; es re-ejecutable). Crea la función `public_zone_counts()` y la columna `label_en` en amenidades y tipos.
2. Publicar el sitio. Si se publica **antes** que el SQL, todo sigue funcionando: los números de zona se calculan con una consulta ligera de respaldo y el nombre en inglés cae a la traducción de fábrica.

### Hecho

| # | Qué cambió |
|---|---|
| 401 | El selector de zona del buscador del inicio y del filtro del listado muestra cuántas propiedades hay en cada una («Senderos (4)»). El número cuenta **lo que ese listado muestra**: propiedades activas, disponibles o apartadas, y solo los tipos de esa sección (las naves tienen su propio listado), así que coincide con los resultados. Lo calcula la base por zona y por tipo; se guarda un minuto en el navegador. |
| 340 | Filtro «Solo con precio rebajado» (`?rebajadas=1`), con su chip: propiedades que bajaron de precio en los últimos 30 días (la misma regla de la etiqueta «Bajó de precio»). El orden «Recién publicadas» ya existe como «Más recientes». |
| 344 | Filtro «Acepta crédito» (Infonavit, Fovissste, bancario, contado; `?credito=…`), con su chip, sobre las etiquetas de la tanda 1. |
| 424 | Historial de precios con **gráfica de escalones** en la pantalla Historial de cada propiedad (de la bitácora de cambios que ya existía: no hizo falta tabla nueva): de cuánto a cuánto, cuántos cambios y el cambio porcentual. La tabla de cambios de abajo es el detalle accesible; la gráfica trae título y descripción para lectores de pantalla. |
| 172 | Nombres de amenidades en inglés. Las 8 de fábrica ya salen traducidas («Pool», «24/7 security»…); el equipo puede poner el suyo desde Zonas y precios (campo «Nombre en inglés», para amenidades nuevas o para cambiar el de fábrica). Aplica en la ficha, el texto de «Compartir», el filtro y los chips. |

### Pendiente de esta tanda

- **172, tipos de propiedad propios**: los cuatro de fábrica ya se traducen; un tipo que el equipo crea sigue mostrándose con su nombre tal cual en inglés (hay 34 lugares que lo muestran por clave). Queda para cuando haya tipos propios reales.
- **256 y 468** (descripción y etiqueta por foto): toca el cargador de fotos y la galería; va en la tanda 4.

### Pruebas

- SQL: `23_conteo_por_zona_y_nombres_en_ingles.sql`. Unitarias: `zoneCounts`, `priceHistory`, `amenityLabel`, filtros y chips, modo demo. e2e: `e2e/grupo-c-listado.spec.js` (el e2e detectó que el primer conteo incluía naves que el listado no muestra; por eso es por tipo).

## Tanda 4 · Fotos con descripción y agenda con tipo (migración 0136)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0136`; es re-ejecutable). Agrega `properties.image_meta` y `agenda_citas.kind` (las citas que ya existen quedan como «visita» si traen propiedad y «otro» si no).
2. Publicar el sitio. Si se publica **antes** que el SQL: guardar propiedades y citas sigue funcionando; solo falla guardar un dato nuevo (una foto descrita o un tipo de cita distinto de «visita») hasta correr el SQL, y el panel muestra el error sin perder lo escrito.

### Hecho

| # | Qué cambió |
|---|---|
| 256 | Cada foto **ya guardada** de una propiedad tiene su descripción (texto alternativo) en el paso «Fotos» del formulario. La galería de la ficha (foto principal y visor ampliado) la usa; sin descripción queda «Espacio — Título» y, sin espacio, el «Título - número» de siempre. |
| 468 | Espacio de cada foto (fachada, sala, comedor, cocina, recámara, baño, patio o jardín, cochera, vista aérea, plano, otro) y botón **«Ordenar fotos por espacio»** (fachada primero; lo que no tiene espacio al final; la foto principal sigue siendo la misma). Las fotos recién subidas se describen después de guardar la propiedad (todavía no tienen dirección): el formulario lo avisa. Se guarda como una huella corta por foto, no la dirección completa, y al guardar una propiedad sin tocar las fotos (activar/desactivar, cambios en lote) no se pierde. |
| 433 | Tipo de cita (visita, firma, avalúo, entrega, otro): se elige al capturar, sale en la lista con su color **y su nombre** (el color solo no basta), en el calendario con una franja del mismo color y hay una leyenda arriba. |
| 432 | Al guardar una cita, si la anterior o la siguiente del mismo asesor ese día queda en otra zona sin tiempo para llegar, se avisa y se puede guardar de todos modos. Estimación gruesa: 10 min en la misma zona, 30 en otra; no avisa si no se conoce la zona. No cambia cómo se proponen los horarios en línea (eso vive en el SQL de las visitas y no se tocó). |

### Decisión: 375 no se hace

**375** (página pública por asesor con su foto, reseñas y propiedades asignadas) se deja fuera: contradice la decisión del dueño de que la ficha no muestra al asesor (354–356, 317) y expondría qué propiedades lleva cada quien. Si se quiere, se hace como página opcional solo para los asesores que acepten aparecer (`show_in_team`).

### Pruebas

- SQL: `24_fotos_con_descripcion_y_tipo_de_cita.sql`. Unitarias: `photoMeta`, `citaKinds`, `travelTime`, `backendRules`, `propertyExtras`. e2e: `e2e/grupo-c-fotos-y-agenda.spec.js`.

## Tanda 5 · Blog (migración 0137)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0137`; es re-ejecutable). Agrega los campos nuevos del blog y **cambia la política de lectura pública**: un artículo publicado con fecha futura no se ve hasta esa fecha.
2. Publicar el sitio. Si se publica **antes** que el SQL: los artículos siguen funcionando (el sitio también oculta lo programado por su cuenta); guardar un artículo sin campos nuevos funciona, y capturar uno de los nuevos muestra el error hasta correr el SQL, sin perder lo escrito.

### Hecho

| # | Qué cambió |
|---|---|
| 200 | **Categoría y etiquetas** (hasta 8) por artículo; filtro por categoría en `/blog` (`?categoria=`), **autor** («Por Ana»), **paginación** de 9 en 9 (`?pagina=`), y «sigue leyendo» ahora sugiere primero los de la misma categoría o con etiquetas en común. El tiempo de lectura ya existía. |
| 418 | **Dirección editable** (`/blog/<dirección>`, se arma sola con el título y se limpia; no se puede repetir y avisa si se cambia la de un artículo ya publicado); **título y descripción para Google** con contador de caracteres; **versión en inglés** (título, extracto y texto: quien navega en inglés la ve, y si falta se le avisa que está en español); **publicación programada** (fecha y hora; el panel lo marca «Programado» y el sitio no lo muestra hasta entonces); **vista previa** con el texto ya armado antes de publicar. |

### Pendiente de esta tanda

- Programar también la baja de un artículo (hoy solo el alta).
- Importar o traducir automáticamente el inglés: se captura a mano.

### Pruebas

- SQL: `25_blog_programado_y_mas_campos.sql` (incluye lo que ve el público). Unitarias: `blogPosts`. e2e: `e2e/grupo-c-blog.spec.js`.

## Tanda 6 · Testimonios y precio por m² de las zonas (migración 0138)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0138`; es re-ejecutable). Agrega los campos nuevos de `testimonials`, crea el bucket público `testimonial-photos` (solo el equipo con el apartado «testimonios» sube y borra) y **cierra la lectura pública** a los testimonios activos (antes la API pública también devolvía los desactivados, aunque el sitio ya los ocultaba).
2. Publicar el sitio. Si se publica **antes** que el SQL: los testimonios siguen funcionando y se pueden guardar sin lo nuevo; capturar foto, origen, fecha, propiedad o video muestra el error hasta correr el SQL, sin perder lo escrito.

### Hecho

| # | Qué cambió |
|---|---|
| 419 | **Foto, fecha, origen (directo, Google, WhatsApp, Facebook, Instagram) y propiedad ligada** en cada testimonio. En `/testimonios` se ve la foto redonda, «Reseña de Google · marzo de 2026» y, si hay propiedad que todavía se puede abrir en el sitio, «Compró: …» con su enlace. La importación automática de reseñas de Google queda como está (ya hay un bloque de reseñas de Google en la página). |
| 374 | **Video**: un enlace https (YouTube, Vimeo, Facebook…, que se abre en su sitio con `noopener`) o un archivo de video (mp4, webm…, que se reproduce en la propia tarjeta). No se cambió la política de seguridad ni se cargan reproductores de terceros. Un enlace que no sea https se rechaza al guardar. |
| 444 | La pantalla Zonas y precios dice **cuándo se actualizó** el precio por m² de cada zona y marca en ámbar las que llevan **6 meses o más**, con un aviso arriba («N zonas llevan más de 6 meses sin actualizar su precio»). Las zonas de demostración no traen fecha hasta que se les cambia el precio. |

### Pendiente

- Subir el video a la página (hoy es solo enlace; subir archivos pesados necesita un almacenamiento y un tope que conviene decidir).
- Testimonios en el inicio con foto y origen (hoy solo `/testimonios`).

### Pruebas

- SQL: `26_testimonios_con_mas_datos.sql` (incluye lo que ve el público). Unitarias: `testimonialMedia`, `backendRules`, demo backend. e2e: `e2e/grupo-c-testimonios.spec.js`.

## Tanda 7 · Clientes: etiquetas y seguimiento (migración 0139)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0139`; es re-ejecutable). Agrega `clients.tags` (hasta 8) y `clients.purchase_date`.
2. Publicar el sitio. Si se publica **antes** que el SQL: los clientes se guardan igual (sin etiquetas ni fecha de compra); capturar una etiqueta o la fecha muestra el error hasta correr el SQL, sin perder lo escrito.

### Hecho

| # | Qué cambió |
|---|---|
| 435 | **Etiquetas libres** por cliente (inversionista, primera vivienda, reubicación…; minúsculas, sin repetir, hasta 8) con sugerencias de las ya usadas. Salen bajo el nombre en la lista (tocar una la filtra), se **buscan** escribiéndolas en el buscador y hay un filtro «Etiqueta» con cuántos clientes tiene cada una. Guardar un cliente desde otra pantalla (activar/desactivar) no borra sus etiquetas. |
| 436 | **Fecha de compra** del cliente y panel **«Cumpleaños y aniversarios»** en Mi día (para quien tiene el apartado Clientes): los de los próximos 14 días, con la edad o los años de la compra, «Hoy / Mañana / En N días» y un botón **«Felicitar por WhatsApp»** con el mensaje ya escrito. El 29 de febrero se celebra el 28 en años sin bisiesto; un aniversario de «0 años» no cuenta. El cumpleaños sale de la fecha de nacimiento que ya se capturaba en los datos personales. |

### Pendiente

- El recordatorio es un panel dentro de Mi día (no manda correo ni notificación por sí solo).
- Aniversario de la venta ligado automáticamente a la propiedad vendida (hoy la fecha de compra se captura en el cliente).

### Pruebas

- SQL: `27_clientes_con_etiquetas.sql`. Unitarias: `clientFollowup` (incluye fin de año y 29 de febrero), demo backend. e2e: `e2e/grupo-c-clientes.spec.js`.

## Tanda 8 · Prospectos: perfil de compra (migración 0140)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0140`; es re-ejecutable). Agrega a `prospectos`: `credit_type`, `preapproved_amount`, `purchase_urgency` e `interest_zones` (hasta 6).
2. Publicar el sitio. Si se publica **antes** que el SQL: un prospecto sin perfil se guarda igual (no se manda ningún campo nuevo); capturar crédito, monto, urgencia o zonas muestra el error hasta correr el SQL, sin perder lo escrito.

### Hecho

| # | Qué cambió |
|---|---|
| 413 | **Perfil de compra** en el formulario del prospecto: tipo de crédito (Infonavit, Fovissste, bancario, contado, mixto), monto preaprobado y «¿cuándo quiere comprar?» (inmediata, 1–3 meses, 3–6 meses, sin prisa). Salen como chips en la tarjeta y en la ficha, y hay un filtro **«Compran pronto»** (inmediata o 1–3 meses) que también se guarda en las vistas. Además, **otras zonas de interés** (hasta 6): una propiedad coincide si está en la zona de «qué busca» o en cualquiera de ellas, respetando tipo y presupuesto. |

### Decisiones

- El perfil va en **columnas propias**, no dentro de `search_criteria`: así un prospecto que solo tiene crédito o urgencia no coincide con *todas* las propiedades (`hasCriteria` solo cuenta «qué busca» y las zonas de interés).
- Vaciar el perfil de un prospecto que ya lo tenía lo borra de verdad (se manda `null`/`[]`); si nunca tuvo perfil no se manda nada.

### Pendiente

- El monto preaprobado no se usa todavía para filtrar propiedades (el presupuesto máximo de «qué busca» sigue siendo el criterio).

### Pruebas

- SQL: `28_prospectos_con_perfil_de_compra.sql`. Unitarias: `prospectProfile`, `prospectMatch` (varias zonas). e2e: `e2e/grupo-c-prospectos.spec.js`.

## Tanda 9 · Mensajes: spam, sin atender, plantillas y novedades (migración 0141)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0141`; es re-ejecutable). Crea `blocked_contacts`, `message_templates` y `site_updates_seen`, el trigger que marca como spam y cambia los dos avisos por evento (WhatsApp y push) para que **no** corran con mensajes de spam.
2. Publicar el sitio. Si se publica **antes** que el SQL: la bandeja funciona igual; «Spam y bloquear» y las plantillas editadas muestran error hasta correr el SQL (la lista de bloqueados y las plantillas se leen con tolerancia: vacías), y las novedades sin leer simplemente no avisan.

### Hecho

| # | Qué cambió |
|---|---|
| 428 | **«Spam y bloquear»** en cada mensaje (menú «Más»): lo marca como spam y bloquea su correo y teléfono. Los mensajes nuevos de un contacto bloqueado entran **ya como spam**: no se borran (se revisan con el filtro «Spam»), no cuentan en el contador del menú y **no mandan aviso por WhatsApp ni push**. El correo se compara en minúsculas y el teléfono por sus últimos 10 dígitos, con cualquier formato. Hay un panel **«Contactos bloqueados»** con cuántos intentos lleva cada uno y «Desbloquear»; «No es spam» regresa el mensaje a «nuevo» y desbloquea a ese contacto. |
| 429 | Un mensaje **nuevo** con **2 h o más sin atender** muestra «Sin atender hace N h/días» en la bandeja, hay una casilla para ver solo esos y, en el Panel y la campana, el aviso de «Mensajes sin contestar» se pone en rojo y lleva primero a los más viejos. No cuentan las alertas de búsqueda ni los avisos de visita ya reservada o cambiada. |
| 471 | **Novedades del sitio sin leer**: aviso en el Panel y la campana, insignia con el número en el menú (Sitio → Novedades, y en «Más» del teléfono) y marca «Nueva» en cada entrada al abrir la pantalla; abrirla las da por leídas (por persona). Lo que uno mismo escribe no cuenta; quien nunca la abrió solo ve las de los últimos 30 días. |
| 473 | **Plantillas de respuesta editables** (Mensajes → «Editar plantillas de respuesta»): disponibilidad, precio, agendar visita y agradecimiento, con `{{name}}`, `{{property}}` y `{{price}}`, vista previa, aviso si se escribe una variable que no existe y «Restablecer» al texto original. Lo que no se edita sigue con el texto de siempre. |

### Decisiones

- El spam **no se descarta**: así se puede rescatar un falso positivo y se ve cuánto intenta el contacto. El costo es que las filas de spam se acumulan (la depuración diaria de mensajes de contacto ya las borra con el resto).
- El bloqueo es por contacto (correo o teléfono), no por IP ni por contenido: frenar bots de verdad sigue necesitando Turnstile (ya anotado en «Freno de envíos públicos»).

### Pendiente

- El recordatorio de «sin atender» es un aviso dentro del panel; no manda notificación ni WhatsApp por sí solo a las 2 h (eso pide una función programada nueva).
- Las plantillas editables son las de **Mensajes** (4). Los mensajes rápidos de **Prospectos** (por etapa) y de **posventa** siguen en código.
- Un texto editado vale para cualquier idioma del mensaje (un solo texto por plantilla).

### Pruebas

- SQL: `29_mensajes_spam_plantillas_y_novedades.sql`. Unitarias: `contactBlocking`, `messageFollowup`, `messageTemplates`, `siteUpdatesUnread`. e2e: `e2e/grupo-c-mensajes.spec.js`.

## Tanda 10 · Ventas: fuente y precio de cierre (migración 0142)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0142`; es re-ejecutable). Agrega `ventas.source` (sitio, Facebook, portal, referido, letrero/QR u otro) y `ventas.final_price`.
2. Publicar el sitio. Si se publica **antes** que el SQL: registrar una venta sin fuente ni precio de cierre funciona igual (no se manda ningún campo nuevo); capturar alguno muestra el error hasta correr el SQL, sin perder lo escrito.

### Hecho

| # | Qué cambió |
|---|---|
| 441 | **Fuente de la venta**: se pregunta al marcar una propiedad como vendida («¿De dónde vino esta venta?») y al corregir una venta en Reportes. El resumen de Reportes trae **«Ventas por fuente»** con cuántas, qué porcentaje y cuánto dinero vino de cada una, y «Sin dato» para las que no tienen fuente (las anteriores y las que se omitieron). La lista de ventas y el CSV llevan la columna Fuente. |
| — | **Precio final de cierre** (opcional): si se captura, es el monto de la venta en los reportes (volumen, ticket promedio, por fuente); la lista muestra el precio de lista y el porcentaje por encima o por debajo. El CSV trae las dos columnas (cierre y lista). Un precio con letras no se guarda. |

### Decisiones

- La **utilidad** (liquidación) sigue calculándose con el precio de lista de la propiedad, como antes: cambiarla a precio de cierre haría que Reportes y la pantalla de Liquidaciones mostraran utilidades distintas para la misma casa.
- Vaciar la fuente o el precio de una venta que ya los tenía los borra de verdad; si nunca los tuvo, no se manda nada.

### Pendiente

- Usar el precio de cierre también en Liquidaciones y comisiones (hoy usan el de lista).
- Fuente de los **prospectos** (ya existe «origen» en prospectos) cruzada con la venta: hoy la fuente de la venta se captura a mano.

### Pruebas

- SQL: `30_ventas_con_fuente_y_precio_de_cierre.sql`. Unitarias: `saleSource`, `salesReport` (precio de cierre). e2e: `e2e/grupo-c-ventas.spec.js`.

---

## Tanda 11 · Firmas con «visto / abierto» y recordatorios, y documentos por actualizar (migración 0143)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0143`; es re-ejecutable). Agrega a `signing_requests` las columnas `viewed_at`, `opened_at`, `last_reminder_at` y `reminder_count`, y cambia `signing_info` (ahora anota la primera vez que se abre el enlace) y `signing_open` (anota cuándo se abrió el documento).
2. Publicar el sitio. Si se publica **antes** que el SQL: la lista de firmas se carga igual (sin las columnas nuevas) y «Recordar por WhatsApp» sale igual, solo que no se anota; todo lo demás sigue como estaba. Los documentos por actualizar (438) **no necesitan SQL**.

### Hecho

| # | Qué cambió |
|---|---|
| 439 | **Visto / no visto**: en Firmas cada solicitud pendiente dice hasta dónde llegó el cliente: «Aún sin abrir el enlace» (rojo), «Abrió el enlace, no el documento» (ámbar) o «Abrió el documento, falta firmar» (verde). El enlace cuenta como visto solo si sigue pendiente y vigente (uno vencido o ya firmado no se anota). El «abierto» se anota solo con el código bueno. Ni el visto ni el abierto los puede borrar el personal: son evidencia. |
| 439 | **Recordatorios registrados**: «Recordar por WhatsApp» anota cuándo y cuántas veces («Recordado hace 2 días (3 veces)»). El botón se resalta cuando ya toca (3 días o más desde que se mandó y sin recordatorio en los últimos 2 días), y el pendiente de hoy «Firmas sin completar» deja de listar la firma durante 2 días después de recordarle, para no insistir a ciegas. |
| 438 | **Documentos por actualizar**: en el expediente del cliente, un aviso arriba y una marca en la tarjeta indican los comprobantes de agua y luz, el estado de cuenta y la constancia fiscal que ya pasaron de 3 meses («tiene 120 días: ya conviene pedirlo de nuevo») o los que cumplen en menos de 15 días. Solo cuenta el documento más reciente de cada tipo: si ya subieron uno nuevo, el viejo no avisa. |

### Decisiones

- La antigüedad se cuenta desde la **fecha de captura o subida**, no desde la fecha que dice el documento (no hay forma fiable de leerla). Es una guía para pedir uno nuevo, no una validación.
- INE, CURP, acta, escrituras y predial **no** entran en el aviso: su vigencia no depende de cuándo se subieron.
- Las solicitudes de firma anteriores a la migración no traen dato de visto/abierto y aparecen como «Aún sin abrir el enlace» aunque el cliente ya lo hubiera abierto. Si el asesor abre el enlace él mismo para probarlo, también cuenta como visto.

### Pendiente

- Mostrar al **cliente** (en su portal) cuáles de sus comprobantes ya están viejos, para que los suba sin que el asesor se lo pida.
- Recordatorios de firma **automáticos** (hoy el asesor es quien toca el botón; uno automático necesita una función programada y un servicio de envío).

### Pruebas

- SQL: `31_firmas_con_visto_abierto_y_recordatorios.sql`. Unitarias: `signing` (avance y recordatorios), `documentFreshness`. e2e: `e2e/grupo-c-firmas.spec.js`.

---

## Tanda 12 · Citas en serie y «no avisar» una baja de precio (migración 0144)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0144`; es re-ejecutable). Agrega `agenda_citas.serie_id`, `properties.price_alert_muted_price` y actualiza el trigger `set_price_drop`.
2. Publicar el sitio. Si se publica **antes** que el SQL: crear citas con «Repetir» funciona (se crean todas, pero sueltas, sin «Cita 3 de 8» ni cancelar la serie); marcar «no avisar» guarda el precio y muestra un aviso de que no se pudo silenciar.
3. **Volver a desplegar la función `alertas-propiedades`** (`supabase functions deploy alertas-propiedades`): es la que respeta el «no avisar». Sin redesplegarla, las alertas de baja se siguen mandando como antes.

### Hecho

| # | Qué cambió |
|---|---|
| 434 | **Citas recurrentes**: al crear una cita aparece «Repetir» (cada semana, cada 2 semanas o cada mes, de 2 a 12 veces contando la primera) con una vista previa («Se crearán 4 citas; la última será el …»). Se crea una cita normal por fecha, cada una con su propio enlace `/visita/…`, ligadas por un `serie_id`. Mensual conserva el día del mes (31 → último día del mes si no existe). Se revisan los empalmes de **todas** las fechas antes de guardar. |
| 434 | En la lista de la Agenda cada cita de una serie dice «Cita 3 de 8» y trae **«Cancelar esta y las siguientes (N)»**, que cancela de un jalón las que siguen confirmadas (con el motivo). Cada cita se sigue moviendo, cerrando o borrando por separado. |
| — | **«No avisar» una baja de precio**: al bajar el precio de una propiedad, el formulario ofrece «No avisar esta baja a quienes pidieron alerta de precio». Si se marca, no se pide la confirmación de «les llegará un mensaje» y se guarda `price_alert_muted_price` = el precio nuevo: la función de alertas solo avisará si el precio baja **más** que eso. Si el precio sube, se limpia solo (la siguiente baja sí se avisa). El cambio de precio y la etiqueta «Bajó de precio» no se tocan. |

### Decisiones

- Las series **no** son una regla que se expande sola: se crean las citas de una vez (máximo 12). Así cada una puede moverse, cancelarse o quedar «realizada» sin afectar a las demás, y los recordatorios, el calendario suscribible y los enlaces de cada cita funcionan igual que siempre.
- «Repetir» necesita conexión (si no hay señal se pide guardar la cita sin repetir): la cola sin conexión solo guarda una cita.
- Editar una cita de una serie cambia solo esa cita (no hay «editar todas»).

### Pendiente

- «Editar esta y las siguientes» (cambiar hora o lugar a toda la serie) y series más largas de 12.
- Avisar a los clientes de una serie con un solo mensaje (hoy cada cita tiene su enlace).

### Pruebas

- SQL: `32_citas_en_serie_y_no_avisar_baja.sql`. Unitarias: `agendaRecurrence`, `priceAlertMute` (la función de alertas). e2e: `e2e/grupo-c-agenda-serie.spec.js`.

---

## Tanda 13 · Ajustes del sitio con interruptor de temporada y «avísame si se libera» (migraciones 0145 y 0146)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0145` y la `0146`; son re-ejecutables).
   - `0145`: tabla `site_settings` (lectura pública, escritura solo con el apartado `sitio`) y el apartado `sitio` para el rol Administrador. Para otros roles se activa en **Roles y accesos** («Ajustes del sitio (temporada)»).
   - `0146`: acepta alertas de tipo `available` y actualiza `alert_subscribe`.
2. **Volver a desplegar la función `alertas-propiedades`** (`supabase functions deploy alertas-propiedades`): es la que manda el aviso «ya está disponible otra vez». Sin redesplegarla, la alerta se guarda pero nunca se avisa.
3. Publicar el sitio. Si se publica **antes** que el SQL: el sitio sigue con las decoraciones por fecha (y `?temporada=` funciona); en la ficha de una propiedad apartada, pedir «Avísame si se libera» muestra el error genérico hasta correr la `0146`.

### Hecho

| # | Qué cambió |
|---|---|
| 453 | **Interruptor de temporada en el panel** (Oficina → «Ajustes del sitio»): decoraciones **automáticas** (por la fecha, como siempre y diciendo cuál se ve hoy), **apagadas** o **una temporada dejada puesta** (p. ej. Navidad todo diciembre). El sitio público lo lee al abrir y recuerda el último valor para pintar sin esperar la red; la lluvia de figuras espera el valor fresco (máx. 1.5 s) para no empezar si ya la apagaron. La vista previa `?temporada=…` de la dirección sigue mandando, solo en el navegador de quien la usa. |
| 387 | **«Avísame si se libera»**: la ficha de una propiedad **apartada** ofrece la alerta (WhatsApp o correo, mismo formulario y límites que las demás) además de «algo parecido». Cuando la propiedad vuelve a estar disponible, la función de alertas manda **un solo aviso** («la propiedad … ya está disponible otra vez») con su enlace para darse de baja. En el panel de Alertas aparece como «Si se libera», se puede filtrar y pasar a prospecto. La alerta de baja de precio sigue siendo solo de propiedades disponibles. |

### Decisiones

- `site_settings` es una tabla general de ajustes públicos (clave → valor): es la base para 456–457 (datos del negocio y textos editables), que **no** se hicieron aquí porque el teléfono, la dirección y los textos viven en código compartido con el prerender y los datos estructurados de Google; moverlos a la base es una decisión aparte.
- El interruptor guarda `auto`, `off` o el id de una temporada; si más adelante se quita una temporada del código, el sitio vuelve solo a «por la fecha».
- «Si se libera» avisa una vez por alerta (no cada vez que la propiedad se aparte y se libere).

### Pendiente

- 456–457: datos del negocio (teléfono, dirección, horarios, redes) y textos del inicio editables desde el panel (ver arriba).
- «Si se libera» para propiedades **vendidas o rentadas** que se reabren (hoy solo apartadas).

### Pruebas

- SQL: `33_ajustes_del_sitio_y_temporada.sql`, `34_avisame_si_se_libera.sql`. Unitarias: `seasons` (con el ajuste del panel), `priceAlertMute` (la función de alertas, también el caso `available`). e2e: `e2e/grupo-c-sitio.spec.js`.

## Tanda 14 · Sección de Rentas con filtros propios y ciudades del sitio editables (migración 0147)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0147`; es re-ejecutable). La `0147` agrega a `site_settings` la regla de la clave `cities` (de 1 a 12 nombres de texto de hasta 40 caracteres). Las columnas de renta (amueblado, mascotas, depósito, plazo, disponibilidad) ya existen desde la `0133`.
2. Publicar el sitio. Si se publica **antes** que el SQL: `/rentas` funciona completa; todo funciona igual (la lista se guarda en `site_settings`, que existe desde la `0145`); la `0147` solo agrega la validación de forma en la base. Sin la `0145` el sitio sigue con Torreón, Gómez Palacio y Lerdo.

### Hecho

| # | Qué cambió |
|---|---|
| 338 | **Sección `/rentas`** (con «Rentas» en el menú, el sitemap y la vista previa de enlaces): lista solo rentas (casas, departamentos, locales y naves) con filtros propios: **solo amuebladas**, **aceptan mascotas**, **depósito máximo**, **plazo mínimo del contrato** (hasta 1, 3, 6 o 12 meses) y **disponible a más tardar el** (fecha). Los mismos filtros aparecen en `/propiedades` al elegir *Operación = Renta*, se ven como chips de «filtros activos», viajan en la dirección (`amueblado`, `mascotas`, `deposito`, `plazo`, `disponible`) y las alertas de búsqueda creadas ahí quedan como renta. Al cambiar a venta dejan de aplicarse. Los rangos de precio sugeridos son los de renta. |
| 506 | **Ciudades del sitio editables** (Oficina → Ajustes del sitio → «Ciudades del sitio»): agregar, quitar y reordenar. De esa lista salen el pie del sitio, las páginas `/propiedades/zona/<ciudad>[/<colonia>]` (también para la vista previa de WhatsApp y el sitemap) y los grupos de zonas de los formularios (propiedad, prospecto, valuación, calculadora y Zonas). El panel avisa cuántas zonas del catálogo tiene cada ciudad y si aún no hay ninguna («Ciudad - Colonia»). Mientras llega la lista, el sitio usa la última recordada en el navegador; una dirección de una ciudad nueva espera (máx. 1.5 s) antes de decir «no existe». |

### Decisiones

- En los topes (depósito y plazo) una propiedad **sin ese dato capturado no cumple**: no se promete lo que no se sabe. «Disponible a más tardar el» sí deja pasar las que no tienen fecha (se entiende que están libres ya).
- `/rentas` no excluye naves ni terrenos: muchas naves se rentan. La sección general `/propiedades` sigue igual.
- Quitar una ciudad no borra propiedades ni zonas: solo deja de tener página propia (y sus zonas pasan al grupo «sin ciudad» en los formularios). Siempre queda al menos una.
- Las funciones puras de ciudades reciben la lista como parámetro (el servidor la pasa explícito); sin ella usan la vigente de la visita.

### Pendiente

- 504: renombrar una zona de forma transaccional con sus propiedades y alertas.
- Un mensaje propio de «sin rentas por ahora» con aviso (hoy sale el vacío general con «avísame»).

### Pruebas

- SQL: `35_ciudades_del_sitio.sql`. Unitarias: `rentFilters` (incluye las reglas de `matchesFilters`), `landingCities`. e2e: `e2e/grupo-c-rentas.spec.js` (escritorio y móvil) y `/rentas` en `e2e/smoke.spec.js`.

## Tanda 15 · Renombrar una zona de una sola vez (migración 0148)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor (o solo la `0148`; es re-ejecutable). Crea la función `rename_zone`, que solo ejecuta quien tiene el apartado `zonas`.
2. Publicar el sitio. Si se publica **antes** que el SQL, el panel sigue renombrando como antes (en dos pasos y solo propiedades) y no muestra el conteo de alertas y prospectos.

### Hecho

| # | Qué cambió |
|---|---|
| 504 | **Renombrar una zona (Zonas → Editar) ya es una sola operación**: el nombre de la zona, sus propiedades, sus desarrollos, las **alertas de búsqueda de clientes** y los **prospectos** (zona de «qué busca» y zonas de interés) cambian juntos o no cambia nada. Antes eran dos peticiones sueltas (si la segunda fallaba quedaba a medias) y las alertas y prospectos dejaban de coincidir con las propiedades. Si ya existe otra zona con ese nombre, no se mueve nada. Al terminar el panel dice cuántas alertas y prospectos se actualizaron. El modo demo hace lo mismo. |

### Decisiones

- Lo histórico **no** se toca: las valuaciones guardadas y las fotos del mercado conservan el nombre que tenían ese día.
- No se pasó la zona a un id (el cambio de fondo que sugería la auditoría): habría que migrar propiedades, alertas, prospectos, la función de alertas y los formularios. Con la función atómica se cierra el daño real (datos a medias y alertas que dejan de coincidir) sin ese riesgo.
- Renombrar una **ciudad** («Torreón») no renombra sus colonias («Torreón - Las Villas»): cada una es otra zona; se renombran una por una.

### Pendiente

- Renombrar una ciudad y sus colonias juntas.
- 425 («en negociación») y 452 (compras de materiales), que piden cambios más amplios.

### Pruebas

- SQL: `36_renombrar_zona.sql` (permisos, nombre repetido sin efecto, nombre vacío o inexistente, y que todo se mueva y nada más). Unitaria: `localBackendRenombrarZona`. e2e: `e2e/grupo-c-renombrar-zona.spec.js` (escritorio y móvil).

## Tanda 16 · «En negociación» a partir de las ofertas abiertas (sin SQL)

### Despliegue

Solo publicar el sitio: no hay migración ni función que redesplegar. Usa las ofertas que el equipo ya captura (botón «Ofertas» de cada propiedad).

### Hecho

| # | Qué cambió |
|---|---|
| 425 | **«En negociación»**: una propiedad con una o más ofertas **abiertas** (aún sin aceptar, rechazar ni retirar) se marca en Propiedades con «En negociación · N ofertas» (al pasar el cursor, la mejor oferta); si lleva **7 días o más** sin movimiento, la insignia se pone en rojo con «N días sin movimiento». Hay un nuevo filtro de estatus **«En negociación (con ofertas abiertas)»**, y **Mi día** trae el panel «En negociación» con las estancadas primero, la mejor oferta y un enlace directo al filtro (`/admin/propiedades?estatus=negociacion`). Cada asesor ve las suyas; la oficina todas. |

### Decisiones

- **No es un estatus nuevo**: se calcula de las ofertas. Así no se toca la lógica de estatus (21 archivos: sitio público, alertas, sitemap, reporte semanal, apartados) y el **público no cambia**: sigue viendo la propiedad como disponible o apartada, con sus visitas y alertas. Evita además tener que acordarse de «marcar» y «desmarcar» una propiedad aparte de sus ofertas.
- «Mejor oferta» = la más alta de un cliente; si solo hay contraofertas del propietario, la más baja de ellas (lo que pide).
- Solo cuenta una propiedad que sigue en el mercado (disponible o apartada): una oferta que quedó abierta en una propiedad ya vendida o rentada es un cabo suelto, no una negociación.

### Pendiente

- Que aceptar una oferta proponga apartar la propiedad (hoy son pasos separados).
- Ofrecer en el sitio público una insignia «con interés» (no se hizo a propósito).

### Pruebas

- Unitarias: `negotiation`. e2e: `e2e/grupo-c-negociacion.spec.js` (escritorio y móvil).

## Tanda 17 · Historial de precios de materiales y aviso de alzas (migración 0149)

### Despliegue

Ejecutar la migración `0149_historial_de_precios_de_materiales.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`) y publicar el sitio. Si el sitio se publica antes que la migración, el catálogo funciona igual: solo no muestra alzas (la tabla aún no existe y se trata como «sin historial»).

### Hecho

| # | Qué cambió |
|---|---|
| 452 | **Aviso de alzas de precio**: un disparador en la base guarda cada vez que cambia el precio interno o externo de un material del catálogo (con el precio anterior, la fecha y quién lo cambió). En **Materiales** hay un recuadro «Alzas de precio» con los materiales que subieron **X %** o más en los últimos 90 días (X por defecto 10; se cambia ahí mismo y se recuerda en ese navegador), y cada fila muestra su último cambio («▲ 25 %» o «▼ 8 %», con el precio anterior al pasar el cursor). El modo demo hace lo mismo con su propio historial. |

### Decisiones

- **El sistema no registra compras**, así que no hay «última compra» contra la cual comparar. Se compara cada precio nuevo del catálogo contra el anterior: es lo que el equipo ya captura y avisa justo cuando el catálogo se actualiza con un precio de proveedor más caro.
- El historial lo escribe el disparador (no el sitio), de modo que cualquier cambio queda registrado: formulario, importación o SQL directo.
- Renombrar un material o guardar el mismo precio **no** genera registro.
- Convive con la confirmación que ya existía al guardar un salto grande de precio (`materialPriceAlert`): aquella avisa al guardar; esta deja el rastro y la lista.

### Pendiente

- Un historial de compras real (proveedor, factura, cantidad) si algún día se quiere comparar contra lo pagado.
- Gráfica de la evolución del precio de un material.

### Pruebas

- Unitarias: `materialPrices`, `localBackendHistorialMateriales`. SQL: `37_historial_de_precios_de_materiales.sql`. e2e: `e2e/grupo-c-materiales.spec.js` (escritorio y móvil).

## Tanda 18 · Casas abiertas en la ficha y el inicio (migración 0150)

### Despliegue

Ejecutar la migración `0150_casas_abiertas.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`) y publicar el sitio. Si el sitio se publica antes que la migración, nada se rompe: la ficha y el inicio simplemente no muestran casas abiertas (la tabla aún no existe y se trata como «sin ninguna»), y el panel no puede agregar hasta que corra el SQL.

### Hecho

| # | Qué cambió |
|---|---|
| 371 | **Casas abiertas**: en el formulario de edición de cada propiedad hay un panel «Casas abiertas» para programar fechas con horario y una nota («Entrada por el portón azul»); se guardan al momento, el cierre se propone 3 horas después del inicio y el panel rechaza fechas pasadas, cierres antes del inicio y duraciones de más de 12 horas. Mientras no hayan pasado, la **ficha** muestra el bloque «Casa abierta» con el día, el horario y el botón «Agregar a mi calendario» (Google Calendar), y el **inicio** una sección «Próximas casas abiertas» (las 3 más próximas, con foto y enlace a la ficha). Pasada la hora, desaparecen solas de lo público; el panel las conserva marcadas «Ya pasó». |

### Decisiones

- **Solo propiedades disponibles y activas**: si la propiedad se aparta, se vende o se desactiva, su casa abierta deja de verse (lo hace la propia política de la base, no solo el sitio).
- Es una **fecha publicada**, no una reservación: no pide registro ni aforo. Quien llegue sin cita sigue el mismo trato que una visita normal.
- Hasta 12 horas por casa abierta y 200 caracteres de nota (la base lo exige también).
- No se muestran en Naves industriales por ahora (su formulario es otro flujo y no lo pidió la auditoría).
- Las horas se muestran en la zona horaria del navegador, que en la práctica es la de la región.

### Pendiente

- Aviso a quienes tengan una alerta sobre esa propiedad («hay casa abierta el sábado»).
- Añadir las casas abiertas al calendario del equipo (agenda) y al sitemap/JSON-LD de eventos.
- Registro de asistentes (hoy no se pide).

### Pruebas

- Unitarias: `openHouses`, `localBackendCasasAbiertas`. SQL: `38_casas_abiertas.sql`. e2e: `e2e/grupo-c-casas-abiertas.spec.js` (escritorio y móvil).

## Tanda 19 · Preferencias de avisos por usuario (migración 0151)

### Despliegue

1. Ejecutar la migración `0151_preferencias_de_avisos_por_usuario.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`).
2. **Volver a desplegar tres funciones**: `enviar-push`, `agenda-resumen-diario` y `seguimientos-resumen-diario` (las tres leen ahora las preferencias y comparten `_shared/notificationPrefs.js`).
3. Publicar el sitio.

Hasta que se haga el paso 1 la pantalla avisa que todavía no puede guardar y todos reciben todo (como hasta hoy); hasta que se hagan los redespliegues, las funciones viejas siguen mandando todo.

### Hecho

| # | Qué cambió |
|---|---|
| 464 | **«Mis avisos»** (`/admin/mis-avisos`, también desde la campana): cada persona del equipo marca o desmarca los avisos que quiere recibir, y se guarda al instante. **Push**: mensajes nuevos del sitio, prospectos sin atender, registros de clientes. **WhatsApp** (resúmenes diarios al asesor vinculado a su acceso): citas del día y seguimientos pendientes. Quien nunca entra sigue recibiendo todo. Las funciones de avisos se saltan a quien silenció ese aviso. |

### Decisiones

- **Se guarda lo que se silencia**, no lo que se activa: así un aviso nuevo que se agregue en el futuro llega a todos hasta que alguien lo apague, y quien no ha tocado nada no pierde nada.
- El tipo de cada push se reconoce por la ruta a la que lleva (o por un `kind` explícito): **no hubo que tocar los triggers** que ya estaban en la base.
- Un aviso de tipo desconocido no se puede silenciar y se manda como siempre (mejor un aviso de más que uno perdido).
- Si la tabla no existe o falla la consulta, las funciones mandan a todos: una preferencia mal leída nunca debe apagar un aviso.
- El correo se guarda en minúsculas y cada persona solo ve y escribe su propia fila (RLS).
- «WhatsApp» aquí son los resúmenes diarios que ya existían; no se agregó un canal nuevo.

### Pendiente

- Un canal por correo (hoy los avisos del equipo son push y WhatsApp).
- Horario de no molestar y avisos de otros tipos (ofertas, firmas, recordatorios de visitas) cuando existan como push.
- Que la oficina pueda ver (no cambiar) qué silenció cada persona.

### Pruebas

- Unitarias: `notificationPrefs` (cliente y funciones, con una prueba que vigila que los ids coincidan), `localBackendMisAvisos`. SQL: `39_preferencias_de_avisos.sql`. e2e: `e2e/grupo-c-mis-avisos.spec.js` (escritorio y móvil).

## Tanda 20 · Operaciones compartidas con otras inmobiliarias (migración 0152)

### Despliegue

Ejecutar la migración `0152_operaciones_compartidas_con_otras_inmobiliarias.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`) y publicar el sitio. Antes de la migración la pantalla abre vacía y no puede guardar; no afecta nada más.

### Hecho

| # | Qué cambió |
|---|---|
| 466 | **Operaciones compartidas** (`/admin/operaciones-compartidas`, en la carpeta Oficina, mismo apartado que las ventas: Reportes): registro de las ventas o rentas que se cierran a medias con otra inmobiliaria o con un asesor externo. Cada una lleva la propiedad (una nuestra o, si no, una descripción), con quién (nombre y contacto), quién aporta qué (**ellos traen al comprador** o **ellos tienen la propiedad**), su porcentaje de la comisión, la comisión total y el estado: **en proceso → cerrada, por pagar → pagada** (o cancelada). Al capturar el monto muestra al instante «A ellos: $X · Nos quedamos: $Y». Arriba, el resumen: **por pagar a otros**, **ya pagado** y cuántas siguen en proceso (las canceladas no cuentan). Cerrar o pagar exige el monto, y pagar exige la fecha de pago (no futura); la base lo exige igual. |

### Decisiones

- **Apartado Reportes, no solo socios**: a diferencia de las comisiones de los asesores (que solo ven los socios), quien lleva las ventas necesita ver y registrar esto. Si luego se quiere restringir a socios es cambiar una política.
- **Registro independiente de las liquidaciones**: no recalcula ni toca la liquidación de la propiedad. Es el control de lo que se le debe a terceros; el monto de la comisión total se captura a mano (puede diferir de lo liquidado).
- La propiedad puede ser **ajena** (no está en el sistema): se escribe su descripción. Si una propiedad nuestra se borra, la operación sobrevive con su vínculo vacío siempre que tenga descripción.
- Importes a pesos enteros; el reparto es porcentaje × comisión total.

### Pendiente

- Vincularla automáticamente con la venta o la liquidación de la propiedad cuando sea nuestra.
- Aviso de «pagos pendientes a otras inmobiliarias» en Mi día.
- Constancia o recibo del pago a la otra parte.

### Pruebas

- Unitarias: `sharedOperations`, `localBackendOperacionesCompartidas`. SQL: `40_operaciones_compartidas.sql`. e2e: `e2e/grupo-c-operaciones-compartidas.spec.js` (escritorio y móvil).

## Tanda 21 · Avance de obra de remodelación compartido con el cliente por enlace (migración 0153)

### Despliegue

1. Ejecutar la migración `0153_enlace_de_avance_de_obra_para_el_cliente.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`).
2. **Publicar la función `avance-obra`** (`supabase/functions/avance-obra`) con la verificación de JWT activada, igual que las demás. Sin ella, el enlace abre una página que dice «Este enlace ya no sirve».
3. Publicar el sitio. Antes de la migración el panel de enlaces aparece vacío y no puede crear; no afecta nada más.

### Hecho

| # | Qué cambió |
|---|---|
| 451 | En el avance de una remodelación (`/admin/remodelaciones/:id/progreso`) hay un panel **«Compartir con el cliente»**: eliges la vigencia (30, 90 o 180 días; 90 por defecto) y **Crear enlace**. El enlace (`/avance/<clave>`) se copia, se manda por WhatsApp al cliente (si tiene teléfono) o se abre en **Vista previa**. Cada enlace se puede **revocar** al instante. El cliente ve, sin cuenta, el nombre del proyecto y una línea de tiempo con las **fotos de avance** y sus notas, de la más antigua a la más reciente. |

### Decisiones

- **Solo fotos de avance**: nunca recibos, materiales, montos ni las notas internas del proyecto. La función solo devuelve `id`, fecha, nota y foto de las entradas de tipo avance.
- **Fotos con enlace firmado de 1 hora**: el archivo del bucket sigue privado; la página pide enlaces nuevos cada vez que se abre.
- **Clave de 32 caracteres hexadecimales aleatorios**; enlace inexistente, vencido o revocado responden igual (404) para no revelar cuáles existieron.
- La página no se indexa (`noindex`, `Disallow: /avance/`) y vive fuera del diseño público, como las demás páginas con clave privada.
- Máximo 200 fotos por enlace.

### Pendiente

- Saber si el cliente abrió el enlace (conteo de visitas).
- Elegir foto por foto cuáles se comparten.
- Mostrar estado o porcentaje de avance del proyecto.

### Pruebas

- Unitarias: `remodelShare`, `localBackendAvanceDeObra`, `supabase/functions/avance-obra/handler.test.js`, `seasonalRoutes`. SQL: `41_enlace_de_avance_de_obra.sql`. e2e: `e2e/grupo-c-avance-de-obra.spec.js` (escritorio y móvil).

## Tanda 22 · Datos del negocio editables desde el panel (migración 0155)

### Despliegue

Ejecutar la migración `0155_datos_del_negocio_editables_validados_en_la_base.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`) y publicar el sitio. **No hay tabla nueva**: los datos viven en `site_settings` (migración 0145, clave `office`); la 0155 solo agrega la misma revisión que hace la pantalla, para que una escritura directa a la API tampoco meta un teléfono roto o un enlace «javascript:». Antes de la migración todo funciona igual; sin la 0145 la pantalla no guarda y el sitio se queda con los valores de fábrica.

### Hecho

| # | Qué cambió |
|---|---|
| 456 | En **Sitio** (`/admin/sitio`) hay una tarjeta **«Datos del negocio»**: teléfono y WhatsApp (10 dígitos; sale en el encabezado, el pie, Inicio, Contacto, los botones de WhatsApp, la ficha en PDF, el chatbot, las publicaciones y letreros), correo, dirección corta (pie) y completa con código postal (Contacto y datos para Google), página de Facebook (vacía = se oculta el icono) y el **horario**: días abiertos y hasta 3 turnos. El horario alimenta el «Abierto ahora» de Contacto y el texto de Contacto y Nosotros, que ahora se arma solo («Lunes a viernes: 8:00 AM - 2:00 PM»). Muestra al instante cómo se verá, no deja guardar datos inválidos y **«Volver a los originales»** borra lo guardado. El sitio recuerda lo último en el navegador, así que el teléfono y el horario no esperan la red. |

### Decisiones

- **Se aplica sobre los valores de fábrica** (`src/lib/office.js` y `officeHours.js`), no los reemplaza: lo que no se cambia se queda como estaba, y borrar lo guardado deja todo como antes. Los textos del sitio dependen de un solo objeto `OFFICE`, así que cambió una sola cosa: lo derivado que se guardaba en constantes de módulo (Contacto, ficha en PDF, chatbot, publicaciones, QR, datos estructurados) ahora se lee al usarlo.
- **Datos para Google**: el negocio local (JSON-LD) sale con los datos vigentes porque el sitio los genera en el navegador, pero la página que Google recibe antes de ejecutar JavaScript conserva los valores de fábrica.
- **Facebook solo `https` de Facebook** (pantalla y base): evita enlaces maliciosos en el pie.
- Lo que no cambia desde aquí: la ciudad y el estado, el nombre del negocio, la zona de servicio, el horario de **visitas agendadas** (tiene su propia pantalla) y los **correos, avisos y mensajes automáticos** de Supabase (llevan sus propios datos en las funciones; la pantalla lo avisa).

### Pendiente

- Los textos del sitio (inicio, nosotros, misión; auditoría 457): siguen en los archivos de traducción. Es una tanda aparte: hay que decidir cuáles se editan y cómo se mantienen en dos idiomas.
- Ciudad, estado, nombre y zona de servicio editables (para una mudanza o un cambio de ciudad).
- Instagram y LinkedIn desde el panel (hoy salen de variables del despliegue si existen).
- Que los correos y avisos automáticos tomen el teléfono y el correo de aquí.

### Pruebas

- Unitarias: `officeSettings` (teléfono, Facebook, turnos, validación, aplicar y restaurar, «abierto ahora» con el horario nuevo, texto del horario en español e inglés). SQL: `42_datos_del_negocio.sql`. e2e: `e2e/grupo-c-datos-del-negocio.spec.js` (escritorio y móvil).

## Tanda 23 · La operación de venta se llama «venta» (migración 0156)

### Despliegue

**Orden importante**: primero ejecutar la migración `0156_la_operacion_de_venta_se_llama_venta_y_no_compra.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`) y **después** publicar el sitio. El sitio nuevo manda `venta`, que la restricción vieja de la base no aceptaría. Después, volver a desplegar la función `alertas-propiedades` (ya entiende los dos nombres).

Si el sitio se publica antes que la migración, guardar una propiedad nueva falla hasta que se ejecute. Si la migración va primero, el sitio viejo sigue funcionando: la base deja una **compatibilidad temporal** (un disparador) que guarda como `venta` lo que se escriba como `compra`.

### Hecho

| # | Qué cambió |
|---|---|
| 481 | El valor interno de la operación de venta pasa de `compra` a `venta`. La migración renombra las propiedades, la restricción (`venta` o `renta`), el valor de fábrica y los criterios guardados en las alertas del sitio y en el «qué busca» de los prospectos. En el sitio: formularios y filtros, semillas del modo demo, validación de precios, contexto de zonas, chatbot y alertas usan `venta`. Nadie ve diferencia: las etiquetas siguen diciendo «Venta» / «Sale». |

### Decisiones

- **Un solo lugar para el nombre**: `src/lib/operationType.js` (`normalizeOperation`, `isSaleProperty`, `operationLabel`). Todo lo que lee una operación guardada o recibida de fuera pasa por ahí.
- **Se tolera el nombre viejo al leer**, no solo al escribir: direcciones compartidas con `?operacion=compra`, alertas escritas por una pestaña vieja, el modelo del chatbot que todavía diga «compra», y la coincidencia de alertas (sitio y función) comparan los dos nombres como iguales.
- **Modo demo**: lo que ya estaba guardado en el navegador (propiedades, alertas, prospectos) se renombra una sola vez al abrir el sitio; no inventa datos ni llaves.
- **`updated_at` no se mueve** con el renombrado (si no, todas las propiedades aparecerían «modificadas hoy» y se alteraría el orden y «sin movimiento»).

### Pendiente

- Quitar la compatibilidad temporal cuando ya no queden pestañas viejas (unos días después de publicar): `drop trigger trg_properties_a_operation_venta on properties; drop function properties_operation_venta_compat();`. Si se queda, no estorba.
- Las pruebas y el código que aceptan `compra` solo como valor viejo (`operationType.js`, alertas, chatbot, demo) pueden simplificarse en esa misma limpieza.

### Pruebas

- Unitarias: `operationType`, coincidencia de alertas con el nombre viejo, chatbot («compra» se toma como venta), migración única del modo demo. SQL: `43_la_operacion_de_venta_se_llama_venta.sql` (valor de fábrica, restricción, compatibilidad, `updated_at` intacto). Las pruebas e2e y de SQL existentes ahora usan `venta`.

## Tanda 24 · Textos del sitio editables (0157), un solo contacto, visor 360° ligero y Secretaría en inglés

### Despliegue

Ejecutar la migración `0157_textos_del_sitio_editables_validados_en_la_base.sql` (viene en `supabase/pendiente-de-aplicar-0120-en-adelante.sql`) y publicar el sitio. **No hay tabla nueva**: los textos viven en `site_settings` (clave `texts`); la 0157 solo agrega la revisión en la base (lista cerrada, límites, sin `{{…}}`). Lo demás (un solo contacto, visor 360°, Secretaría) no necesita SQL.

### Hecho

| # | Qué cambió |
|---|---|
| 457 | En **Sitio** (`/admin/sitio`) hay una tarjeta **«Textos del sitio»** con los textos principales del **inicio** (título y texto del encabezado, bloque de vender, herramientas, título y descripción para Google) y de **Nosotros** (presentación, misión, visión, valores, formas de pago), cada uno en español e inglés. Lo vacío usa el texto original, que se ve como sugerencia dentro del cuadro; muestra el conteo de caracteres, no deja guardar textos demasiado largos ni con llaves de i18next, y **«Volver a los originales»** borra lo guardado. El sitio recuerda lo último en el navegador, así el inicio no parpadea con el texto viejo. |
| 474 | **Un solo contacto con etapas, sin romper nada**: en **Clientes** aparece la tarjeta «N prospectos todavía no son clientes» (con etapa, teléfono, correo, *Ver prospecto* y *Convertir en cliente*; se abre sola si aún no hay clientes), el contador de Clientes del **panel** suma «+ N prospectos sin convertir» (antes decía 0 aunque hubiera prospectos), y al **capturar un cliente nuevo** se avisa si esa persona ya existe (como prospecto o cliente, por teléfono o correo, aunque el formato cambie) y, al guardar, se ofrece ligar al prospecto con el cliente nuevo para no tenerla dos veces. |
| 235 | El visor del recorrido 360° ya **no usa three.js ni drei**: es un sombreador de WebGL propio (arrastrar, rueda, pellizco, flechas del teclado, `+`/`−`, foto grande reducida a 4096 px, aviso si la foto no carga o el navegador no tiene WebGL). El sitio público deja de bajar ~910 kB al abrir un recorrido. |
| 179 | La pantalla de **Secretaría** completa (controles de llaves y documentos, formularios, tabla, avisos, confirmaciones, fechas y encabezados de los CSV) está en español e inglés. Lo que se captura en la bitácora queda como lo escribió quien lo registró. |

### Decisiones

- **474 no fusiona las tablas** `clients` y `prospectos`: los expedientes, documentos, ventas y firmas cuelgan de `clients` y el embudo de `prospectos`, y fusionarlas habría exigido migrar datos y reescribir ambas pantallas con riesgo de perder información. Se resolvió lo que dolía: que la persona no se pierda entre las dos listas ni se capture dos veces. Una persona cuenta como «sin convertir» si su prospecto está abierto (nuevo a negociación), no está ligado a un cliente y no coincide por teléfono o correo con uno existente. Un asesor ve solo sus prospectos, como en Prospectos.
- **Textos editables en lista cerrada** (`src/lib/siteTexts.js`, la misma lista y límites que la 0157; una prueba compara ambas): nada fuera de ella se puede cambiar desde el panel. Se aplican con `i18n.addResource` encima de los de fábrica, así que vaciarlos regresa el original. El título y la descripción para Google del inicio salen del navegador; la página que Google recibe antes de ejecutar JavaScript conserva el texto de fábrica.
- **three.js sigue en el proyecto** porque el plano 3D y el recorrido de **Construcción** (herramienta interna, panel) lo usan; solo salió del visor público.

### Pendiente

- Textos del resto del sitio (otras páginas, pie, avisos) siguen en los archivos de traducción.
- 474: una vista de contacto única (una sola ficha con la línea de tiempo de prospecto y cliente) y unificar los dos formularios.
- Construcción sigue en español por decisión documentada.

### Pruebas

- Unitarias: `siteTexts` (lista, límites, normalizar y validar, aplicar y restaurar, misma lista que el SQL), `contacts` (prospectos sin convertir), `panoramaView` (la vista del visor: sin espejo, límites, arrastre y zoom). SQL: `44_textos_del_sitio.sql`. e2e: `grupo-c-textos-del-sitio`, `grupo-c-contactos-unificados` y `grupo-c-visor-360` (la foto de prueba es un degradado: comprueba que mirar a la derecha muestra el lado derecho de la foto y que la rueda no mueve la página), escritorio y teléfono.
