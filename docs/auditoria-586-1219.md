# Lista nueva de puntos de mejora (586–1219)

**634 puntos nuevos**, numerados del 586 al 1219 para que continúen las listas anteriores (1–585). No repiten lo ya hecho ni lo que sigue pendiente de esas listas; eso va aparte, al final, sin contarse.

Revisión del 29 de diciembre de 2026: 43 páginas del sitio y 73 pantallas del panel abiertas en computadora y teléfono (también en inglés, en modo oscuro y en tableta), más la lectura del código. La dirección pública (`acl-propiedades.vercel.app`) sigue respondiendo «no existe» (`DEPLOYMENT_NOT_FOUND`), así que se revisó **una copia del sitio con datos de ejemplo**; no se tocó ningún dato real. Lo que dependa de tus fotos, textos o precios reales puede verse distinto.

Estado al revisar: el sitio compila, pasan las 2,924 pruebas del código y, en GitHub, también las de navegador, base de datos y rapidez de la última versión. No salieron errores en la consola y ninguna página se desborda a los lados en el teléfono.

Cada punto dice qué pasa y qué hacer; al final, entre `comillas`, va el archivo donde se arregla. «Comprobado» quiere decir que se reprodujo paso a paso. Los marcados con ⚠️ son los que conviene atender primero.

## Resumen

| Apartado | Puntos | Números |
|---|---:|---|
| Inicio, menú y pie de página | 35 | 586–620 |
| Listados, filtros y mapa | 44 | 621–664 |
| Ficha de una propiedad y agendar visita | 31 | 665–695 |
| Torres y desarrollos (privadas) | 30 | 696–725 |
| Calculadoras, créditos, «Vende tu casa» y guía del comprador | 31 | 726–756 |
| Contacto, Nosotros, blog, favoritos y páginas legales | 36 | 757–792 |
| Chat, alertas y aplicación instalada | 30 | 793–822 |
| Enlaces privados que recibe el cliente (visita, firma, documentos, encuesta…) | 36 | 823–858 |
| Google, vistas previas y redes | 26 | 859–884 |
| Marco del panel (menú, búsqueda, avisos y formularios) | 29 | 885–913 |
| Panel principal, Mi día y Equipo hoy | 20 | 914–933 |
| Propiedades y desarrollos en el panel | 46 | 934–979 |
| Prospectos, clientes, mensajes y alertas (panel) | 43 | 980–1022 |
| Agenda, visitas e informes | 30 | 1023–1052 |
| Gastos, bitácora, utilidad, valuación, zonas, inspecciones y remodelaciones | 44 | 1053–1096 |
| Documentos, firmas, avalúos, créditos y plantillas | 26 | 1097–1122 |
| Reportes, embudo, comisiones y operaciones compartidas | 26 | 1123–1148 |
| Oficina: ajustes, roles, Secretaría, blog, ayuda y acceso | 43 | 1149–1191 |
| Técnica: rapidez, pruebas, seguridad y mantenimiento | 28 | 1192–1219 |
| **Total** | **634** | 586–1219 |

## Lo más urgente

**Se borra o se pierde información**

- **934.** Apagar o prender «Activa» en la lista de propiedades borra todos los videos y fotos 360° de esa casa.
- **1053.** Guardar el precio de una zona borra los precios que se habían escrito en las demás.
- **1054.** En Materiales pasa lo mismo con los precios de la mano de obra.
- **1149.** Si Ajustes del sitio no pudo leer tus ciudades, al guardar las cambia por las de fábrica.
- **1150.** Mis avisos puede volver a encender todo lo que la persona había apagado.
- **885.** Cambiar de pantalla en el panel con un formulario a medias lo borra sin preguntar.

**Se pierden clientes o citas**

- **980.** El botón de WhatsApp de Mensajes no abre el chat, porque le falta el 52 de México.
- **621.** Una alerta hecha desde la página de una colonia se guarda sin la colonia y avisaría de todo.
- **622.** Una alerta con la zona escrita a mano («Torreón») nunca avisa.
- **914.** Si falla el internet, «Mi día» le dice al asesor que no tiene citas.
- **666.** La solicitud de visita acepta «123» como teléfono.
- **794.** Después de 40 mensajes el chat contesta «Algo salió mal» a todo, hasta empezar otra plática.
- **828.** Con mala señal, el cliente que va a firmar ve que el enlace no existe.
- **841.** El cliente puede creer que confirmó un documento que no se guardó.

**Dice algo que no es, o no funciona**

- **1055.** Una inspección vacía sale como «Verde: apta para avalúo».
- **1151.** En Secretaría, cerrar la pregunta de la firma registra la llave como devuelta.
- **586.** Girar la tableta con el menú abierto congela la página.
- **793.** El botón «Dictar» no sirve en el sitio publicado: el propio sitio bloquea el micrófono.
- **700.** Un desarrollo sin amenidades capturadas no muestra su ubicación.
- **742.** El 1 de febrero de 2027 cambia la UMA y las cuentas del crédito Infonavit quedarán mal.
- **665.** Al pedir una visita no se muestra el aviso de privacidad.
- **1217.** Si los recordatorios o las alertas dejan de salir, en el panel no se nota.

## Puntos que se arreglan juntos

Muchos puntos tienen la misma causa. Con una sola pieza bien hecha se resuelven varios de una vez:

| Qué pasa | Puntos |
|---|---|
| Si falla el internet, la pantalla dice «no hay nada» | 624, 626, 698, 699, 768, 777, 782, 828, 847, 889, 914, 920, 1013, 1081, 1106, 1144, 1170 |
| Se pierde lo que se estaba escribiendo | 834, 885, 886, 887, 1053, 1054, 1056, 1068, 1107 |
| Los filtros se borran al volver | 703, 747, 936, 991, 1035, 1124 |
| Buscadores que no encuentran por un acento | 629, 809, 935, 989 |
| Cantidades de dinero sin comas | 591, 704, 745, 900 |
| Botones y enlaces muy chicos para el dedo | 602, 603, 614, 688, 760, 763, 902 |
| Listas larguísimas para elegir cliente o casa | 913, 901, 1130 |

## Inicio, menú y pie de página (586–620)

586. ⚠️ En tableta o en una ventana angosta, si el menú está abierto y la pantalla se gira o se ensancha, el menú desaparece y la página queda congelada hasta recargar (comprobado). Cerrar el menú al pasar a la vista ancha. `src/components/Header.jsx:185`
587. El botón «Buscar» de «Buscar por código», en la portada, tiene letra oscura sobre fondo oscuro y casi no se lee. Darle el mismo estilo claro que los demás botones de la portada. `src/components/SearchBar.jsx`, `src/index.css:249`
588. Si el código escrito en la portada no existe, el aviso se ve pero un lector de pantalla no lo anuncia. Marcarlo como alerta (`role="alert"`). `src/components/SearchBar.jsx`
589. El buscador de la portada no pregunta si se quiere comprar o rentar, así que las rentas salen mezcladas con las casas en venta de precio bajo. Agregar «Comprar / Rentar» como primera opción.
590. El buscador de la portada no permite pedir recámaras, el dato que casi cualquier familia usa para descartar casas. Agregarlo junto al tipo.
591. Los precios del buscador de la portada se escriben sin comas y es fácil errar un cero. Mostrar «2,500,000» mientras se teclea, o una lista de rangos como la del listado.
592. Después de elegir tipo o zona en la portada no se sabe cuántas propiedades hay hasta cambiar de página. Poner el número en el botón: «Ver 12 propiedades».
593. Para mostrar tres artículos y seis testimonios, la portada baja todos los artículos y todos los testimonios. Pedir solo los que se van a pintar. `src/pages/Home.jsx:79-84`
594. Las notas del blog sin foto de portada salen en el inicio como un bloque azul vacío. Usar una imagen de reemplazo con el logotipo o el tema del artículo.
595. En computadora hay huecos de unos 150 px entre una sección y la siguiente, y la portada se siente larga y vacía. Reducir el espacio a la mitad.
596. Las tarjetas destacadas de una misma fila quedan de distinta altura cuando un título ocupa dos renglones o falta un dato. Igualar la altura y alinear abajo los botones.
597. Las destacadas no alternan tipos: pueden salir tres naves industriales entre seis tarjetas, aunque la mayoría busca casa. Limitar cuántas del mismo tipo salen juntas. `src/components/FeaturedProperties.jsx`
598. Entre las categorías de la portada no aparece «Rentas», que ya tiene página propia. Agregarla cuando haya alguna publicada. `src/pages/Home.jsx:28`
599. En el teléfono la portada mide unos 6,450 px, casi ocho pantallas. Mostrar menos tarjetas por sección y dejar «Ver todas».
600. Los bloques de la portada empiezan invisibles y aparecen al bajar; quien baja rápido o toma una captura ve espacios en blanco. Dejar visible el contenido y animar solo un detalle. `src/components/Reveal.jsx`
601. El saludo de temporada en inglés («Merry Christmas and a Happy New Year from ACL Propiedades») se corta en el teléfono. Usar una versión corta en inglés.
602. El teléfono y el WhatsApp de la portada son renglones de 19 a 20 px de alto, difíciles de tocar con el pulgar. Darles forma de botón de al menos 44 px.
603. El teléfono del encabezado mide 17 px de alto. Ampliar el área que responde al toque sin cambiar cómo se ve.
604. Al cambiar a inglés, la dirección de la página no cambia; si alguien la comparte, la otra persona la recibe en español. Agregar `?lang=en` a la dirección y al enlace que se comparte. `src/components/LanguageToggle.jsx:12`
605. El botón de menú del teléfono (☰) dice si está abierto, pero no qué abre, y un lector de pantalla no puede saltar al menú. Agregar `aria-controls`. `src/components/Header.jsx:274`
606. En la barra inferior del teléfono, «Contacto» usa un globo de chat, igual que la burbuja del chat automático que está encima. Cambiarlo por un teléfono o un sobre. `src/components/PublicTabBar.jsx`
607. La barra inferior del teléfono no tiene «Inicio» ni acceso al menú; en páginas largas hay que subir hasta arriba para cambiar de sección. Agregar «Menú» como cuarta opción.
608. Ninguna página pública tiene botón para volver arriba, y varias miden entre 7,000 y 10,000 px en el teléfono. Mostrarlo después de dos pantallas.
609. Fuera de la portada y de los listados no hay buscador a la mano: desde un artículo o una calculadora hay que ir a «Propiedades» y empezar de nuevo. Poner una lupa en el encabezado.
610. El pie enlaza siempre «Terrenos» y «Locales comerciales» aunque no haya ninguno publicado, mientras el menú de arriba sí los esconde. Usar la misma regla en los dos. `src/components/Footer.jsx:68-69`
611. El pie no enlaza Rentas ni Testimonios. Agregarlos ayuda a la gente y a Google a encontrarlos. `src/components/Footer.jsx:66-79`
612. El pie muestra dirección y teléfono pero no el horario de atención, que solo está en Contacto y Nosotros. Agregarlo en un renglón.
613. En el teléfono el pie mide unos 1,750 px, dos pantallas completas en cada página. Agrupar los enlaces en secciones que se abran al tocarlas.
614. Los enlaces del pie miden 17 px de alto y están pegados entre sí; en el teléfono es fácil tocar el equivocado. Darles más alto y separación.
615. Los 14 enlaces del pie van en una sola lista sin orden aparente (buscar, herramientas, empresa). Separarlos en tres grupos con título.
616. En la página «no encontrada» (404), el campo de búsqueda tiene el borde y la letra del navegador, distintos al resto del sitio. Aplicarle el estilo de los demás campos. `src/pages/NotFound.jsx:42`
617. En la 404 hay dos botones principales juntos («Buscar» e «Ir al inicio») y ninguno destaca. Dejar uno principal y otro secundario. `src/pages/NotFound.jsx:43-45`
618. La 404 baja el catálogo completo para sugerir tres propiedades. Pedir solo tres. `src/pages/NotFound.jsx:22`
619. La 404 sugiere las tres primeras del catálogo aunque sean naves. Sugerir según la dirección que se buscó o mezclar tipos.
620. La 404 no queda registrada en ningún lado, así que nadie sabe qué enlaces rotos se están usando. Contar las direcciones más pedidas y mostrarlas en «Errores del sitio».

## Listados, filtros y mapa (621–664)

