# Panel más cómodo para los asesores (primera tanda)

Revisión del 18 de diciembre de 2026 del panel con el rol «Asesores» (modo demostración), en computadora (1366×800) y
teléfono (390×844): qué le estorba a un asesor que trabaja casi todo desde el celular. Esta tanda son cambios de acomodo y de
texto; lo que lleva más trabajo quedó para la segunda (ver «Pendiente» abajo).

## Despliegue

Solo hay que publicar el sitio (merge a `main`). **No hay migraciones, secretos ni funciones de Vercel nuevas.** Las
preferencias nuevas («Solo mis propiedades» y la vista de la Agenda) se guardan en el navegador de cada quien.

## Hecho

| Qué | Cambio |
|---|---|
| **Barra de arriba en el teléfono** | Tenía 7 controles y el buscador se leía «Bus». Se quitó el ☰ (abría el mismo menú que «Más» de la barra de abajo) y «Instalar app», tema e idioma pasaron al menú «Más» (`.admin-layout__drawer-prefs`). Arriba quedan el buscador, la lupa de apartados y la campana. En computadora no cambia. |
| **Propiedades en el teléfono** | La primera pantalla eran seis botones. Ahora quedan a la vista «Nueva propiedad» y «Armar selección»; mapa, columnas, exportar y papelera van tras «⋯ Más», como ya era en Prospectos. La lista se asoma en la primera pantalla. |
| **«Solo mis propiedades»** | Un asesor con propiedades asignadas la ve encendida de entrada; si la apaga o la enciende, se recuerda en ese dispositivo (`src/lib/onlyMinePreference.js`). Sin propiedades asignadas sigue apagada (no abre con una lista vacía). La oficina, sin asesor ligado, no tiene este filtro. |
| **Filtros de Prospectos en el teléfono** | Las seis casillas llenaban la pantalla y el tablero quedaba abajo. Ahora solo se ven la búsqueda y «Filtros (N)», que despliega el resto. Si se llega ya filtrado (Equipo hoy, Mi día), abren desplegados. En computadora no cambia. |
| **Agenda** | Sigue abriendo en el calendario (decisión anterior: en el teléfono las citas del día elegido salen debajo), pero **recuerda la última vista** elegida en el dispositivo (`src/lib/agendaViewPreference.js`): quien prefiere «Día» o «Lista» ya no la cambia cada vez. El título del mes decía «Diciembre De 2026»; ahora «Diciembre de 2026» (solo la primera letra en mayúscula). |
| **Mi día** | «Mi mes» (las metas) encabezaba la pantalla en computadora y, vacío, empujaba las citas del día hacia abajo. Ahora va al final, como ya era en el teléfono. |
| **Tabla del mes** | Decía «1 ventas», «1 visitas». Cada número lleva ahora su singular o plural. |
| **Entrada al panel** | El título decía «Acceso administrador»; ahora «Acceso para asesores y oficina». |
| **Menú** | «Mis avisos» tenía el mismo icono que «Panel principal» (ahora una campana) y «Prospectos» el mismo que «Mi perfil» (ahora una diana, como en la barra de abajo). Para un asesor, «Seguridad» y «Mis avisos» salen del menú y se abren desde **Mi perfil → Tu cuenta**; la oficina los sigue viendo en el menú y la lupa de apartados los encuentra igual (`shownInMenu` en `src/lib/adminNav.js`). |

## Pruebas

- Unitarias: `src/lib/onlyMinePreference.test.js`, `src/lib/agendaViewPreference.test.js`, `src/lib/adminNav.test.js`.
- En el navegador (PC y teléfono): `e2e/panel-asesor-amigable.spec.js`. Las pruebas que abrían el menú con el ☰ ahora usan
  «Más» de la barra de abajo (`.admin-tabbar__more`), y las que exportan o abren el mapa en Propiedades desde el teléfono
  abren antes «⋯ Más».
- El modo demo entra como administrador sin asesor ligado: lo que depende de tener asesor (Mi perfil, «Solo mis
  propiedades», metas) se cubre con las pruebas unitarias.

## Pendiente (segunda tanda)

- **Registrar visita**: buscar la propiedad por código o colonia en lugar de una lista desplegable larga, y llenarla sola si
  la visita viene de una cita de hoy.
- **Mi día sin pendientes**: en lugar de solo «Día libre 🎉», sugerir algo útil (prospectos con 7 días o más sin contacto,
  fichas incompletas).
