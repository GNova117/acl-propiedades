# Panel más cómodo para los asesores (cuarta tanda)

Sigue a `docs/panel-asesor-tanda-3.md`. Son los puntos 7 a 11 de la revisión del 23 de diciembre de 2026: formularios más
rápidos y menos botones en el teléfono.

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones, secretos ni funciones de Vercel nuevas.**

## Hecho

| Qué | Cambio |
|---|---|
| **Nueva cita: orden** | Arriba van el tipo, la fecha y la hora, y justo debajo los atajos («Hoy», «Mañana», el sábado y las horas); antes quedaban después de «Repetir». Siguen la propiedad, el cliente o los datos de contacto y, después de lo que lo llena, el título. «Repetir», el lugar y las actividades van al final. |
| **Nueva cita: título automático** | Mientras no se escriba uno, el título se llena solo con el tipo de cita, la propiedad y la persona: «Visita: Casa en Senderos · Ana López», «Firma: Ana López», «Cita con Ana López» (`src/lib/citaTitle.js`). Antes solo se proponía al elegir la propiedad. Si se escribe uno, ya no se toca; si se borra y se deja vacío, vuelve a llenarse solo. Al editar una cita, o si llega con título (Agendar desde un prospecto o un mensaje), se respeta el que trae. Sin propiedad ni persona no se propone nada y el título sigue siendo obligatorio. |
| **Nueva cita: buscadores** | La propiedad se busca escribiendo, igual que en «Registrar visita». El cliente registrado también se busca por nombre, teléfono (con o sin espacios) o correo (`src/lib/clientPicker.js`). Antes eran listas con todo el inventario y todos los clientes. Escribir encima de lo elegido lo suelta, y sin cliente aparecen los datos de contacto. Los dos campos usan un componente común, `src/components/SearchCombobox.jsx`; `PropertyCombobox` y `ClientCombobox` solo le dicen cómo buscar y qué mostrar. |
| **Nuevo prospecto** | Arriba va lo mínimo para no perderlo: nombre, teléfono, correo, qué busca, la propiedad de interés (con el buscador) y el próximo seguimiento. El seguimiento tiene los atajos «Hoy», «Mañana», «En 3 días» y «En 1 semana»; otro toque lo quita. Etapa, origen y asesor siguen visibles. «Criterios de búsqueda» y «Perfil de compra» van plegados en «Criterios de búsqueda y perfil de compra», que dice cuántos datos tiene. Se abre solo al editar uno que ya los tiene o si hay un error adentro (precio máximo menor que el mínimo). |
| **Ficha de prospecto: barra fija** | Donde el panel tiene las pestañas abajo (≤ 860 px), «Llamar», «WhatsApp» y «Registrar contacto» van en una barra fija encima de ellas, a la mano aunque se baje a ver las sugerencias. «Registrar contacto» es el botón principal. «Mensaje rápido», «Agendar» y «Convertir en cliente» se quedan en la tarjeta: son tres y no hacía falta esconderlos en «Más». Al abrir «Registrar contacto», el formulario se trae a la vista. El botón «+» de captura rápida sube por encima de la barra. En la computadora los tres botones van primero en la fila de siempre. |
| **Mi día: tarjetas de prospecto** | Antes cada prospecto traía 5 controles. Ahora a la vista quedan «Llamar» y «Registrar contacto», y «Mensaje rápido» y «Agendar» van en «Más»; los tres caben en un renglón del teléfono. Tocar la tarjeta fuera de los botones abre la ficha: el nombre es un enlace que la cubre y lleva «›». Por eso ya no está el botón «Abrir». |

## Punto 11: «Registrar contacto» ya lo hacía

La revisión proponía que, al registrar un contacto, se pidiera el siguiente seguimiento con atajos de un toque. Al revisarlo
en el teléfono resultó que **eso ya existía** (`src/components/ProspectContactForm.jsx`). En una etapa abierta, el formulario
pregunta «¿Cuándo das el siguiente seguimiento?» con «Mañana», «En 3 días», «En 1 semana», «En 2 semanas», «Dejar la que
tiene», «Sin fecha» o una fecha. No deja guardar sin elegir. Los resultados de un toque («No contestó», «Interesado»…)
programan el seguimiento solos. No se cambió nada; la prueba de la ficha comprueba que la pregunta sigue ahí.

## Pruebas

- Unitarias:
  - `src/lib/citaTitle.test.js`: título automático;
  - `src/lib/clientPicker.test.js`: buscador de clientes.
- En el navegador (PC y teléfono), la cuarta parte de `e2e/panel-asesor-amigable.spec.js` cubre:
  - en Nueva cita, el orden, el título automático y el buscador de cliente;
  - en Nuevo prospecto, lo plegado, los atajos de seguimiento y el error que lo abre;
  - la barra fija de la ficha;
  - las tarjetas de Mi día y el toque que abre la ficha.
- Ajustes a pruebas existentes:
  - `elegirEnBuscador(page, press, campo, texto, lista)` (en `e2e/fixtures.js`) elige en cualquier buscador. Lo usan las
    pruebas que antes elegían la propiedad de la cita en una lista.
  - En Mi día, «Agendar» se abre desde «Más».
  - El alta de prospecto con perfil de compra abre antes lo plegado.
  - Donde había formularios plegados uno dentro de otro, las pruebas abren el de afuera con `> summary`.