621. ⚠️ Una alerta creada desde la página de una ciudad o colonia (`/propiedades/zona/…`) se guarda sin la zona: a esa persona le llegarían avisos de cualquier propiedad de cualquier lugar. Guardar la ciudad o colonia de la página. `src/pages/Properties.jsx` (`alertCriteria`)
622. ⚠️ Una alerta con la zona escrita a mano («Torreón», «senderos») nunca se dispara, porque compara el nombre completo y exacto, mientras el listado busca por parte del nombre (comprobado). Usar la misma regla en los dos lados. `src/lib/alertMatch.js`, `supabase/functions/alertas-propiedades/index.ts`
623. Al crear una alerta se descartan sin avisar el texto buscado, el área del mapa, «en privada», «bajó de precio», tipo de crédito y los filtros de renta (mascotas, amueblado, depósito). Guardarlos, o decir cuáles no se toman en cuenta. `src/lib/alertMatch.js:18`
624. Si falla la carga de los tipos de propiedad, el listado dice que no hay propiedades en vez de mostrar el error con «Reintentar». `src/pages/Properties.jsx`
625. En las páginas de colonia el filtro «Zona» muestra su etiqueta pero no cambia los resultados. Ocultarlo ahí o hacer que lleve a la página de la zona elegida.
626. Si falla la lista de zonas por un corte de internet, la página de una colonia muestra «no encontrada» y además le dice a Google que no la indexe. Mostrar un error con «Reintentar».
627. Las páginas de colonia se quedan en blanco mientras cargan los nombres de las zonas. Mostrar la misma silueta que usan los demás listados.
628. La página de una ciudad baja todo el catálogo y lo filtra en el teléfono. Filtrar por ciudad en la base para que cargue igual de rápido cuando haya cientos de propiedades. `src/pages/Properties.jsx` (`needsFullSet`)
629. Buscar una zona sin acento («Torreon», «Gomez Palacio») en el filtro de zona no encuentra nada, aunque el buscador de texto sí lo entiende. Ignorar acentos también ahí. `src/lib/backend/supabase/properties.js:42-45`
630. Si el precio mínimo queda más alto que el máximo, el listado muestra cero resultados sin explicar por qué. Acomodarlos solos, como ya hace el buscador de la portada, o avisar. Lo mismo con los metros.
631. El aviso «N nuevas desde tu última visita» solo cuenta las 24 de la página visible y usa la misma memoria para todos los listados: ver terrenos borra la cuenta de casas. Contar el total y llevar la cuenta por sección.
632. La fecha de «última visita» solo se guarda al cambiar de página dentro del sitio; si se cierra la pestaña no se guarda y las mismas propiedades vuelven a salir como nuevas.
633. Cuando solo hay texto escrito o un área del mapa elegida, «Limpiar» sale apagado y no deja quitarlos. Contarlos como filtros activos.
634. Las páginas de resultados se cambian con botones, no con enlaces: Google no llega a la página 2 y no se puede abrir en otra pestaña. Usar enlaces con `?pagina=2`.
635. La paginación solo tiene «Anterior» y «Siguiente»; para llegar a la página 6 hay que pasar por todas. Agregar los números de página. `src/pages/Properties.jsx:747`
636. En Terrenos y Locales comerciales no se puede filtrar por «bajó de precio» ni por tipo de crédito, porque esos dos filtros se esconden junto con los de casa. Mostrarlos en todas las secciones.
637. Los locales comerciales tampoco permiten filtrar por estacionamientos, un dato clave para un negocio.
638. Los rangos rápidos de precio son los mismos para casas, terrenos y naves («Hasta $1M»…). Definir rangos por tipo: una nave de $10 millones cae siempre en el último.
639. Los campos «Precio mínimo» y «Precio máximo» se salen del recuadro de filtros en computadora. Ajustarlos al ancho de los demás.
640. `/propiedades` se llama «Propiedades disponibles» pero no incluye las naves y no lo dice. Agregar una línea con el enlace: «¿Buscas nave industrial? Hay 3 en Naves».
641. Con cero resultados siguen visibles el orden, «Mapa» y «Dividida», que no sirven de nada. Ocultarlos y dejar solo las sugerencias.
642. El ejemplo del buscador («alberca, Senderos…») es igual en naves, terrenos y locales. Poner ejemplos propios: «andenes, 2,000 m², parque industrial».
643. No se puede guardar una búsqueda para volver a ella sin dejar datos personales. Guardar en el navegador las últimas búsquedas y ofrecerlas en la portada.
644. Los listados no ofrecen ordenar por «bajó de precio» ni por «lista para entrega», dos motivos frecuentes para decidirse rápido. Agregarlos al menú de orden. `src/pages/Properties.jsx:83`
645. La tarjeta muestra la foto y el nombre del asesor, pero la ficha no lo muestra por decisión del negocio. Quitar al asesor de la tarjeta o explicar la diferencia; hoy se contradicen. `src/components/PropertyCard.jsx:114`
646. «≈ $13,300/mes» en la tarjeta no dice qué enganche ni plazo supone; la explicación solo sale al dejar quieto el ratón, algo que no existe en el teléfono. Agregar «con 20 % de enganche» o quitarlo de la tarjeta. `src/components/PropertyCard.jsx:88-93`
647. La foto de la tarjeta es un carrusel y con la rueda del ratón o «abrir en otra pestaña» no se abre la ficha. Hacer que la foto sea un enlace normal.
648. En la tarjeta del teléfono, el código se parte en dos renglones cuando el nombre de la colonia es largo. Dejarlo entero en su propio renglón.
649. Debajo del listado, el título «Torres y desarrollos» va a la izquierda y las tarjetas centradas. Alinear los dos.
650. Los pines del mapa apuntan hacia la izquierda y no hacia abajo, así que parecen marcar la casa de junto. Girarlos en sentido contrario (`rotate(-45deg)`). `src/components/PropertyMap.css:73`
651. Al abrir el mapa en pantalla completa se pierde el acercamiento: vuelve a mostrar toda la ciudad (comprobado: de nivel 14 a 13). Conservar la posición.
652. La rueda del ratón no acerca el mapa ni en pantalla completa, y no se avisa. Activarla en pantalla completa y mostrar «usa Ctrl + rueda» en la vista normal.
653. Dos propiedades del mismo edificio quedan juntas en un círculo que nunca se separa, así que no se pueden abrir desde el mapa. Al tocarlo en el máximo acercamiento, mostrar la lista. `src/components/PropertyMap.jsx`
654. Los pines no muestran el precio; hay que abrirlos uno por uno. Escribir el precio corto en el pin («2.4 M»).
655. El mapa no tiene «Mi ubicación» ni «cerca de mí», y el sitio además bloquea ese permiso del navegador (`geolocation=()` en `vercel.json`). Si se quiere ofrecer, hay que cambiar las dos cosas.
656. El mapa del listado no se puede dibujar: solo filtra por el rectángulo visible. Permitir trazar una zona con el dedo ayudaría a quien busca «de este lado del bulevar».
657. En `/rentas` sin resultados se ofrecen torres y privadas en venta justo debajo. Ofrecer solo rentas próximas o la alerta.
658. En `/rentas` vacía se repiten dos invitaciones a contactar (WhatsApp y formulario) una tras otra. Dejar una.
659. La casilla «Aceptan mascotas» queda pegada al campo «Depósito máximo» y el plazo mínimo muestra solo una raya («—»). Separarlas y escribir «Cualquier plazo».
660. En los filtros, la opción neutral es una raya («—»), que no dice nada. Escribir «Todos», «Cualquiera» o «Sin límite» según el campo.
661. En la página de una ciudad, el «precio típico» mezcla naves de $9.8 millones con departamentos y da una cifra que no representa a nadie. Calcularlo por tipo.
662. La página de una colonia solo enlaza a su ciudad. Cuando tiene una o dos casas, agregar «También en…» con las colonias vecinas y cuántas propiedades hay en cada una. `src/pages/ZoneLanding.jsx`
663. Los listados de naves, terrenos, locales y rentas piden los desarrollos y el catálogo de amenidades aunque no los muestran. Pedirlos solo donde se usan. `src/pages/Properties.jsx`
664. La vista «Dividida» no resalta en el mapa la tarjeta sobre la que está el ratón. Marcar el pin correspondiente para ubicar cada casa sin abrirla.

## Ficha de una propiedad y agendar visita (665–695)

665. ⚠️ Los formularios para pedir o reservar una visita no muestran el aviso de privacidad, aunque piden nombre, correo y teléfono; los demás formularios del sitio sí lo muestran. Agregar la misma línea con el enlace. `src/components/ScheduleVisitCard.jsx`, `src/components/VisitBooking.jsx`
666. ⚠️ El teléfono de la solicitud de visita solo se revisa para que no esté vacío: «123» se acepta y nadie puede llamar. Pedir 10 dígitos, como en los demás formularios. `src/components/ScheduleVisitCard.jsx:62`
667. Al pedir una visita hay que escribir correo y teléfono a la fuerza. Hacer opcional el correo cuando la persona deja su WhatsApp, y mandar la confirmación por ahí.
668. Después de pedir una visita hay que esperar 60 segundos para pedir otra, aunque sea de otra casa. Contar el tiempo por propiedad.
669. Las horas de la solicitud de visita salen como «16:00» y las de la reserva con otro formato. Usar siempre «4:00 p. m.».
670. Al enviar la solicitud de visita, el mensaje de «listo» aparece en otro punto y el foco del teclado se queda en el botón que ya no está. Mover el foco al mensaje.
671. Cuando la visita se manda por el camino de respaldo (sin horarios en línea), la conversión no se cuenta y el embudo se queda corto. Registrar `visit_requested` en los dos caminos.
672. En la primera pantalla del teléfono, la barra fija de abajo tapa el precio, que es lo primero que se busca. Mostrarla solo después de pasar el precio. `src/components/MobileContactBar.jsx`
673. En la barra fija del teléfono el texto de «WhatsApp» toca los bordes del botón a 390 px. Dejar solo el icono o repartir mejor el ancho.
674. Con el visor de fotos abierto, el botón «Atrás» del celular saca de la ficha y regresa al listado (comprobado). Debe cerrar solo el visor. `src/components/Gallery.jsx`
675. El visor de fotos descarga el archivo original de cada foto y adelanta las dos siguientes, también con datos móviles. Usar tamaños según la pantalla, como en el resto del sitio.
676. El visor no enseña de qué espacio es cada foto (cocina, recámara principal), aunque el panel ya guarda esa descripción. Mostrarla debajo de la foto.
677. En el visor no hay botón de WhatsApp ni de agendar, justo cuando la persona está más interesada. Agregar uno discreto junto a «cerrar».
678. Al tocar «Ver recorrido 360°» no pasa nada a la vista mientras baja el visor. Mostrar «Cargando recorrido…». `src/pages/PropertyDetail.jsx`
679. «Volver» lleva siempre a `/propiedades` cuando se llega por un enlace directo, aunque la propiedad sea nave, terreno o local y ahí no aparezca. Llevar a la sección correcta. `src/pages/PropertyDetail.jsx`
680. En un local comercial, la ruta de arriba dice «Propiedades» pero lleva a «Locales comerciales», y Google recibe el mismo nombre equivocado. Agregar ese caso. `src/pages/PropertyDetail.jsx:321`
681. «ⓘ¿Cómo se calcula?» sale pegado, sin espacio entre el icono y el texto. Separarlos.
682. Arriba dice «Desde ≈ $21,000 al mes» y más abajo la calculadora dice «$20,902». Redondear igual en los dos lugares para que no parezcan cuentas distintas.
683. En el teléfono, el cuarto dato (estacionamientos) queda solo en un segundo renglón. Acomodar los cuatro en dos por dos.
684. En el teléfono el mapa de la ficha mide 360 px de alto y, al pasar el dedo para bajar, se mueve el mapa y no la página. Pedir dos dedos para moverlo, o mostrar una imagen que se active al tocarla. `src/components/PropertyMap.jsx:287`
685. La ficha no dice cuánto se necesita para apartar ni cuánto dinero hay que tener en la mano (enganche más gastos). Agregar una línea «Para comprar esta casa necesitas aproximadamente…» debajo de la mensualidad.
686. Los videos no dicen cuánto duran ni cuánto pesan antes de reproducirlos. Mostrar duración y usar una portada tomada del video.
687. Las fechas de «casa abierta» salen a media página, después de los datos. Si es esta semana, mostrarla junto al precio: «Casa abierta: sábado 10:00». `src/pages/PropertyDetail.jsx:543`
688. «Reportar un error» mide 16 px de alto y está pegado al código. Separarlo y ampliar el área que responde al toque.
689. «Reportar un error» manda a Contacto con el mensaje escrito y la persona sale de la ficha. Resolverlo en una ventana pequeña con opciones: precio, fotos, ya se vendió, otro.
690. El texto que se comparte por WhatsApp desde la ficha incluye toda la lista de amenidades con emojis y queda muy largo. Dejar los cinco datos clave y el enlace. `src/pages/PropertyDetail.jsx` (`shareText`)
691. El WhatsApp de la tarjeta «¿Te interesa esta propiedad?» manda el mensaje en español aunque la página esté en inglés. Usar el texto traducido. `src/components/ContactRequestCard.jsx`
692. En inglés, el título y la descripción de la propiedad salen en español sin avisar. Mientras no se traduzcan (517), poner una línea que lo diga, como ya se hace en el blog.
693. La ficha no ofrece «Tengo una propiedad para vender primero», aunque muchos compradores dependen de esa venta. Agregar un enlace corto a «Vende tu casa».
694. «¿A cuánto queda de tu trabajo o escuela?» no guarda la dirección para usarla en la siguiente ficha. Recordarla en el navegador. `src/components/TravelTime.jsx`
695. Al abrir la ficha desde el mapa y regresar, el mapa vuelve a su posición inicial. Conservar el punto y el acercamiento donde se quedó.

## Torres y desarrollos (privadas) (696–725)

