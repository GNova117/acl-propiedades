# Auditoría: puntos 507–520 (novena tanda)

Revisión del 7 de diciembre de 2026 sobre el sitio compilado (modo demostración), en computadora (1366×800) y teléfono (390×844 y 320 px). Los puntos siguen la numeración de la auditoría anterior (101–506). En esta tanda se corrigieron 507–516, 519 y 520; 517 y 518 quedan en `docs/pendientes-para-el-final.md`.

## Despliegue

Solo publicar el sitio (merge a `main`). **No hay migraciones ni secretos nuevos.**

Después de publicar, revisa en el panel → Datos del negocio que la **dirección de la oficina** tenga número y colonia. Desde este cambio, esa dirección (con código postal y ciudad) es la que sale en todo el sitio: pie de página, Nosotros, Contacto, Aviso de privacidad, Términos y datos para Google.

## Hecho

| # | Qué cambió |
|---|---|
| 507 | En la ficha, la tarjeta «¿Te interesa esta propiedad?» pasó a la columna derecha, debajo de «Agendar visita». En computadora esa columna se queda fija al bajar. La tarjeta trae arriba **WhatsApp** y **Llamar** directos, sin llenar nada, y abajo el formulario corto («que me llamen»). Si la persona escribió nombre y teléfono antes de tocar WhatsApp, el contacto queda igual en Mensajes. La columna se desplaza por dentro si mide más que la pantalla, y ya no la tapa la barra de precio. En tableta y celular, esa columna baja al final de la ficha y sigue la barra fija de abajo (Agendar · WhatsApp · Chat). |
| 508 | El ícono de WhatsApp es el logotipo de WhatsApp, ya no un teléfono. Sale en el pie, en Contacto, en la barra del celular, en la barra de precio y en la tarjeta de la ficha. En teléfonos de menos de 390 px, el botón de WhatsApp de la barra queda solo con el logotipo: antes, a 320 px, el botón «Chat» quedaba cortado. |
| 509 | En Contacto basta con **teléfono o correo**, y el mensaje es opcional; si no se escribe, en Mensajes queda «Pidió que lo contacten». Los campos obligatorios llevan asterisco. El teléfono va primero («Teléfono o WhatsApp»). En el celular, Llamar y WhatsApp van **antes** del formulario y el mapa al final. |
| 510 | El saludo de temporada se puede **cerrar** con la ×. No vuelve a salir en esa temporada en ese navegador, pero la siguiente fiesta sí se muestra. En el celular el saludo va en un renglón (solo la primera frase). El buscador del inicio pasó de 5 renglones a 3: tipo y zona a la par, los dos precios a la par y el botón. Ahora el botón «Buscar propiedades» se ve sin bajar, y los campos usan letra de 16 px para que el iPhone no haga zoom. A 320 px, tipo y zona vuelven a ir cada uno en su renglón. |
| 511 | La búsqueda por texto ignora palabras de relleno («con», «de», «en», «para»…). Toma el plural como singular («casas», «jardines») y busca también en el **tipo** («depa», «depto», «lote») y en las **amenidades** («alberca», «piscina», «mascotas», «jardín», «amueblado», «clima»…). También entiende «renta» y «venta». Ahora «casa con alberca» encuentra las casas con alberca. La misma lógica corre en Supabase y en modo demostración (`src/lib/propertySearch.js`). |
| 512 | Los plurales se escriben bien: «1 Baño», «2 Estacionamientos», «Tiene 1 recámara». Aplica a tarjetas, mapa, desarrollos, ficha, descripción para Google y preguntas frecuentes. Las preguntas también dicen «No cuenta con estacionamiento propio» cuando hay 0 cajones o 0 andenes. |
| 513 | «Modo presentación» solo aparece si hay una sesión del panel abierta en ese navegador. |
| 514 | Ficha en computadora: el precio tiene un ancho máximo y sus botones bajan de renglón, así que el título ya no queda en 3 renglones angostos. Descripción, botón del PDF, Amenidades y Ubicación tienen espacio entre sí. «Espacios similares» ahora se llama **«Propiedades similares»** y va en una rejilla que llena el ancho. Si del mismo tipo hay menos de 3, se completa con otras de la misma operación (venta o renta) y precio parecido. |
| 515 | /desarrollos ya no se mueve al cargar: el desplazamiento de diseño bajó de 0.14 a 0 en computadora y en celular. Mientras llegan los datos se muestran siluetas de tarjeta del alto de la página. La página 404 tenía lo mismo (0.17) y también quedó en 0. |
| 516 | El domicilio está **completo e igual en todas partes**: «Blvd. Independencia 2600, Local 16, Plaza San Luciano, Estrella, 27010 Torreón, Coahuila». Sale en el pie, Nosotros, Contacto, el chat, el Aviso de privacidad y los Términos. El aviso y los Términos ya no traen el domicilio, el correo ni el teléfono escritos en el texto: los toman de los datos del panel, así que cambiarlos ahí los cambia en todo el sitio. El campo «Dirección corta (pie del sitio)» ya no se usa (el valor guardado no se borra). Una prueba vigila que nadie vuelva a escribir el domicilio, el correo o el teléfono dentro de las traducciones. Ajuste posterior: en el aviso de privacidad y en el inicio, el teléfono ya no se parte entre dos renglones («871 324» / «3271»). |
| 519 | El sitio público ya no descarga el código de datos del panel (cuentas, clientes, documentos, prospectos, ventas, operaciones, construcción y operaciones compartidas). Ese código se baja la primera vez que se usa uno de sus métodos; normalmente eso pasa al entrar al panel o a una página con enlace privado (firma, expediente, selección…). Medido en el sitio compilado con Supabase: **unos 17 kB comprimidos menos en cada página pública** (inicio de 309 a 292 kB de JavaScript; ficha de 340 a 327 kB). Es menos que los ~46 kB que estimé en la revisión: parte de ese código también lo usa el sitio y se sigue descargando. El código del panel va en su propio archivo (~10 kB comprimidos). Cómo funciona: `src/lib/supabaseBackend.js` y `src/lib/supabaseBackendPanel.js`. Si se agrega un método a un módulo del panel, también hay que agregarlo a `src/lib/backend/supabase/panelMethodNames.js`; la prueba `panelMethods.test.js` avisa si falta. |
| 520 | «Publicada hace X días» solo se muestra los primeros **30 días**. El panel sigue mostrando la antigüedad completa. |

