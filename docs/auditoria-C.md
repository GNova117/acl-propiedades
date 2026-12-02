# Grupo C (necesita SQL), por tandas

Cada tanda trae su migración (todas se juntan en `supabase/pendiente-de-aplicar-0118-en-adelante.sql`, que se pega **una sola vez** en el SQL Editor), su prueba de SQL en `supabase/testdb/tests/` y las pantallas que la usan.

## Tanda 1 · Más datos en la propiedad (migración 0131)

### Despliegue

1. Pegar `supabase/pendiente-de-aplicar-0118-en-adelante.sql` en el SQL Editor de Supabase (o solo la migración `0131`; es re-ejecutable).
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
| (extra) | Al agregar la columna calculada, la prueba de `updated_at` (0130) detectó que su disparador creía que había cambios en cada guardado; la 0131 lo corrige. |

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