696. Al abrir la ficha de un lote o departamento y tocar «Atrás» en el celular, se sale de la página completa en vez de cerrar solo la ficha (comprobado). Guardar la apertura en el historial. `src/pages/Development.jsx`
697. Al abrir o cerrar la ficha de una unidad se borra de la dirección el idioma (`lang=en`) y el origen de la campaña (`utm_source`), y se pierde de dónde llegó la persona (comprobado). Cambiar solo el dato de la unidad.
698. Si falla el internet, la página de un desarrollo dice «no encontramos este desarrollo», como si ya no existiera. Mostrar el error con «Reintentar», igual que en la ficha de una casa.
699. El listado `/desarrollos` también confunde un fallo de red con «no hay desarrollos». Mostrar el error y el botón para reintentar. `src/pages/Developments.jsx`
700. ⚠️ La sección «Ubicación» y el botón del mapa están dentro del bloque de amenidades: si no se capturan amenidades, no salen aunque haya coordenadas. Sacarla a su propia sección. `src/pages/Development.jsx:641-662`
701. La ubicación de un desarrollo es solo un botón a Google Maps. Mostrar el mismo mapa de la ficha, con distancia al trabajo y servicios cercanos.
702. La barra de secciones del desarrollo no tiene «Ubicación», una de las primeras preguntas de quien compra. Agregarla. `src/pages/Development.jsx` (`navSections`)
703. Los filtros de lotes y departamentos no quedan en la dirección: no se puede mandar «lotes de más de 200 m² disponibles» a un cliente. Guardarlos como en el listado.
704. Los campos «precio máximo» y «terreno mínimo» de los filtros se escriben sin comas y no dicen el rango posible. Mostrar el mínimo y máximo del desarrollo.
705. La foto de portada del desarrollo es un fondo de pantalla: no tiene descripción para lectores de pantalla y baja siempre en tamaño completo. Convertirla en imagen con varios tamaños, como se hizo en la portada del sitio. `src/pages/Development.jsx:306`
706. La tarjeta de un desarrollo no dice cuándo se entrega; hay que entrar a buscarlo. Agregar «Entrega: diciembre de 2027» junto a la etapa. `src/components/DevelopmentCard.jsx`
707. El listado de desarrollos no se puede filtrar por ciudad, precio ni entrega, ni ordenar. Agregarlo cuando haya más de seis.
708. En el teléfono la página de una torre mide unos 9,300 px y la de una privada 9,900. Mostrar primero modelos y disponibilidad, y dejar lo demás en secciones que se abren.
709. En el teléfono la página de un desarrollo no tiene la barra fija de WhatsApp y «Agendar visita» que sí tiene la ficha de una casa. Usar la misma.
710. En el teléfono la burbuja del chat tapa el dato «Disponibles» en la primera pantalla. Moverla o esconderla hasta que se baje.
711. Al volver al inicio de la página, la barra de secciones se queda corrida hacia el final y no se ve la sección activa. Regresarla junto con la página. `src/components/development/DevelopmentSectionNav.jsx`
712. En la torre, el orden «Piso: de arriba hacia abajo» se corta en el teléfono. Usar «Piso: mayor a menor».
713. La descripción del desarrollo tiene otro margen que el resto de la página y se ve desalineada en computadora.
714. No se pueden comparar dos modelos lado a lado (metros, recámaras, precio desde). Agregar una tabla corta «Compara los modelos».
715. Las amenidades del desarrollo salen como texto sin icono y en español también en la versión en inglés («Alberca en azotea»). Usar el catálogo de amenidades, que ya tiene traducción.
716. Los nombres de las formas de pago («Contado», «Crédito bancario») se quedan en español en la página en inglés. Permitir capturarlos en los dos idiomas.
717. La ficha de un lote no dice cuánto mide de frente y fondo dibujado, solo en texto. Un croquis sencillo con las medidas ayuda a imaginarlo.
718. No se puede guardar un lote o departamento como favorito ni compararlo; solo se comparten por enlace. Permitirlo igual que con las casas.
719. No hay alerta de precio ni de disponibilidad para un desarrollo: quien ve «2 disponibles» no puede pedir que le avisen. Agregarla.
720. Las promociones del desarrollo (descuento, meses sin intereses, regalo) no tienen dónde mostrarse. Agregar un aviso con fecha de vencimiento.
721. El avance de obra de una torre o privada en construcción no se publica. Agregar fotos con fecha y porcentaje; da confianza a quien compra en preventa.
722. No se puede descargar un folleto o la lista de precios del desarrollo en PDF, y es lo primero que pide un cliente por WhatsApp. Generarlo con los datos ya capturados.
723. Los planos de los departamentos se ven como imagen pequeña dentro de la ficha. Permitir acercarlos con el visor de fotos.
724. Una unidad apartada no invita a dejar los datos por si se libera. Agregar «Avísame si se desocupa», que ya existe para las casas.
725. Unos formularios marcan con asterisco los datos obligatorios (Contacto, «Vende tu casa», asesor, desarrollos) y otros no (simulador, comparador, guía, alertas, visitas). Usar una sola forma en todos.

## Calculadoras, créditos, «Vende tu casa» y guía del comprador (726–756)

726. La calculadora de valor ya enseña una cifra al entrar, con la primera zona de la lista y medidas inventadas (200 y 120 m²); parece el valor de la casa de quien la abre. Dejar los campos vacíos hasta que la persona los llene. `src/pages/Calculator.jsx:19-21`
727. La calculadora de valor no pregunta antigüedad ni estado de la casa, y dos casas muy distintas dan el mismo precio. Agregar «nueva / buena / para remodelar» con un ajuste por porcentaje.
728. «Vende tu casa» pide la zona con dos controles, uno encima del otro (buscador y lista). Dejar solo el buscador.
729. «Vende tu casa» exige la dirección completa desde el primer contacto, lo que detiene a quien apenas pregunta. Pedir solo la colonia y dejar la calle como opcional. `src/pages/SellYourHome.jsx:168`
730. «Vende tu casa», el simulador, el comparador, la guía y la página del asesor no recuerdan el nombre y el teléfono ya escritos; Contacto, visitas y alertas sí. Usar la misma memoria en todos. `src/lib/rememberedContact.js`
731. Si todavía falta un dato en «Vende tu casa» o en los formularios de crédito, el error se marca pero la pantalla no baja hasta él. Llevar el foco al primer campo con error, como en el formulario de visita.
732. El mensaje que le llega al asesor desde «Vende tu casa» dice «Terreno: 0 m²» cuando ese dato se dejó vacío. No escribir los datos vacíos.
733. Cuando alguien envía muchos formularios seguidos, el servidor lo rechaza por límite pero la página muestra un error general. Decir «Espera un minuto y vuelve a intentar» o dar el WhatsApp.
734. El menú dice «Vende tu casa» y la página se titula «¿Cuánto vale tu casa?». Unir los dos mensajes para que se note que es el lugar correcto: «Vende tu casa: te decimos cuánto vale».
735. Al terminar «Vende tu casa» solo sale un agradecimiento. Ofrecer elegir día y hora para la visita de valuación, como ya se puede con una propiedad.
736. El simulador de crédito abre con datos de ejemplo ya escritos (30 años, hombre, $12,000) y muchos creerán que son suyos. Mostrar el ejemplo en gris y calcular cuando se llenen. `src/pages/CreditSimulator.jsx:10`
737. En el simulador, el resultado queda hasta abajo, después de la calculadora de la subcuenta. Ponerlo junto a los datos y dejar la subcuenta plegada.
738. El botón «Comparar opciones» del simulador no pasa edad, salario ni ahorro, y hay que escribir todo otra vez. Llevarlos en el enlace. `src/pages/CreditSimulator.jsx:186`
739. «Ver propiedades» del simulador no filtra por venta, así que también salen rentas baratas. Agregar `operacion=venta`. `src/pages/CreditSimulator.jsx:182`
740. Si no se elige sexo, el comparador calcula como hombre sin avisar, y para una mujer el plazo cambia. Pedirlo o mostrar las dos opciones. `src/lib/infonavitSimulator.js`
741. El simulador no explica que la tasa es aproximada: se calcula entre los puntos de una tabla, no con la tabla oficial. Decirlo junto al resultado.
742. ⚠️ El valor de la UMA de 2026 está escrito en el código y cambia el 1 de febrero de 2027; desde ese día las cuentas del crédito quedarán mal. Pasarlo a Ajustes del sitio con su fecha, y avisar en el panel cuando venza. `src/lib/infonavitSimulator.js:19`
743. El simulador no toma en cuenta un segundo crédito (esposos, familiares o corresidentes), que es como muchas familias alcanzan la casa. Agregar «sumar otra persona».
744. El comparador marca Infonavit como «menor pago mensual» aunque falten $992,645 de enganche. No premiar una opción que no alcanza, o mostrarla como «no te alcanza sola». `src/pages/CreditCompare.jsx`
745. Los precios, sueldos y ahorros de «Vende tu casa» y de las tres calculadoras se escriben sin comas. Usar un solo campo de dinero en todo el sitio.
746. El comparador no se puede mandar por WhatsApp ni guardar en PDF, y casi siempre la decisión se toma en pareja. Agregar «Enviar mi comparación».
747. Los resultados de las calculadoras no quedan en la dirección: al recargar se pierden. Guardarlos en el enlace.
748. En el teléfono, los títulos de la tabla de empleos («Salario diario», «Años») no caen sobre sus columnas. Alinearlos o repetir la etiqueta en cada renglón.
749. Los renglones de empleos usan la misma etiqueta para lectores de pantalla: no se sabe si es el empleo 1 o el 2. Numerarla.
750. En el teléfono, la separación entre campos alterna entre 22 y 45 px en «Vende tu casa», simulador, comparador y contacto. Usar un solo espacio.
751. La burbuja del chat tapa la flecha de las listas en los formularios del teléfono. Esconderla mientras se escribe en un formulario.
752. La guía del comprador no se entrega si falla el guardado de los datos: la persona dio su teléfono y se queda sin nada. Dar siempre el PDF y reintentar el registro aparte. `src/pages/BuyerGuide.jsx`
753. La guía solo existe en español, aunque la página está en inglés. Avisarlo antes de pedir los datos, o traducirla.
754. En la guía, la lista «Qué incluye» sale sin viñetas y pegada a la nota de abajo. Darle formato de lista.
755. La página de la guía no muestra ni una hoja del contenido. Poner la portada y dos páginas de muestra para que valga la pena dejar el teléfono.
756. Las herramientas no llevan de una a otra en orden (cuánto me prestan, cuánto pago, qué casa me alcanza, guía). Agregar «Siguiente paso» al final de cada una.

## Contacto, Nosotros, blog, favoritos y páginas legales (757–792)