## Pendiente

- **517. Propiedades en inglés.** La interfaz se traduce, pero los títulos y las descripciones no. Hay que decidir entre un campo en inglés capturado a mano y un botón «Traducir con IA». Cualquiera de los dos necesita columnas nuevas (SQL).
- **518. Datos estructurados en los listados** (lista de propiedades y migas de pan) y un título más claro en /calculadora. Se puede hacer sin SQL.

Los dos están anotados en `docs/pendientes-para-el-final.md`.

## Pruebas

- Unitarias: `npm test` (305 archivos). Pruebas nuevas o actualizadas: búsqueda (`propertySearch.test.js`), plurales y «hace X días» (`format.test.js`), domicilio (`office.test.js`), Contacto (`ContactForm.test.jsx`), tarjeta de la ficha (`ContactRequestCard.test.jsx`), saludo (`seasons.test.js`) y métodos del panel que se bajan al usarse (`panelMethods.test.js`).
- e2e nuevo: `e2e/auditoria-507-520.spec.js`. Revisa la columna derecha de la ficha, el acomodo en computadora, la barra del celular a 320 px, el saludo cerrable, el buscador del celular y el movimiento de /desarrollos. Se actualizaron `public.spec.js` (509), `auditoria-a-y-b.spec.js` (513 y una espera que fallaba a veces en /desarrollos) y `auditoria-301-506.spec.js` (520).
- Lint: los mismos 20 avisos de antes (tope: 20). Verificación de tipos, traducciones y presupuesto de peso: sin cambios en contra (carga inicial de 242 kB de JavaScript; tope de 275).
