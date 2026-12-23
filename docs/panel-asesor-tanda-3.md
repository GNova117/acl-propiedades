# Panel más cómodo para los asesores (tercera tanda)

Sigue a `docs/panel-asesor-tanda-2.md`. Son los puntos 1 a 6 de la revisión del 23 de diciembre de 2026, hecha en un
teléfono de 390 px con el rol «Asesores»: lo que en el teléfono se salía de la pantalla, se repetía o mostraba una tabla
cortada. Los puntos 7 a 11 (formularios más rápidos) quedan para una cuarta tanda; ver «Pendiente» al final.

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones, secretos ni funciones de Vercel nuevas.**

## Hecho

| Qué | Cambio |
|---|---|
| **Botones de los formularios** | `.admin-form__actions` (admin.css) ahora acomoda los botones en renglones. En el formulario por pasos de una propiedad o de un cliente, «Anterior · Siguiente · Guardar · Cancelar» no cabían en 390 px: «Guardar» quedaba cortado y «Cancelar» fuera de la tarjeta, sin que la página se desbordara. Vale para los 36 formularios del panel que usan esa clase. |
| **Mi día: singular** | El resumen decía «1 contactos por hacer». Ahora «Hoy: 1 cita por atender y 1 contacto por hacer» (claves `myDay.summaryAppointments` y `myDay.summaryContacts` con `_one` / `_other`). |
| **Ficha de prospecto sin repetidos** | Quité el botón «Volver a Prospectos» de la tarjeta (el panel ya pone «‹ Volver a Prospectos» arriba). La etiqueta «Seguimiento: 26 dic» ya no se muestra porque la fecha está en los datos; siguen las de «Seguimiento hoy» y «vencido». El renglón «Último contacto» decía «Último contacto: hace 1 día» y ahora dice «Hace 1 día» (`contactAgoText(p, t, { short: true })`). El cambio de etapa tiene su etiqueta «Etapa» y el estilo de los demás campos, en su propio renglón. |
| **Mis visitas** | En el teléfono cada visita es una tarjeta: la fecha y el interés arriba; luego la propiedad, quién visitó, los motivos, el comentario y Editar / Eliminar. Antes la tabla se cortaba en la segunda columna. Lo vacío no ocupa renglón. Hay un **buscador nuevo** por nombre o teléfono de quien visitó, propiedad (código o título) o comentario, sin importar acentos (`src/lib/visitSearch.js`). Los filtros se pliegan tras «Filtros (N)», como en Propiedades y Clientes (`AdminFilters`). «Exportar CSV / Excel» pasan a «⋯ Más», y «Registrar visita» va primero. |
| **Clientes** | En el teléfono «Columnas», «Exportar CSV», «Exportar Excel» y «Descargar PDF» pasan a «⋯ Más». «Nuevo cliente» y «Enlace de registro» siguen a la vista. La tabla «N prospectos todavía no son clientes» se ve como tarjetas (`.admin-table--pac`), con «Ver prospecto» y «Convertir en cliente» a la vista. |
| **Mensajes** | En el teléfono solo queda a la vista el buscador. Estado, canal, asesor y las casillas se despliegan con «Filtros (N)». Cada mensaje es una tarjeta: quién y el estado arriba, la fecha, el teléfono y el correo, el mensaje, la propiedad y los botones (`.admin-table--messages`). En la computadora se ve igual que antes; solo el buscador pasa al primer lugar. |
| **Gastos** | Los siete botones sueltos se ordenan por grupos: primero lo que se manda al cliente («Copiar para WhatsApp», «Descargar PDF»); luego el correo junto a su «Enviar por correo», que antes quedaban separados; después armar los rubros; al final el historial. Sin rubros, el botón principal es «Cargar rubros base para …» en lugar de un «Copiar» apagado. En el teléfono cada rubro es una tarjeta (concepto y monto arriba) y el total va al final. |
| **Filtros abiertos en el teléfono** | Una lista con opciones largas («ACL-1001 · Casa en Residencial Senderos») ya no ensancha su columna más allá de la pantalla al desplegar «Filtros». |

## Pruebas

- Unitarias: `src/lib/visitSearch.test.js` (buscador de visitas) y `src/lib/prospectActions.test.js` («último contacto»
  en corto).
- En el navegador (PC y teléfono): la tercera parte de `e2e/panel-asesor-amigable.spec.js`. Comprueba que los botones del
  formulario de propiedad, de las tarjetas de visitas, clientes y mensajes y de Gastos quedan dentro de la pantalla.
  También cubre el singular de Mi día, la ficha sin repetidos y los filtros plegados.
- `abrirFiltros(page, press)` (en `e2e/fixtures.js`) despliega «Filtros» en el teléfono. Las pruebas de Mensajes que
  elegían estado o canal lo usan ahora. Las que cambiaban la etapa en la ficha buscan `.prospect-profile__stage select`.

## Pendiente (cuarta tanda)

7. **Nueva cita**:
   - subir los atajos «Hoy / Mañana / 10:00…» junto a la fecha y la hora;
   - llenar el título solo con el tipo y el nombre del contacto;
   - usar el buscador de propiedad también aquí, y uno igual para el cliente.
8. **Nuevo prospecto**:
   - arriba solo lo mínimo, con «Criterios de búsqueda» plegado;
   - atajos para el próximo seguimiento.
9. **Ficha de prospecto**: en el teléfono, una barra fija abajo con Llamar, WhatsApp y Registrar contacto.
10. **Mi día**:
    - menos botones por tarjeta;
    - tocar la tarjeta abre la ficha.
11. **Registrar contacto**: pedir siempre el siguiente seguimiento con atajos de un toque.