757. El mapa de Contacto busca un texto fijo en el código («ACL Propiedades, Torreón»); si la oficina se muda y se cambia en Ajustes del sitio, el mapa sigue en el lugar viejo. Usar la dirección guardada. `src/pages/Contact.jsx`
758. El enlace de Nosotros a Google Maps también está fijo en el código. Tomarlo de Ajustes del sitio. `src/pages/About.jsx`
759. En Contacto el botón de WhatsApp aparece dos veces en el mismo cuadro. Dejar uno.
760. La dirección de Contacto abre Google Maps, pero mide 16 px de alto y no parece botón. Convertirla en «Cómo llegar» y agregar Waze. `src/pages/Contact.jsx:92`
761. En Nosotros solo salen los asesores que tienen foto; quien no la ha subido no existe para el cliente. Mostrarlos con sus iniciales. `src/pages/About.jsx`
762. El orden del equipo es alfabético y no se puede elegir, así que dirección puede quedar al final. Agregar un número de orden en el panel. `src/lib/backend/supabase/catalog.js:22`
763. «Ver perfil», en las tarjetas del equipo, mide 16 px de alto. Hacer que toda la tarjeta abra el perfil.
764. La página de un asesor que no existe no le dice a Google que la ignore y usa una descripción general. Tratarla como página no encontrada. `src/pages/AdvisorPage.jsx`
765. La página de un asesor baja el catálogo completo para mostrar sus propiedades. Pedir solo las suyas. `src/pages/AdvisorPage.jsx:29`
766. El formulario de la página del asesor no muestra el aviso de privacidad y obliga a escribir un mensaje. Agregar el aviso y dejar el mensaje opcional, como en Contacto.
767. La página del asesor no enseña sus ventas, zonas ni opiniones de clientes, que es lo que da confianza. Agregarlas con datos que ya existen en el panel.
768. Si falla el internet, el blog dice «no hay artículos» en vez de mostrar el error. Agregar el aviso con «Reintentar». `src/pages/Blog.jsx`
769. Las categorías y las páginas del blog son botones, no enlaces: Google no llega a los artículos de la página 2. Convertirlas en enlaces. `src/pages/Blog.jsx:74-124`
770. Las etiquetas de un artículo (#crédito, #torreón) no se pueden tocar. Llevar a la lista de artículos con esa etiqueta. `src/pages/BlogPost.jsx:95`
771. Los artículos relacionados son solo títulos, sin foto ni resumen. Usar la misma tarjeta del blog.
772. Los artículos largos no tienen índice. Armarlo solo con los subtítulos cuando haya más de tres.
773. Un artículo corregido sigue mostrando solo la fecha original. Agregar «Actualizado el…», sobre todo en temas de créditos y tasas.
774. La foto de portada de un artículo no tiene descripción ni pie. Pedirla en el panel y mostrarla. `src/pages/BlogPost.jsx`
775. El artículo no presenta a quien lo escribe más allá del nombre. Agregar una línea con su foto y experiencia, y enlace a su página.
776. El blog no tiene buscador. Agregar un campo de búsqueda cuando pase de diez artículos, y un canal RSS para quien lo sigue desde un lector.
777. Si falla el internet, Testimonios dice que todavía no hay ninguno. Mostrar el error. `src/pages/Testimonials.jsx`
778. Testimonios no tiene forma de dejar una opinión. Agregar un botón que mande a la encuesta o a Google, y que llegue al panel para revisarla.
779. Una propiedad guardada que ya se borró desaparece de Favoritos sin explicación. Dejar una línea: «Una de tus propiedades ya no está publicada».
780. Favoritos no se puede ordenar por precio ni separar disponibles de vendidas. Agregar el orden y mover abajo las que ya no están. `src/pages/Favorites.jsx`
781. Favoritos no tiene «Quitar todas» ni permite deshacer cuando se quita una por error. Agregar las dos cosas.
782. Si falla el internet, Favoritos y Comparar salen vacíos como si no hubiera nada guardado. Mostrar el error.
783. Los favoritos viven en un solo navegador: quien los guarda en el teléfono no los ve en la computadora. Ofrecer «Llévatelos a otro aparato» con un código o enlace.
784. Comparar no incluye mantenimiento, amenidades, privada, antigüedad ni créditos aceptados, que son lo que decide entre dos casas parecidas. Agregar esas filas. `src/pages/Compare.jsx`
785. En Comparar, «Limpiar» borra todo sin preguntar ni permitir deshacer. Agregar «Deshacer».
786. Comparar no resalta las diferencias: hay que leer fila por fila. Agregar «Mostrar solo lo que cambia».
787. «Mi espacio» dice «Tienes 0 propiedades guardadas» con su botón y enseguida repite otro cuadro vacío. Dejar un solo mensaje cuando no hay nada.
788. El número de favoritos de «Mi espacio» cuenta también las que ya se borraron, y no coincide con la lista. Contar solo las que existen.
789. El aviso de privacidad ofrece responder las solicitudes de datos en un «plazo razonable»; la ley fija 20 días hábiles. Escribir el plazo exacto. `src/pages/Privacy.jsx`
790. El aviso de privacidad nombra como responsable a la marca, no a la persona o razón social, y no menciona ante qué autoridad quejarse. Que lo revise un abogado y completar esos datos.
791. El aviso de privacidad y los términos son largos y no tienen índice. Agregar uno al inicio para llegar directo a «derechos ARCO» o «chat». `src/pages/Privacy.jsx`, `src/pages/Terms.jsx`
792. Las tarjetas de las páginas legales tienen más espacio abajo que arriba. Emparejarlo.

## Chat, alertas y aplicación instalada (793–822)

793. ⚠️ El botón «Dictar» no puede usar el micrófono en el sitio publicado: el propio sitio lo bloquea con `Permissions-Policy: microphone=()` (comprobado con ese encabezado). Cambiarlo a `microphone=(self)`. `vercel.json`
794. ⚠️ Después de 40 mensajes o de una plática larga, el chat contesta «Algo salió mal» a todo hasta que se toca «Nueva conversación», que borra lo platicado. Pasa porque manda la conversación completa cada vez; mandar solo los últimos mensajes. `src/components/ChatWidget.jsx:134`, `src/lib/chatbot.js:32`
795. Si alguien pega un texto de más de 2,000 letras en el chat, falla sin decir por qué. Poner un tope en el campo y avisar cuántas letras faltan.
796. Cuando el chat falla, su mensaje de error se manda en el siguiente turno como si lo hubiera dicho el asistente, y lo confunde. Excluir los errores de la conversación.
797. El chat no se cierra con la tecla Escape y al abrirlo el cursor no entra al campo de texto (comprobado). Corregir las dos cosas. `src/components/ChatWidget.jsx`
798. Mientras el chat contesta, el campo se apaga y pierde el cursor: en cada mensaje hay que volver a tocarlo. Dejarlo activo y solo apagar «Enviar». `src/components/ChatWidget.jsx:238`
799. El chat no puede buscar locales comerciales, porque ese tipo falta en su lista. Agregar `local_comercial`. `src/lib/chatbot.js:22`
800. El chat no conoce las torres ni las privadas: si preguntan por un desarrollo, contesta como si no existiera. Darle acceso a los desarrollos publicados.
801. El chat busca hasta ocho propiedades, sin orden, y no sabe filtrar por baños, estacionamientos ni amenidades. Agregar esos filtros y ordenar por precio. `api/chat.js:19`
802. En las respuestas del chat solo los códigos «ACL-…» son enlaces; los teléfonos, correos y direcciones del sitio salen como texto. Volverlos tocables.
803. El chat se ofrece aunque no esté configurado en el servidor; la persona escribe y hasta entonces se entera. Revisarlo al abrir y mostrar WhatsApp en su lugar.
804. «Nueva conversación» borra la conversación sin preguntar. Pedir confirmación o permitir deshacer.
805. No se guarda ninguna conversación, así que nadie en la oficina sabe qué pregunta la gente ni si el chat contesta bien. Guardarlas sin datos personales, con aviso, y revisar las que no se resolvieron.
806. Cada vez que alguien deja sus datos en el chat se crea un prospecto nuevo, aunque ese teléfono ya exista. Buscar primero y agregar la nota al que ya está. `api/chat.js:131`
807. Los prospectos del chat llegan sin la conversación: el asesor solo ve «interés». Adjuntar un resumen de lo que buscaba. `api/chat.js:131`
808. No se mide cuántas personas abren el chat, preguntan o dejan sus datos. Agregar esos tres conteos al embudo.
809. El chat busca zonas distinguiendo acentos: «Gomez Palacio» puede no encontrar nada. Usar la misma búsqueda del sitio. `api/chat.js:123`
810. Al tocar un aviso del teléfono, si el sitio ya está abierto en otra pestaña, esa pestaña cambia de página aunque tenga un formulario a medias. Abrir una nueva cuando no sea la misma página. `public/sw.js:181`
811. Los avisos del teléfono no traen botones. Agregar «Llamar» y «Ver prospecto» para resolver sin abrir el panel. `public/sw.js:150`
812. Si falta un archivo del sitio después de una actualización, el servidor contesta con la página de inicio y la aplicación lo guarda como si fuera el código correcto. Guardar solo respuestas del tipo esperado. `public/sw.js:73`, `vercel.json`
813. Sin internet solo se ve «Sin conexión»; los favoritos y las últimas fichas vistas podrían abrirse, porque ya se descargaron. Guardarlos para verlos en la calle.
814. La página «Sin conexión» no se actualiza sola cuando vuelve la señal; hay que tocar «Reintentar». Recargar en cuanto haya internet. `public/offline.html`
815. Los avisos de alertas solo salen por WhatsApp o correo. Quien instaló la aplicación podría recibirlos ahí, sin costo por mensaje.
816. El mensaje de alerta por WhatsApp enlaza a todo el catálogo cuando hay varias propiedades nuevas. Enlazar a los resultados de esa búsqueda, con sus filtros. `supabase/functions/alertas-propiedades/index.ts`
817. En la alerta, quien se suscribe no puede elegir cada cuánto recibir avisos. Ofrecer «al momento», «resumen diario» o «semanal».
818. Al crear una alerta solo sale un texto en la pantalla; no llega ningún mensaje hasta que aparece una casa, y la persona no sabe si escribió bien su número. Mandar uno de bienvenida que repita lo que pidió.
819. Una persona con varias alertas no puede verlas juntas ni cambiarlas; solo darse de baja de una en una. Agregar «Mis alertas» en Mi espacio.
820. Una alerta de búsqueda solo avisa de propiedades dadas de alta después de suscribirse: si una casa que ya estaba baja de precio y entra en el presupuesto, no se avisa. Incluir esos casos. `supabase/functions/alertas-propiedades/index.ts:180`
821. El aviso de una propiedad en renta dice «$12,000» sin «al mes», y parece precio de venta. Agregarlo en los tres tipos de aviso. `supabase/functions/alertas-propiedades/index.ts:187`
822. Las alertas llegan siempre en español, aunque la persona se haya suscrito en la versión en inglés. Guardar el idioma y tener la plantilla en los dos.

## Enlaces privados que recibe el cliente (visita, firma, documentos, encuesta…) (823–858)

823. Los siete tipos de enlace muestran una pantalla distinta de «enlace no válido»: cambia el encabezado, el ancho, el texto y el pie. Usar una sola, con el mismo mensaje claro.
824. Si un enlace ya no sirve, solo la visita y la selección vencida ofrecen WhatsApp; en firma, registro, encuesta, avance, informe y documentos no hay a quién acudir. Agregar «Escríbenos y te mandamos uno nuevo».
825. En `/visita`, cuando la cita está confirmada no hay teléfono ni WhatsApp de la oficina; solo aparece cuando ya no se puede cambiar. Mostrarlo siempre. `src/pages/PublicVisit.jsx`
826. Quien pidió una visita y aún no tiene respuesta solo puede cancelarla. Permitir proponer otra hora.
827. La página de la visita da lugar, hora y asesor, pero no qué llevar ni en qué punto verse. Agregar una nota que el asesor escriba al agendar («en la caseta, con INE»).
828. ⚠️ Al abrir un documento para firmar sin buena señal, la página dice que el enlace no existe; el cliente cree que se lo mandaron mal. Separar «no hay conexión» de «no existe». `src/pages/PublicSign.jsx`
829. Quien ya firmó no puede volver a bajar su copia con el mismo enlace. Dejarla disponible unos días.
830. En la firma, el botón «Firmar» sale apagado sin decir qué falta (leer, aceptar, nombre o trazo). Mostrar la lista de lo pendiente.
831. En la firma no hay a quién preguntar ni opción de «No estoy de acuerdo». Agregar WhatsApp del asesor y un botón para pedir cambios.
832. Si la clave de la firma está mal, el error se ve pero no se anuncia a lectores de pantalla. Marcarlo como alerta.
833. Las páginas de firma tienen el encabezado siempre oscuro y no traen el botón de tema claro. Usar el mismo encabezado del sitio.
834. El registro del cliente es largo y no guarda borrador: si entra una llamada o se recarga la página, se pierde todo. Guardarlo en ese teléfono hasta que se envíe. `src/pages/PublicClientIntake.jsx`
835. El registro del cliente enseña un solo error a la vez; se corrige uno y sale otro. Marcar todos los campos que faltan.
836. El registro no dice cuántos pasos son ni cuánto falta. Dividirlo en tres pasos con avance.
837. El registro se puede enviar una sola vez y no se puede corregir después. Permitir editarlo mientras el asesor no lo haya revisado.
838. En inglés, el registro del cliente sale mitad en inglés y mitad en español (los títulos de los grupos y las etiquetas). Traducirlo completo.
839. En `/registro` no hay pie de página ni datos de la oficina, y pide información muy personal. Mostrar quién la pide, para qué y cómo comprobarlo.
840. El portal de documentos rechaza archivos PDF de más de 3 MB; una escritura escaneada pesa más. Subir el límite o comprimirlos, y decir qué hacer mientras. `src/pages/PortalDocuments.jsx`
841. ⚠️ Si falla el internet al confirmar los datos de un documento en el portal, no sale ningún aviso y el cliente cree que quedó listo. Mostrar el error con «Reintentar». `src/components/portal/PortalDocumentCard.jsx:73`
842. El cliente no puede abrir lo que ya subió para comprobar que se ve bien. Agregar «Ver» en cada documento entregado.
843. El portal acepta un archivo por documento; una INE por los dos lados o una escritura en fotos no cabe. Permitir varias páginas y juntarlas en un PDF. `src/components/portal/PortalDocumentCard.jsx`
844. El portal vuelve a pedir el consentimiento en cada pestaña nueva, aunque ya quedó registrado. Preguntarlo una vez.
845. Cuando el cliente sube un documento, el asesor solo se entera si el cliente toca el botón de avisar por WhatsApp. Mandar el aviso solo, al asesor asignado.
846. En una selección, las propiedades que se despublicaron desaparecen sin decirlo, y el cliente cree que se equivocó. Dejar una línea por cada una. `src/pages/PublicSelection.jsx`
847. Cuando falla el internet, ninguno de estos enlaces tiene botón «Reintentar»: hay que adivinar que se recarga la página. Agregarlo en todos.
848. En la selección se marca «me gusta» en cada casa, pero no hay un paso final: «Agendar visita a las que me gustaron». Agregarlo.
849. Las estrellas de la encuesta no se pueden mover con las flechas del teclado. Usar botones de opción normales. `src/pages/PublicSurvey.jsx`
850. La encuesta no ofrece motivos de un toque (precio, tamaño, ubicación, estado), que es lo que más le sirve al dueño. Agregarlos.
851. Una calificación baja en la encuesta solo da las gracias. Ofrecer hablar con alguien y avisar al asesor ese mismo día.
852. El avance de obra no dice en qué etapa va ni qué porcentaje lleva; son solo fotos con fecha. Agregar los dos datos. `src/pages/PublicRemodelProgress.jsx`
853. En el avance de obra, cada foto se abre suelta en otra pestaña. Usar el visor de fotos del sitio, con «siguiente».
854. El informe de visitas que ve el dueño no tiene forma de responderle a su asesor. Agregar un botón de WhatsApp al final. `src/pages/PublicVisitReport.jsx`
855. La baja de una alerta no dice qué alerta es («Casa en Torreón hasta $2 millones»); quien tiene dos no sabe cuál quita. Mostrarla. `src/pages/AlertUnsubscribe.jsx`
856. La baja de una alerta enseña el botón aunque el enlace no exista, y no permite pausar ni cambiar lo que se busca. Agregar «Pausar 30 días» y «Cambiar mi búsqueda».
857. Ningún enlace privado permite reportar «esto no es para mí» cuando llega a la persona equivocada. Agregarlo en los que muestran datos personales.
858. Solo el mensaje del registro avisa cuándo vence el enlace; el de firma (7 días), el de documentos (14) y el de selección (60) no. Escribir la fecha también en esos WhatsApp.

## Google, vistas previas y redes (859–884)

859. Los datos que se le dan a Google ponen «Coahuila» como estado en todas las propiedades, también en las de Gómez Palacio y Lerdo, que son Durango. Tomar el estado de la ciudad de cada una. `src/lib/structuredData.js:89`
860. El mismo error está en los desarrollos: cualquiera fuera de Torreón sale con el estado equivocado. `src/lib/structuredData.js:160`
861. En una renta, los datos para Google dan el precio sin decir que es por mes: «$12,000» parece precio de venta. Agregar la unidad de cobro mensual. `src/lib/structuredData.js:78-83`
862. Los datos para Google de una ficha no traen recámaras, baños, metros ni fecha de publicación, que ya existen. Agregarlos ayuda a que la búsqueda entienda el anuncio. `src/lib/structuredData.js:68`
863. Los datos del negocio no llevan horario, ubicación en el mapa, logotipo ni rango de precios. Agregarlos con lo que ya está en Ajustes del sitio. `src/lib/structuredData.js:20-40`
864. Los artículos del blog dicen que el autor es la empresa, aunque tengan una persona como autora. Poner su nombre y enlazar su página. `src/lib/structuredData.js:116`
865. Los asesores no tienen datos estructurados de persona. Agregar nombre, foto, puesto y empresa en su página. `src/pages/AdvisorPage.jsx`
866. Las calculadoras no se describen como herramientas gratuitas para Google. Agregar ese dato en las tres páginas.
867. La vista previa de cada artículo se anuncia como «sitio web», no como «artículo», y no lleva fecha ni autor. Cambiar el tipo en las páginas del blog. `src/components/Seo.jsx:89`, `middleware.js:183`
868. La imagen de la vista previa no lleva texto alternativo. Agregar `og:image:alt` con el título de la propiedad. `src/components/Seo.jsx:94`
869. Si se comparte un enlace en inglés (`?lang=en`), WhatsApp muestra la vista previa en español. Leer el idioma del enlace. `middleware.js`
870. Las páginas Rentas y Naves industriales no tienen descripción propia para Google y usan su subtítulo. Escribir una para cada una, como en Terrenos y Locales. `src/App.jsx`
871. La descripción de «Vende tu casa» (106 letras), Simulador (104) y Términos (114) es corta y desaprovecha espacio. Llevarlas a unas 150 con ciudad y beneficio.
872. Los títulos «Contacto» y «Nosotros» no dicen de qué ni de dónde. Usar «Contacto: inmobiliaria en Torreón» y «Nosotros: asesores inmobiliarios en La Laguna».
873. El título del blog repite la marca: «Blog de ACL Propiedades | ACL Propiedades». Cambiarlo por «Consejos para comprar, vender y rentar en Torreón».
874. Cada categoría y cada página del blog tienen el mismo título y descripción. Agregar el nombre de la categoría y el número de página. `src/pages/Blog.jsx`
875. Al filtrar un listado, el título de la pestaña y el encabezado no cambian: «casas en renta en Lerdo» sigue diciendo «Propiedades disponibles». Armarlo con los filtros.
876. No hay páginas por tipo y ciudad («Casas en venta en Gómez Palacio»), que es como la gente busca. Crearlas cuando haya al menos tres propiedades.
877. El mapa del sitio enlista Rentas, Terrenos, Blog y Testimonios aunque estén vacíos. Ponerlos solo cuando tengan contenido, como ya se hace con Naves y Locales. `api/sitemap.js:17`
878. El mapa del sitio no declara la versión en inglés de cada página, aunque las páginas sí. Agregarla. `server/sitemapXml.js`
879. Los artículos del blog van al mapa del sitio sin su foto; las propiedades y desarrollos sí la llevan. Agregarla. `api/sitemap.js:65`
880. Las páginas de los asesores no están en el mapa del sitio. Agregar las de quienes salen en Nosotros. `api/sitemap.js`
881. El sitio solo tiene icono en formato SVG; Safari y Google piden también uno en PNG o ICO. Agregar `favicon.ico` y PNG de 48 px. `index.html:5`
882. El archivo para buscadores y el servicio de lugares cercanos llevan la dirección del sitio escrita a mano; si cambia el dominio, apuntan al viejo. Tomarla de la configuración. `public/robots.txt`, `server/nearbyPlaces.js:11`
883. Falta una página de «Preguntas frecuentes» general (gastos de escrituración, documentos, tiempos, créditos). Las respuestas ya existen repartidas en el sitio y son lo que más se busca.
884. Las páginas de colonia arman solas sus preguntas y precio, pero no aceptan un texto propio (escuelas, vialidades, cómo se vive ahí). Agregar un párrafo editable por colonia en el panel. `src/pages/ZoneLanding.jsx`

## Marco del panel (menú, búsqueda, avisos y formularios) (885–913)

885. ⚠️ Al tocar el menú, «Cancelar» o «Atrás» con un formulario a medias, todo se pierde sin preguntar; el aviso solo sale al cerrar la pestaña. Preguntar también al cambiar de pantalla. `src/lib/useUnsavedChanges.js`
886. Casi 30 formularios del panel no tienen ningún aviso de cambios sin guardar, entre ellos desarrollo, ajustes del sitio, gastos, visita y bitácora. Agregarlo en todos con la misma pieza.
887. Solo los formularios de propiedad y de cliente guardan borrador. Extenderlo a desarrollo, avalúo, crédito, cita, prospecto y artículo del blog.
888. «¿Seguro que deseas eliminar este elemento?» sale igual en más de 20 lugares, sin decir qué se borra. Poner el nombre: «¿Eliminar a María López?».
889. En al menos diez pantallas, si falla el borrado no pasa nada y no se avisa (papelera, clientes, remodelaciones, solicitudes, materiales, asesores, documentos, avances, construcción y citas). Mostrar el error.
890. La pestaña del navegador dice solo la sección: con cinco propiedades abiertas, las cinco dicen «Propiedades». Agregar el nombre del registro. `src/pages/admin/AdminLayout.jsx:169`
891. La línea «‹ Volver a Propiedades» no dice en qué registro se está. Agregar su nombre. `src/pages/admin/AdminLayout.jsx:415`
892. El logotipo del panel saca al sitio público en la misma pestaña y hace perder lo que se escribía. Llevar al inicio del panel, y dejar «Ver el sitio» aparte y en otra pestaña. `src/pages/admin/AdminLayout.jsx:316`
893. La barra de abajo del teléfono usa símbolos de texto (⌂ ◎ ▦ ☺ ☰) que cambian de forma según el aparato. Usar los mismos iconos del menú. `src/pages/admin/AdminLayout.jsx:429`
894. En el teléfono, el buscador dice «Buscar… ( / )», un atajo de teclado que ahí no existe. Quitarlo en pantallas táctiles.
895. El grupo «Recientes» aparece arriba del menú y empuja todo hacia abajo: los apartados cambian de lugar cada vez. Ponerlo al final o en el buscador. `src/pages/admin/AdminLayout.jsx:326`
896. La búsqueda general baja las tablas completas de propiedades, clientes, prospectos, mensajes, visitas y citas cada vez que se usa. Buscar en el servidor. `src/components/AdminGlobalSearch.jsx`
897. Un resultado de mensajes, estimaciones o Secretaría abre la lista completa y no ese registro. Abrirlo directo. `src/components/AdminGlobalSearch.jsx:74,87,150`
898. La búsqueda general no encuentra remodelaciones, firmas, solicitudes, contratos ni documentos. Agregarlos.
899. Unas 30 tablas del panel no tienen versión para teléfono y obligan a deslizar de lado: firmas, alertas, inspecciones, accesos, volumen vendido, secretaría. Mostrarlas como tarjetas.
900. Unos 20 campos de dinero se escriben sin comas y es fácil poner un cero de más. Usar un campo único que muestre $2,350,000 mientras se teclea.
901. Los asesores dados de baja siguen en las listas para elegir (cita, venta, comisión, roles, importar, documentos). Ocultarlos o marcarlos.
902. Los botones para ordenar columnas miden 15 px de alto. Hacer tocable todo el encabezado.
903. Cada renglón lleva un «Eliminar» rojo sólido, más llamativo que «Editar». Pasarlo al menú «Más» y dejar el rojo para la confirmación.
904. En unos formularios el orden es «Cancelar | Guardar» y en otros «Guardar | Cancelar». Elegir uno para todos.
905. Los campos para subir archivos usan el botón del navegador («Choose File»), en inglés y sin estilo. Cambiarlos por una sola pieza con arrastrar y soltar.
906. Los filtros sin elegir muestran «—» en unas pantallas y «Todos» en otras. Usar siempre «Todos los…».
907. Si no se pueden activar los avisos del teléfono, sale el mensaje técnico del navegador en inglés. Traducirlo y explicar cómo permitirlos.
908. Unos 55 archivos escriben las fechas siempre en español aunque el panel esté en inglés. Usar la función común de fechas.
909. Con el panel en inglés quedan partes en español: unas 20 etiquetas del cliente, encabezados de tablas, meses, fechas de la agenda, asesores y plantillas. Completar la traducción o quitar el inglés del panel.
910. Varias pantallas tienen dos enlaces para volver (el de arriba y otro dentro). Dejar solo el de arriba.
911. Al reportar un problema desde el panel no se puede adjuntar una foto de la pantalla, y hay que describirla. Permitirlo. `src/components/ReportProblem.jsx`
912. No hay modo compacto: en una pantalla normal caben cuatro propiedades o cinco clientes. Agregar «Vista compacta» que se recuerde por persona.
913. En más de diez formularios (dueño de la propiedad, inspección, valuación, crédito, avalúo, firmas, ventas, gastos) el cliente o la casa se eligen en listas larguísimas. Usar el campo que busca, que ya tienen citas, visitas y prospectos. `src/components/ClientCombobox.jsx`

## Panel principal, Mi día y Equipo hoy (914–933)

914. ⚠️ Si falla la carga de citas o prospectos, «Mi día» dice «Día libre: no hay citas ni contactos pendientes para hoy». Mostrar el error; un asesor puede faltar a una visita. `src/pages/admin/AdminMyDay.jsx:66`
915. «Día libre» sale aunque haya un apartado vencido, un contrato por terminar o una negociación abierta. Contarlos antes de decir que no hay nada. `src/pages/admin/AdminMyDay.jsx:477`
916. En Mi día, «Realizada» y «No asistió» se guardan al primer toque y no se pueden deshacer. Agregar «Deshacer» unos segundos.
917. Al pedir confirmación por WhatsApp desde Mi día no queda marca, y dos personas pueden escribirle al mismo cliente. Guardar «Se le escribió a las 10:20».
918. Las metas del mes quedan al final de Mi día, después de todo lo demás. Subirlas en una línea junto al saludo.
919. La tarjeta «Apartados por vencer» queda pegada a la de arriba, sin espacio. `src/pages/admin/AdminMyDay.css`
920. Mientras cargan, o si fallan, asesores, clientes, mensajes, citas y remodelaciones muestran «0» como si fuera el dato real. Poner un guion y el error. `src/pages/admin/AdminDashboard.jsx:46-50`
921. Las tarjetas por tipo («Casa», «Terreno», «Nave») abren la lista completa sin filtrar. Abrirla ya filtrada. `src/pages/admin/AdminDashboard.jsx:238`
922. «Total de propiedades» cuenta naves, vendidas y archivadas, pero abre una lista donde no salen todas. Mostrar «disponibles» y dejar el total como dato chico. `src/pages/admin/AdminDashboard.jsx:193`
923. Los renglones de «Propiedades recientes» y «Mis ventas» no se pueden tocar. Llevar a cada registro.
924. «Mis ventas» del panel principal suma el precio publicado y la pantalla «Mis ventas» el precio de cierre: dos cifras distintas para la misma persona. Usar el de cierre en las dos.
925. La gráfica de ventas parte los nombres de los meses en dos renglones («ma/r»). Usar una sola letra o girarlos.
926. Las visitas al sitio no dicen de qué periodo son ni si subieron. Agregar «últimos 30 días» y la comparación con los 30 anteriores.
927. Las tarjetas del embudo y de la fuente llevan dos títulos que dicen lo mismo («Prospectos por fuente» y «De dónde llegan los prospectos»). Dejar uno.
928. Una sola tarjeta de «Pendientes de hoy» ocupa toda la fila. Juntar los pendientes en una lista corta.
929. El panel principal es igual para todos: dirección, asesor y Secretaría ven lo mismo según permisos. Permitir elegir y ordenar las tarjetas.
930. «Pendientes de hoy» no incluye contratos por terminar, apartados por vencer ni documentos vencidos del cliente. Agregarlos con su fecha. `src/lib/usePendingToday.js`
931. Equipo hoy muestra casillas en cero por cada asesor; en el teléfono son 1,700 px de ceros. Mostrar solo lo que tiene actividad. `src/pages/admin/AdminTeamDay.jsx`
932. Equipo hoy escribe la fecha con minúscula inicial y muestra «…» mientras carga. Corregir las dos cosas. `src/pages/admin/AdminTeamDay.jsx:47,150`
933. Equipo hoy no compara con ayer ni con la semana, y no se puede imprimir ni mandar para la junta. Agregar «Copiar resumen».

## Propiedades y desarrollos en el panel (934–979)

934. ⚠️ Al prender o apagar «Activa» en la lista de propiedades se borran todos sus videos y fotos 360° (comprobado: de 2 videos y un recorrido pasó a cero). Conservar los archivos al cambiar ese dato. `src/pages/admin/AdminProperties.jsx:238`
935. La búsqueda de propiedades distingue acentos y solo mira título, código y dirección. Buscar también por colonia, asesor y dueño, sin importar acentos. `src/pages/admin/AdminProperties.jsx:196-201`
936. Los filtros y la búsqueda se pierden al entrar a una propiedad y volver. Guardarlos en la dirección, como en el sitio. `src/pages/admin/AdminProperties.jsx:113-125`
937. No se puede filtrar por tipo, asesor, activas o inactivas, ni «sin fotos». Agregar esos cuatro filtros.
938. La lista de propiedades no tiene páginas y pinta todo de una vez. Mostrar 50 por página cuando crezca el inventario.
939. El título de la propiedad en la lista no se puede tocar; hay que atinarle a «Editar». Hacerlo enlace.
940. La foto de la lista se ve aplastada, como una línea de 2 px, en Propiedades y en Asesores (comprobado). Fijar el ancho de la columna. `src/pages/admin/admin.css`
941. Cada renglón de la lista mide unos 175 px por el texto «Falta: …», y solo caben cuatro propiedades en pantalla. Dejar el porcentaje y mostrar lo que falta al tocarlo.
942. El botón «⋯ Más» abre hasta 18 acciones sin orden. Agruparlas: compartir, ventas, documentos y mantenimiento.
943. El botón azul «Enviar» sale en todas, también en una propiedad vendida. Quitarlo o cambiarlo por «Enviar parecidas» cuando ya no está disponible.
944. Los cambios en lote no muestran avance ni dicen cuáles fallaron. Mostrar «3 de 20» y una lista de las que no se pudieron.
945. Cambiar el estatus o desactivar varias propiedades a la vez no pide confirmación ni se puede deshacer. Agregar «Deshacer».
946. La lista de naves se corta a 1366 px y el botón «Más» queda fuera de la pantalla. Reducir columnas o fijar la de acciones.
947. En las naves, el aviso de lo que falta dice «recámaras, baños…» cuando en realidad falta altura, andenes u oficina. Usar los datos propios de una nave. `src/lib/propertyCompleteness.js:20`
948. Los filtros de la lista salen recortados («Todas las opera», «Todos los estatu»). Darles el ancho del texto.
949. «Columnas» es más chico que los demás botones y queda arriba de la línea, también en Clientes. Igualarlo.
950. Al quitar cualquier foto, la principal pasa a ser la primera, aunque se haya elegido otra. Conservar la elegida. `src/pages/admin/AdminPropertyForm.jsx` (`setMainIndex`)
951. Si se abre una propiedad que ya no existe, el formulario se queda en «Cargando» para siempre. Avisar y volver a la lista. Lo mismo pasa en clientes, asesores, remodelaciones, plantillas y blog.
952. Al guardar una propiedad se regresa a la lista sin decir «Guardado», y se pierde el lugar. Avisar y ofrecer «Seguir editando» o «Ver en el sitio».
953. El estatus (disponible, vendida) y la operación (venta o renta) están en el paso «Ubicación». Pasarlos a «Datos básicos». `src/pages/admin/AdminPropertyForm.jsx:532-543`
954. El borrador automático no guarda las fotos, videos ni el plano que ya se habían elegido, y no lo dice. Subirlos desde que se eligen o avisarlo junto a «Borrador guardado».
955. Las coordenadas se buscan por dirección o se escriben a mano, pero no se ve en un mapa dónde quedó el punto, y sin ellas no se guarda. Mostrar un mapa para moverlo con el dedo. `src/pages/admin/AdminPropertyForm.jsx:574`
956. Si el dueño aún no está dado de alta hay que salir del formulario de la propiedad para crearlo. Permitir agregarlo ahí mismo, con nombre y teléfono. `src/pages/admin/AdminPropertyForm.jsx:749`
957. Si dos personas editan la misma propiedad, gana la última que guarda y la otra pierde sus cambios sin saberlo. Avisar «Ana la cambió hace 5 minutos».
958. Mientras se captura el precio no se ve cuánto sale por metro ni cómo queda contra las de la colonia. Mostrarlo al lado del campo.
959. El error del precio dice «requerido» aunque se haya escrito cero o un número negativo. Decir «Escribe un precio mayor a cero».
960. Las fotos se ordenan solo con flechas, una posición a la vez; mover la 15 al principio son 14 toques. Permitir arrastrarlas y «Hacer primera». `src/components/ImageUploader.jsx:55-60`
961. Las fotos nuevas no aceptan descripción hasta guardar y volver a entrar. Permitir escribirla desde que se eligen.
962. Una copia nace inactiva, pero se puede publicar con «(copia)» en el título y sin fotos. Avisarlo al activarla.
963. La revisión de fotos avisa de las oscuras y las repetidas, pero no de una portada vertical, borrosa o de tener menos de cinco. Agregarlo. `src/lib/photoCheck.js`
964. Las «Notas internas» de la propiedad salen con el texto pegado al borde y «Ver en el sitio» se encima con el código. Corregir los márgenes.
965. El historial de la propiedad solo registra precio y estatus. Agregar quién cambió fotos, descripción, asesor o dueño. `src/pages/admin/AdminPropertyHistory.jsx`
966. La papelera no dice quién borró la propiedad ni por qué. Pedir un motivo corto (vendida por otro, duplicada, dueño se retiró).
967. No se lleva cuenta de dónde está publicada cada propiedad (portales, Facebook, lona en la fachada) ni desde cuándo. Agregar una lista corta con enlace y fecha.
968. Las llaves de cada propiedad se registran en Secretaría, pero la ficha del panel no dice dónde están. Mostrar «Llaves: con Ana desde ayer».
969. Un lote o departamento de un desarrollo no se puede corregir de precio ni agregar en la tabla; hay que volver a pegar la lista completa. Permitir editarlo en el renglón. `src/pages/admin/AdminDevelopmentForm.jsx:623`
970. No se puede subir el precio de todas las unidades disponibles a la vez («+3 %»), que es lo normal en preventa. Agregarlo con vista previa.
971. Los precios de las unidades no guardan historial: no se sabe cuánto costaba al apartar. Registrar cada cambio con fecha.
972. El formulario del desarrollo mide 7,350 px, sin índice y con «Guardar» hasta abajo. Dividirlo en pasos como el de la propiedad. `src/pages/admin/AdminDevelopmentForm.jsx`
973. El desarrollo no tiene campos para video, recorrido 360° ni folleto en PDF. Agregarlos; la constructora casi siempre los entrega.
974. No se puede duplicar un desarrollo ni un modelo para hacer la segunda etapa. Agregarlo.
975. «Publicado» es lo último de una página de 7,350 px. Ponerlo arriba, junto al nombre, con su estado visible. `src/pages/admin/AdminDevelopmentForm.jsx:729`
976. La lista de desarrollos no tiene buscador ni filtros por tipo, ciudad o estado. Agregarlos cuando pase de diez. `src/pages/admin/AdminDevelopments.jsx`
977. La zona del desarrollo es texto libre y la de una propiedad se elige de la lista; una letra distinta lo deja fuera de su colonia. Usar la misma lista.
978. La fecha de entrega se escribe como texto y no se puede ordenar ni avisar cuando se acerca. Usar mes y año.
979. No hay un resumen de ventas por desarrollo: vendidas por mes, por modelo y cuánto falta. Mostrarlo para entregarlo a la constructora.

## Prospectos, clientes, mensajes y alertas (panel) (980–1022)

980. ⚠️ En Mensajes, el botón de WhatsApp usa el número tal como lo escribió la persona, sin el 52 de México, y el chat no abre (comprobado con «871 123 4567»). Usar la misma función que el resto del panel. `src/pages/admin/AdminMessages.jsx:406`
981. La lista de mensajes muestra la fecha sin hora, aunque la regla es contestar en dos horas. Mostrar la hora y cuánto lleva esperando. `src/pages/admin/AdminMessages.jsx`
982. Contestar un mensaje con «Respuesta rápida», WhatsApp o correo no lo marca como atendido ni deja rastro. Preguntar «¿Marcar como atendido?» al regresar.
983. No se sabe quién atendió cada mensaje ni qué se le dijo. Guardar la persona, la hora y una nota corta.
984. El estatus de un mensaje se cambia tocando la etiqueta, que no parece botón. Usar un botón «Marcar atendido».
985. En Mensajes no se pueden atender, asignar ni borrar varios a la vez, ni exportarlos. Agregar la selección que ya tiene Propiedades.
986. Borrar un mensaje es definitivo y la confirmación no dice de quién es. Usar una papelera, como en propiedades.
987. «Ya es prospecto» lleva al tablero completo, no a la persona. Abrir su ficha. `src/pages/admin/AdminMessages.jsx`
988. Crear un prospecto desde un mensaje no lo abre ni muestra dónde quedó. Agregar «Ver prospecto».
989. En Mensajes, Clientes, Secretaría y Gastos el buscador distingue acentos: «Garcia» no encuentra a «García». Usar la misma búsqueda en todos.
990. Los prospectos solo se filtran por asesor y seis casillas. Agregar fuente, fecha de alta, zona, presupuesto y si buscan comprar o rentar. `src/pages/admin/AdminProspects.jsx:87-95`
991. Los filtros de prospectos no quedan en la dirección y se pierden al abrir una persona y volver. Guardarlos.
992. Los prospectos cerrados y perdidos se quedan en el tablero para siempre y lo hacen crecer. Mostrar los de los últimos 90 días y archivar el resto.
993. Al pasar un prospecto a «Perdido» no se pide el motivo, ni al arrastrarlo ni en lote, y el embudo no puede decir por qué se pierden. Pedirlo con una lista corta. `src/components/ProspectProfile.jsx:67`
994. El motivo de pérdida es texto libre: «precio», «Precio alto» y «muy caro» cuentan como tres. Usar una lista con «Otro».
995. Los prospectos no tienen etiquetas y los clientes sí. Usar las mismas en los dos.
996. En el tablero la quinta columna queda cortada sin que se note que hay más. Dejar ver el borde de la siguiente o mostrar una flecha.
997. Las seis casillas de filtro de prospectos quedan sueltas, sin caja ni orden. Convertirlas en botones de un toque con su número.
998. Al guardar un prospecto se regresa al tablero y no a su ficha. Quedarse en la persona, que es donde sigue el trabajo.
999. La tarjeta del prospecto no muestra cuántos días lleva en la misma etapa. Agregarlo y pintar los que se estancaron.
1000. La línea de tiempo del prospecto muestra los cambios de etapa, pero no cuándo cambió de asesor ni quién lo cambió. Agregarlo. `src/lib/prospectTimeline.js`
1001. Al reasignar un prospecto no llega aviso al teléfono del nuevo asesor; se entera hasta que abre el panel. Mandarlo con los últimos contactos.
1002. Un prospecto no puede tener dos búsquedas (casa para vivir y terreno para invertir). Permitir más de una, cada una con sus coincidencias.
1003. En Clientes, el teléfono se busca tal cual: «871 123» no encuentra «8711234567», y el correo no se busca. Comparar solo dígitos e incluir el correo. `src/pages/admin/AdminClients.jsx:81`
1004. Tocar el nombre de un cliente no abre su ficha; solo el botón «Editar». Hacerlo enlace a su historial.
1005. La lista de clientes no muestra asesor asignado, fecha de alta ni último contacto. Agregar esas columnas y poder ordenar por ellas.
1006. Borrar un cliente, uno o varios, es para siempre, junto con sus documentos. Mandarlo a papelera 30 días. `src/pages/admin/AdminClients.jsx:97`
1007. El botón de exportar aparece apagado sin decir por qué. Explicar «No hay clientes con estos filtros» o «Pide permiso».
1008. Exportar la lista de clientes no deja registro de quién la bajó ni cuándo, y lleva datos personales y notas. Anotarlo en Actividad.
1009. Con la lista de clientes vacía solo dice que no hay resultados. Invitar a agregar el primero o a mandar el enlace de registro.
1010. El alta de cliente son ocho pasos y no deja saltar uno si falta algo del anterior; en la calle, con prisa, se abandona. Permitir guardar con nombre y teléfono y completar después.
1011. En el teléfono los ocho pasos del cliente son solo números, sin nombre. Mostrar el del paso actual.
1012. El cliente no tiene un resumen de una hoja: qué busca, qué le falta entregar, en qué trámite va y cuándo es su próxima cita. Mostrarlo al abrirlo.
1013. El historial del cliente omite sin avisar lo que no pudo cargar, y parece completo. Decir «No se pudieron cargar las citas». `src/pages/admin/AdminClientHistory.jsx:43`
1014. Las citas agendadas solo con nombre y teléfono no aparecen en el historial del cliente. Buscarlas también por teléfono, como ya se hace con los mensajes.
1015. El historial del cliente no incluye ventas, ofertas, contratos, solicitudes ni notas. Agregarlos.
1016. En el historial, los mensajes, estimaciones y firmas llevan al apartado general y no al registro. Abrir el correcto. `src/pages/admin/AdminClientHistory.jsx:82,118,140`
1017. Los documentos del cliente se borran para siempre y sin decir cuál. Mandarlos a papelera y pedir confirmación con el nombre. `src/pages/admin/AdminClientDocuments.jsx:105`
1018. Los documentos se filtran por mes y año, pero no por «por revisar», «rechazados» o «faltantes». Agregar el estado, que es lo que se busca a diario.
1019. Las miniaturas de documentos no tienen descripción para lectores de pantalla. Usar el tipo de documento y el nombre del cliente.
1020. Perfilamiento abre siempre en «Vendedor», aunque el cliente sea comprador. Abrir según su tipo. `src/pages/admin/AdminClientProfiling.jsx:20`
1021. La lista de alertas no tiene buscador, exportación ni páginas, y no dice cuántas propiedades le tocarían hoy a cada persona. Agregarlo. `src/pages/admin/AdminAlerts.jsx`
1022. Las alertas muestran la fecha del último aviso, pero no si llegó o falló. Agregar el resultado para corregir números malos. `src/pages/admin/AdminAlerts.jsx:173`

## Agenda, visitas e informes (1023–1052)

1023. Se puede agendar una cita en una fecha pasada sin ningún aviso. Preguntar «Esta fecha ya pasó, ¿la guardas como realizada?». `src/pages/admin/AdminAgendaForm.jsx`
1024. El formulario de la cita no deja poner duración; para avisar de empalmes todas valen 60 minutos, aunque una firma tome tres horas. Agregar 30, 60, 90 o más. `src/lib/agendaCitas.js:152`
1025. Agendar a un asesor marcado como ausente o de vacaciones no avisa. Revisar las ausencias, que ya están registradas. `src/lib/absences.js`
1026. Si la cita que se abre ya no existe, sale un formulario vacío titulado «Editar cita», y al guardar podría crear otra. Avisar que ya no existe.
1027. Una cita que se repite solo se puede cambiar de una en una. Ofrecer «Solo esta» o «Esta y las siguientes».
1028. Al cancelar una serie, si falla a la mitad no se dice cuáles quedaron vivas. Mostrar la lista. `src/pages/admin/AdminAgenda.jsx`
1029. La vista de lista llama «activas» a todas las no canceladas, incluidas las de hace meses. Separar próximas y pasadas.
1030. La lista de citas no tiene rango de fechas. Agregar «Hoy», «Esta semana», «Este mes» y fechas a elegir.
1031. Eliminar una cita es definitivo, no dice cuál es ni avisa al cliente. Ofrecer «Cancelar y avisarle» como opción principal.
1032. No se puede crear una cita tocando un hueco del calendario. Abrir el formulario con ese día y esa hora.
1033. No se puede mover una cita arrastrándola a otro horario. Agregarlo en computadora, con aviso al cliente.
1034. Una solicitud del sitio sin asesor abre la lista completa y hay que buscarla. Abrir la solicitud tocada.
1035. Los filtros de asesor y estatus de la agenda no se recuerdan entre visitas. Guardarlos por persona.
1036. Los cuatro botones de vista (día, semana, mes, lista) son azules, iguales a «Nueva cita». Dejarlos como pestañas.
1037. En el teléfono la leyenda de colores ocupa dos renglones y no se puede tocar. Usarla como filtro o esconderla.
1038. Una cita puede llegar a tener unas doce acciones en el mismo renglón. Dejar dos a la vista y el resto en «Más».
1039. El recordatorio por WhatsApp al cliente sale una vez al día, a las 6 de la tarde: una cita creada después de esa hora para la mañana siguiente se queda sin recordatorio. Revisar cada hora. `supabase/functions/agenda-recordatorio-cliente/index.ts`
1040. El recordatorio escribe la hora como «16:00». Usar «4:00 p. m.», que es como se dice aquí. `supabase/functions/agenda-recordatorio-cliente/index.ts:56`
1041. El recordatorio no lleva la dirección ni el enlace de la visita. Agregarlos para que el cliente llegue o cambie la hora con un toque.
1042. Los recordatorios por correo solo salen para visitas pedidas en el sitio; las que agenda el asesor no. Mandarlos en todas las que tengan correo. `supabase/functions/visita-recordatorios/index.ts:32`
1043. En Visitas, la tabla se corta a 1366 px y las columnas Asesor y Acciones quedan fuera. Reducir columnas. `src/pages/admin/AdminVisits.jsx`
1044. Visitas no tiene filtro por fechas ni páginas, y en el teléfono mide 4,800 px. Mostrar el último mes y cargar más.
1045. El teléfono del visitante no tiene botón de WhatsApp en Visitas. Agregarlo.
1046. «Seguimiento por asesor» corta sus encabezados («POSIBLE CLIENT») y no se puede ordenar. Corregirlo.
1047. El botón de WhatsApp del informe de visitas abre sin destinatario, aunque la propiedad ya tenga dueño registrado. Usar su teléfono. `src/pages/admin/AdminPropertyVisits.jsx:127`
1048. El correo del dueño se escribe a mano cada vez que se manda el informe. Llenarlo con el del cliente ligado a la propiedad.
1049. El enlace del informe siempre muestra todo el historial, aunque se haya elegido un mes. Respetar el periodo elegido.
1050. En Informes mensuales, «Enviado» se guarda solo en ese navegador: otra persona lo vuelve a mandar. Guardarlo en la base. `src/pages/admin/AdminVisitReports.jsx`
1051. Informes mensuales pide un informe por cada propiedad al mismo tiempo y tarda. Traerlos en una sola consulta.
1052. No se pueden mandar todos los informes del mes de una vez. Agregar «Preparar los 12 pendientes» con revisión uno por uno.

## Gastos, bitácora, utilidad, valuación, zonas, inspecciones y remodelaciones (1053–1096)

1053. ⚠️ En «Zonas y precios», guardar una zona borra sin avisar los precios escritos en las demás (comprobado: se escribieron tres y solo quedó una). Conservar lo escrito o guardar todo junto. `src/pages/admin/AdminZones.jsx`
1054. ⚠️ En Materiales pasa lo mismo con la mano de obra: guardar un precio borra los otros que estaban sin guardar. `src/pages/admin/AdminMaterialsCatalog.jsx`
1055. ⚠️ Una inspección sin contestar dice «Verde — Apta para avalúo» y «Cumple el 100% de los puntos críticos». No dar resultado hasta contestar todo. `src/lib/propertyInspection.js:78`
1056. La inspección no se puede guardar a medias ni tiene borrador; si entra una llamada o se cierra, se pierden respuestas y fotos. Guardarla sola en el teléfono. `src/pages/admin/AdminInspectionForm.jsx`
1057. Solo la pregunta del gas tiene «No aplica»; un terreno o una bodega obligan a contestar algo falso. Agregarlo en todas.
1058. La inspección no lleva cuenta de lo contestado. Mostrar «8 de 13» y saltar a la siguiente sin responder.
1059. Cuando quien inspecciona no es asesor (dirección, Secretaría), la inspección sale firmada con su correo y no con su nombre. Pedir el nombre en su perfil. `src/pages/admin/AdminInspectionForm.jsx:58`
1060. El folio de la inspección se puede cambiar a mano y mezcla letras y números que se confunden (I, 1, O, 0). Hacerlo consecutivo y fijo. `src/lib/propertyInspection.js:110`
1061. Los puntos que no pasan la inspección no se pueden mandar a Remodelación ni a tareas. Agregar «Crear lista de arreglos».
1062. La lista de inspecciones solo filtra por resultado. Agregar propiedad, fecha e inspector. `src/pages/admin/AdminInspections.jsx`
1063. La lista de remodelaciones no muestra propiedad, presupuesto, gastado, avance ni fecha de entrega. Agregarlos. `src/pages/admin/AdminRemodelProjects.jsx`
1064. Un proyecto de remodelación no tiene estatus, fechas de inicio y fin ni contratista. Agregar esos datos y avisar si va retrasado.
1065. Las fotos del avance se suben de una en una y sin etapa ni descripción. Permitir elegir varias y marcar «antes», «durante» o «después».
1066. Los planos y fotos del módulo Construcción usan avisos del navegador («¿Seguro?») distintos al resto del panel. Usar los mismos diálogos. `src/components/construccion/editor-tab.tsx`, `src/components/construccion/fotos-tab.tsx`
1067. En Gastos, elegir la casa no trae su precio ni su municipio, y hay que escribirlos. Llenarlos solos. `src/pages/admin/AdminExpenses.jsx`
1068. El precio y el crédito escritos en Gastos se pierden al salir. Conservarlos hasta limpiar.
1069. Gastos mezcla dos cosas: calcular para un cliente y cambiar las tarifas que usa toda la oficina, en la misma tabla. Separar «Calcular» de «Tarifas».
1070. Gastos tiene ocho botones en cuatro renglones, y en el teléfono en seis. Dejar «Guardar» y «Enviar» a la vista y lo demás en «Más».
1071. Con el municipio que sale por defecto, Gastos dice «no tiene rubros» y parece descompuesto. Empezar en Torreón o pedir elegir.
1072. En el historial de gastos, editar una cotización cambia la copia que ya se le mandó al cliente. Guardarla como versión nueva. `src/pages/admin/AdminExpenseHistory.jsx`
1073. Al exportar el historial de gastos solo salen totales, sin el desglose por concepto. Agregar una hoja con los rubros.
1074. Las tarifas de gastos no guardan desde cuándo aplican ni quién las cambió. Agregar fecha de vigencia e historial.
1075. En la bitácora, exportar ignora los filtros y siempre saca todo. Exportar lo que se ve. `src/pages/admin/AdminPropertyBitacora.jsx`
1076. La bitácora solo se exporta a Excel simple (CSV). Agregar un PDF con totales y comprobantes para el dueño o el socio.
1077. Al corregir un gasto de la bitácora no se puede cambiar ni agregar su comprobante; hay que borrarlo y volver a capturarlo. Permitirlo.
1078. Los gastos de la bitácora no llevan proveedor, forma de pago ni si ya se reembolsó. Agregar esos campos.
1079. «Presupuesto total de la casa» sale con el borde del navegador, sin estilo, y el contador dice «0 gasto(s) registrados». Corregir las dos cosas.
1080. La utilidad usa el precio de lista de hoy: si después se cambia, se mueve la ganancia de una casa ya vendida. Congelar el precio al registrar la venta y usar el mismo en Reportes. `src/pages/admin/AdminPropertyLiquidacion.jsx`
1081. Si falla la carga de Utilidad, se queda en «Cargando» sin mensaje. Mostrar el error.
1082. El costo de la utilidad viene lleno con el precio de venta, y la ganancia sale en cero. Dejarlo vacío hasta capturarlo.
1083. Utilidad no se puede imprimir ni guardar en PDF, y no queda quién cambió los números. Agregar las dos cosas.
1084. Una valuación guardada no se puede volver a abrir para corregirla o actualizarla; solo se baja o se borra. Agregar «Abrir y ajustar». `src/pages/admin/AdminValuation.jsx`
1085. La valuación empieza con la primera zona de la lista ya elegida, y es fácil no notarlo. Pedir que se elija.
1086. La valuación no toma en cuenta estado, antigüedad ni si es esquina. Agregar ajustes por porcentaje, a la vista.
1087. La valuación compara con anuncios del mercado, pero no con las ventas cerradas por la oficina, que son el dato más confiable. Mostrar las tres más parecidas. `src/components/MarketComparables.jsx`
1088. El historial de valuaciones no tiene buscador ni páginas, ni dice si la casa terminó vendiéndose y en cuánto. Agregarlo ayuda a medir qué tan bien se estima.
1089. Zonas y precios pinta 295 tarjetas en una sola página, cada una con su «Guardar» y su «Eliminar» rojo. Usar una tabla por ciudad, con páginas y un solo «Guardar cambios».
1090. Para crear una zona hay que saber escribir «Ciudad - Colonia» a mano. Pedir la ciudad en una lista y la colonia aparte.
1091. No se pueden subir los precios de todas las zonas de una ciudad a la vez. Agregar «+5 % a Torreón» con vista previa.
1092. Materiales no tiene buscador ni filtro por categoría. Agregarlos. `src/pages/admin/AdminMaterialsCatalog.jsx`
1093. Materiales no guarda el proveedor ni permite cargar una lista en Excel; cada precio se escribe a mano. Agregar las dos cosas.
1094. La unidad del material es texto libre («m2», «M²», «metro»). Usar una lista.
1095. El porcentaje para avisar de un alza de precio se guarda solo en ese navegador. Guardarlo para toda la oficina.
1096. La tabla de materiales se corta a la derecha y «Estado» y «Acciones» quedan fuera. Reducir columnas.

## Documentos, firmas, avalúos, créditos y plantillas (1097–1122)

1097. «Copiar enlace» de una firma no dice que copió. Mostrar «Enlace copiado». `src/pages/admin/AdminSignatures.jsx`
1098. La lista de firmas no tiene buscador, filtro por estado ni páginas. Agregar «Pendientes», «Firmadas» y «Vencidas».
1099. Un documento solo admite un firmante; comprador, vendedor y aval son tres solicitudes sueltas. Permitir varios en el mismo documento y ver quién falta.
1100. La oficina no firma: solo el cliente. Agregar la firma del asesor o de dirección.
1101. Una firma vencida no se puede ampliar; hay que hacer otra clave y mandar todo de nuevo. Agregar «Dar 7 días más».
1102. El recordatorio de firma abre WhatsApp aunque el cliente no tenga teléfono y aun así queda anotado como enviado. Revisar el número antes.
1103. Si falta algo al pedir una firma sale un solo mensaje («faltan datos») sin señalar el campo. Marcarlo.
1104. Firmas muestra un aviso permanente en rojo, como si hubiera un error. Ponerlo como nota informativa.
1105. Cuando el cliente firma, el asesor no recibe aviso en el teléfono; se entera hasta que entra al panel. Mandarlo en ese momento.
1106. Si falla la carga de solicitudes de avalúo o de crédito, la lista aparece vacía, como si no hubiera ninguna. Mostrar el error. `src/pages/admin/AdminSolicitudAvaluo.jsx`, `src/pages/admin/AdminSolicitudCredito.jsx`
1107. En avalúo y crédito, «Atrás» del navegador saca del apartado y se pierde lo escrito, porque todo ocurre en la misma dirección. Darle una dirección a cada solicitud.
1108. El avalúo no lleva estatus (pedido, visita, entregado), valuador, costo ni fecha prometida. Agregarlos y avisar si se atrasa.
1109. La solicitud de crédito no dice en qué va el trámite (ingresada, dictaminada, firmada) ni cuándo toca darle seguimiento. Agregarlo y enlazarlo con el prospecto.
1110. «Nueva solicitud» está debajo de la tabla; en las demás pantallas está arriba a la derecha. Moverlo.
1111. Si una solicitud de avalúo o de crédito no se puede abrir, no pasa nada y no se dice por qué. Mostrar el error.
1112. Las plantillas de documentos no tienen vista previa con datos de ejemplo, y hay que generar uno real para revisar. Agregarla. `src/pages/admin/AdminDocumentTemplateForm.jsx`
1113. La clave de cada campo propio de una plantilla se escribe a mano («fecha_entrega»), y un acento la descompone. Generarla sola a partir del nombre.
1114. Un marcador mal escrito en una plantilla se descubre hasta que sale en el documento final. Revisarlos al guardar y señalar los que no existen. `src/lib/documentTemplates.js`
1115. No se puede duplicar una plantilla ni volver a una versión anterior. Agregar «Duplicar» y guardar las últimas cinco.
1116. Un documento hecho con una plantilla propia solo se descarga; los contratos sí se pueden guardar en el expediente del cliente. Agregar el mismo botón. `src/components/TemplateDocGenerator.jsx:53`
1117. Documentos legales repite el mismo botón en dos lugares y lleva un aviso rojo permanente. Dejar uno y suavizar el aviso. `src/pages/admin/AdminLegalDocs.jsx`
1118. El simulador Infonavit del panel empieza con $30,000 de ahorro y el del sitio con cero; dan resultados distintos para la misma persona. Igualarlos. `src/pages/admin/AdminInfonavitSimulator.jsx`
1119. El simulador Infonavit del panel no muestra el plazo ni permite elegir al cliente, y el resultado no se puede mandar ni guardar. Agregarlo.
1120. El trámite del cliente lleva etapas, pero no una lista de lo que pide la notaría (predial, agua, libertad de gravamen, poder). Agregarla por operación, con fecha y responsable.
1121. El aviso de documentos por renovar solo se ve al abrir a cada cliente. Reunir los de toda la oficina en una lista con la fecha de la firma. `src/pages/admin/AdminClientDocuments.jsx:173`
1122. El expediente no se puede compartir con el notario o el banco con un enlace que venza. Agregarlo, con registro de quién lo abrió.

## Reportes, embudo, comisiones y operaciones compartidas (1123–1148)

1123. En Reportes, «Todo el año» compara el año en curso, a medias, con el año pasado completo, y casi siempre sale en rojo. Comparar los mismos meses. `src/pages/admin/AdminSalesReports.jsx:251`
1124. La pestaña, el año, el mes y el tipo de los reportes se pierden al recargar o volver. Guardarlos en la dirección. `src/pages/admin/AdminSalesReports.jsx:188-191`
1125. Solo Ventas y Asesores se pueden exportar, y en CSV. Agregar Resumen y Utilidad, y un PDF listo para la junta.
1126. No hay reporte de rentas: cuántas se cerraron, en cuánto y cuándo vencen. Agregar una pestaña.
1127. Los renglones de propiedades en los reportes no llevan a la ficha. Hacerlos enlace.
1128. «Inventario más antiguo» enseña diez propiedades y el botón manda a la lista sin ordenar. Abrirla ordenada por días publicada. `src/pages/admin/AdminSalesReports.jsx:549`
1129. Al registrar una venta solo cambia el botón a «✓» por dos segundos y medio. Confirmar con el nombre y ofrecer «Ver comisión» o «Deshacer».
1130. Al registrar una venta se pueden elegir asesores que ya no trabajan en la oficina, y la casa se busca a ojo en una lista. Mostrar solo activos y las casas aún sin venta.
1131. No se mide cuántos días tarda en venderse cada tipo de casa ni en qué colonia. Con la fecha de alta y la de venta se puede calcular sin capturar nada más.
1132. No hay metas por asesor en los reportes, solo en Mi día. Mostrar meta contra resultado en la tabla de asesores.
1133. En el teléfono la pestaña «Ventas» queda fuera de la pantalla sin que se note, y los selectores ocupan un renglón cada uno. Mostrar que hay más y ponerlos de dos en dos.
1134. En el reporte mensual, si una sección falla al cargar, se omite sin avisar y el PDF sale incompleto. Decir qué faltó. `src/pages/admin/AdminMonthlyReport.jsx`
1135. El PDF del reporte mensual solo compara con el mes anterior. Agregar el mismo mes del año pasado, como ya lo hace la pantalla de Reportes.
1136. El reporte mensual escribe «+116,7 %» con coma; en México va punto. `src/lib/monthlyReportPdf.js:50`
1137. El reporte mensual no tiene un espacio para comentarios de dirección antes de imprimirlo. Agregar un cuadro de texto que salga en el PDF.
1138. El embudo tiene cuatro periodos fijos y no permite elegir fechas ni comparar con el periodo anterior. Agregar las dos cosas. `src/pages/admin/AdminFunnel.jsx:13`
1139. Los números del embudo no llevan a las personas que cuentan. Abrir la lista de prospectos de esa etapa.
1140. El embudo muestra los días para cerrar, pero no cuánto pasan los prospectos en cada etapa. Agregarlo; ahí se ve dónde se atoran. `src/lib/funnelStats.js`
1141. Marcar una comisión como pagada se hace con un toque, sin forma de pago, referencia ni comprobante. Pedirlos en un cuadro corto. `src/pages/admin/AdminCommissions.jsx:113`
1142. Las fechas de las comisiones salen como «2026-12-29». Escribir «29 de diciembre de 2026». `src/pages/admin/AdminCommissions.jsx:104`
1143. Comisiones no se puede filtrar por periodo, exportar ni imprimir como recibo para el asesor. Agregarlo.
1144. Si falla la carga de comisiones, la pantalla parece no tener ninguna. Mostrar el error. `src/pages/admin/AdminCommissions.jsx:20`
1145. Las operaciones compartidas no se ligan con la venta registrada, y la comisión se captura dos veces. Unirlas. `src/pages/admin/AdminSharedOperations.jsx`
1146. Los tres números de arriba en operaciones compartidas salen pegados al texto («$0Por pagar a otros»). Darles el estilo de las demás tarjetas. `src/pages/admin/AdminSharedOperations.jsx:88`
1147. Las operaciones compartidas no se exportan ni generan recibo para la otra inmobiliaria. Agregar un PDF con el acuerdo y el reparto.
1148. El reporte semanal por correo se marca como enviado aunque solo le haya llegado a una persona de la lista. Reintentar con quienes faltaron. `supabase/functions/reporte-semanal/index.ts`

## Oficina: ajustes, roles, Secretaría, blog, ayuda y acceso (1149–1191)

1149. ⚠️ En Ajustes del sitio, si falla la lectura de las ciudades guardadas se muestran las de fábrica y, al guardar, se pierden las reales. Bloquear «Guardar» hasta leerlas bien. `src/pages/admin/AdminSiteSettings.jsx:42`
1150. ⚠️ En Mis avisos pasa lo mismo: si no se pueden leer las preferencias, aparecen todas encendidas y un toque borra lo que la persona había apagado. `src/pages/admin/AdminNotificationPrefs.jsx:25`
1151. ⚠️ En Secretaría, al recibir una llave se pregunta si quien la devuelve firmó. Cerrar esa pregunta no cancela: la llave queda como devuelta y «No firmó». Permitir cancelar. `src/pages/admin/AdminSecretaria.jsx:119`
1152. Ajustes del sitio mide 5,700 px (8,600 en el teléfono) y no tiene índice. Dividirlo en Oficina, Ciudades, Temporada y Mensajes.
1153. Hay un solo horario para todos los días abiertos; el sábado no puede ser distinto. Permitir uno por día. `src/components/OfficeSettingsForm.jsx`
1154. No se pueden marcar días cerrados para toda la oficina (25 de diciembre, 1 de enero): el sitio dice «abierto», y para no ofrecer citas cada asesor debe anotar su ausencia. Agregar una lista de fechas. `src/lib/officeHours.js:32`
1155. En las redes sociales solo se puede poner Facebook. Agregar Instagram, TikTok y YouTube, y mostrarlas en el pie. `src/components/OfficeSettingsForm.jsx:137`
1156. Las ciudades con página propia se ordenan solo subiéndolas de una en una. Agregar «bajar» o arrastrar.
1157. No hay forma de poner un aviso temporal en el sitio («Cerramos el lunes», «Feria de crédito el sábado»). Agregar una barra con fecha de inicio y fin.
1158. Mis avisos no tiene horario de silencio, y un aviso puede llegar a medianoche. Agregar «No molestar de 9 p. m. a 8 a. m.».
1159. Mis avisos solo ofrece teléfono y WhatsApp. Agregar correo y un resumen diario para quien no quiere uno por cada cosa.
1160. Cambiar el rol de una persona se guarda al tocar la lista, sin preguntar, y «Quitar acceso» no dice a quién: alguien puede quedar como administrador por error. Confirmar con nombre y rol. `src/pages/admin/AdminRoles.jsx`
1161. No se encontró ninguna protección para que siempre quede al menos un administrador. Impedir quitar o cambiar al último.
1162. La lista de accesos no muestra cuándo entró cada persona por última vez, y no se nota una cuenta que nadie usa. Agregar la fecha. `src/pages/admin/AdminRoles.jsx`
1163. No se puede duplicar un rol ni ver el panel como lo ve otra persona. Agregarlo; evita dudas al dar permisos.
1164. En Secretaría la dirección de la llave es texto libre y no se liga a la propiedad. Elegirla de la lista. `src/pages/admin/AdminSecretaria.jsx:209`
1165. Las llaves prestadas no llevan fecha y hora prometidas de devolución ni avisan si no regresan. Agregarlas.
1166. Un registro de Secretaría con un error no se puede corregir, solo borrar. Permitir editarlo dejando constancia.
1167. La firma de recibido es solo una casilla. Permitir firmar con el dedo o tomar una foto.
1168. Si alguien pide sus datos (derechos ARCO), se le entrega un archivo JSON que no entenderá. Generar un PDF legible. `src/pages/admin/AdminArco.jsx:63`
1169. Las solicitudes de datos solo registran acceso y cancelación; faltan rectificación y oposición. Agregarlas, con su fecha límite de 20 días hábiles y su estado.
1170. Si falla la lista de solicitudes de datos se ve vacía, como si no hubiera ninguna. Mostrar el error.
1171. El editor del blog es un cuadro de texto simple: negritas, títulos y enlaces se escriben con símbolos. Agregar una barra de botones. `src/pages/admin/AdminBlogForm.jsx:186`
1172. La lista de artículos no tiene «Ver en el sitio» ni filtro por estado o categoría. Agregarlos. `src/pages/admin/AdminBlog.jsx`
1173. No se ve cuántas personas leyeron cada artículo ni cuántas escribieron después. Mostrarlo en la lista.
1174. Los testimonios no registran si el cliente autorizó publicar su nombre y su foto. Agregar la casilla con fecha. `src/pages/admin/AdminTestimonials.jsx`
1175. Los testimonios no se pueden ordenar ni destacar uno en el inicio. Agregarlo.
1176. El botón para guardar un testimonio dice «Nuevo testimonio». Cambiarlo por «Guardar testimonio» y abrir el formulario solo cuando se pida.
1177. No hay un botón para pedirle el testimonio a un cliente que acaba de cerrar. Mandar el enlace por WhatsApp al registrar la venta.
1178. Eliminar a un asesor no dice qué propiedades, prospectos y citas tiene; desactivarlo sí. Mostrarlo y pedir a quién se le pasan. `src/pages/admin/AdminAdvisors.jsx`
1179. El teléfono de un asesor acepta letras y números incompletos, y luego su botón de WhatsApp no abre. Revisar que sean diez dígitos. `src/pages/admin/AdminAdvisorForm.jsx:74`
1180. En la lista de asesores el correo se parte a la mitad de una palabra. Acortarlo con puntos y mostrarlo completo al tocarlo.
1181. Al dar de alta a un asesor aparece un aviso rojo («sin foto no aparece en Nosotros») antes de escribir nada. Mostrarlo como nota.
1182. Un administrador que no está dado de alta como asesor ve «No tienes acceso» en Mi perfil y Mis ventas. Explicar «Tu cuenta no está ligada a un asesor» con el botón para ligarla.
1183. Ayuda tiene nueve temas fijos y sin imágenes. Agregar capturas y un «¿Cómo hago…?» en cada pantalla. `src/lib/helpTopics.js`
1184. En Errores del sitio no se pueden marcar varios como resueltos ni buscar. Agregarlo. `src/pages/admin/AdminErrors.jsx`
1185. En Entrar, «Olvidé mi contraseña» dice que el correo se mandó aunque haya fallado el internet. Distinguir ese caso. `src/pages/admin/AdminLogin.jsx:76`
1186. Quien pierde el teléfono con su código de acceso no encuentra ayuda en la pantalla de entrada. Decir a quién pedir que se lo reinicie.
1187. Si el enlace para cambiar la contraseña ya venció, solo se puede volver a Entrar. Agregar «Mandar otro enlace». `src/pages/admin/AdminPasswordReset.jsx`
1188. Actividad dice qué dato cambió, pero no el antes ni el después. Mostrarlos en los campos que no sean personales. `src/pages/admin/AdminActivity.jsx`
1189. Las tarjetas de Seguridad, Derechos ARCO y Plantillas de respuesta tienen el texto pegado al borde. Corregir el margen interior.
1190. El respaldo que se descarga desde el panel debería protegerse con una contraseña elegida al momento. Pedirla antes de bajar el archivo. `src/pages/admin/AdminBackup.jsx`
1191. El respaldo no se puede comprobar: no hay forma de saber si el archivo sirve sin restaurarlo. Agregar «Revisar un respaldo» que cuente lo que trae.

## Técnica: rapidez, pruebas, seguridad y mantenimiento (1192–1219)

1192. La revisión automática del código está justo en su límite de 20 avisos: uno más y ningún cambio pasa. Resolver los 20 y dejar el límite en cero. `package.json`
1193. Las 17 funciones del servidor (recordatorios, alertas, correos) se publican a mano, y una corrección puede quedarse sin subir. Publicarlas solas al aprobar un cambio. `supabase/functions/`
1194. Las pruebas solo corren en Chrome; muchos clientes usan iPhone y nadie prueba Safari antes de publicar. Agregar WebKit. `playwright.config.js`
1195. La revisión de paquetes con fallas de seguridad no detiene un cambio. Detenerlo cuando sea grave. `.github/workflows/ci.yml`
1196. La medición de rapidez se hace una sola vez y varía mucho. Hacer tres y tomar la del medio.
1197. Hay ocho actualizaciones automáticas de paquetes sin revisar, cinco desde el 19 de noviembre (44, 45, 46, 50, 51, 82, 83 y 84). Probarlas y aceptarlas, o cerrarlas.
1198. El paquete principal del sitio pesa 532 kB y lo baja todo visitante. Separar lo que solo usa el panel.
1199. Los textos en español (418 kB) se bajan completos aunque la visita solo vea una casa. Separar los del panel de los del sitio.
1200. La vista previa de habitaciones pesa 966 kB. Bajarla solo al tocar el botón y mostrar cuánto falta.
1201. La revisión de fotos se pidió por separado para aligerar el panel, pero también se carga con el formulario y no ahorra nada. `src/pages/admin/AdminPropertyForm.jsx:11`
1202. Un archivo de código que ya no existe responde con la página de inicio y se guarda un año. Contestar «no encontrado» para todo lo de esa carpeta. `vercel.json`
1203. No se reciben avisos cuando el navegador bloquea algo por las reglas de seguridad del sitio. Agregar una dirección de reporte para enterarse antes que el cliente. `vercel.json`
1204. Las reglas de seguridad permiten imágenes de cualquier sitio. Dejar solo los que se usan. `vercel.json`
1205. Las reglas de seguridad permiten estilos escritos dentro de la página. Quitarlos poco a poco para poder cerrarlas. `vercel.json`
1206. Queda un encabezado que los navegadores ya no usan (`interest-cohort`). Quitarlo. `vercel.json`
1207. Las instrucciones del proyecto y de las pruebas están desactualizadas (tipografía, pasos y comandos). Ponerlas al día. `README.md`, `e2e/README.md`
1208. Un comentario de las pruebas dice que la medición de rapidez nunca corrió, y sí corre. Corregirlo. `.github/workflows/ci.yml`
1209. En la lista de la auditoría anterior el punto 254 aparece dos veces. Corregir la numeración. `docs/auditoria-A-y-B.md`
1210. El repositorio no tiene una guía para reportar fallas de seguridad. Agregar un archivo `SECURITY.md` con un correo de contacto.
1211. El repositorio es público y no dice si otros pueden usar el código. Agregar una licencia o hacerlo privado.
1212. El repositorio público incluye documentos internos de operación y pendientes. Decidir si deben seguir a la vista o moverlos a uno privado.
1213. La página que anuncia el repositorio apunta a una dirección distinta a la del sitio, y no tiene descripción. Poner la correcta.
1214. La versión del proyecto dice 0.0.0 desde el inicio. Numerarla ayuda a saber qué versión tiene cada teléfono. `package.json`
1215. No hay una plantilla para describir los cambios; cada uno llega con distinto formato a Novedades. Agregarla en `.github/`.
1216. Si una pantalla del sitio falla, solo se ofrece recargar. Agregar el WhatsApp de la oficina para no perder a la persona. `src/components/ErrorBoundary.jsx`
1217. ⚠️ De los trabajos automáticos, solo la limpieza de papelería dice en el panel cuándo corrió, y el respaldo avisa en GitHub si falla. Los recordatorios, alertas y reportes pueden dejar de salir sin que se note. Mostrar «Última vez que funcionó» de cada uno.
1218. No hay un vigilante externo que avise si el sitio se cae; hoy se nota hasta que alguien entra. Agregar una revisión cada cinco minutos con aviso al teléfono.
1219. Dos cambios propios siguen abiertos sin decisión: el 16 (domicilio del derechohabiente, desde octubre) y el 56 (inglés solo cuando se pide, desde noviembre). Terminarlos o cerrarlos.

## Pendientes de listas anteriores (no se cuentan aquí)

- **Dirección del sitio (583).** `acl-propiedades.vercel.app` no responde. Lo último que aparece publicado en Vercel es del 23 de diciembre; el cambio fusionado el 29 (55) todavía no. Falta definir la dirección pública en Vercel y en Supabase: los pasos están en `docs/auditoria-582-585.md`.
- **Respaldo.** El respaldo semanal falla desde el 19 de noviembre de 2026 y **hoy no hay ninguno guardado**. El 27 de diciembre se detuvo porque falta un repositorio privado donde guardarlo; antes, porque la base rechazó la contraseña. Los pasos para las dos cosas están en `docs/respaldos.md`.
- **De la lista 101–585:** 107 (contar sin bajar tablas completas), 199, 213, 225, 236, 237, 238, 288 (que «Limpiar» no cambie el orden), 350, 358, 359, 361 (recámaras y baños en «Vende tu casa»), 365, 366, 370, 372, 373, 378 (propiedades relacionadas en los artículos), 390 a 394, 420, 422, 475 (vista previa antes de publicar) y 517. Detalle en `docs/pendientes-para-el-final.md`.
- **De tus primeros 100:** bandeja de WhatsApp dentro del panel, publicación en portales, sitio armado en el servidor, protección contra robots en formularios, fotos en formato AVIF, Google Calendar en los dos sentidos, cerrar la sesión de un solo aparato y fotos en «Vende tu casa».
