# Auditoría: puntos 582–585 (decimoquinta tanda)

Revisión del 23 de diciembre de 2026 del código, las tareas automáticas y los despliegues, después de que el corte de 1000 filas de
Supabase escondiera las zonas de Torreón (#78). El foco fue lo que falla sin avisar.

## Despliegue

1. Publicar el sitio (merge a `main`). No hay migraciones.
2. **Volver a desplegar la función de alertas:** `npx supabase@latest functions deploy alertas-propiedades --no-verify-jwt`.
3. **Definir la dirección real del sitio en Supabase:** `npx supabase@latest secrets set SITE_URL=https://tu-dominio` (sin «/» al
   final). Sin ella, los enlaces de los correos y de los WhatsApp apuntan a una dirección que ya no existe (583).

## Hecho

| # | Qué cambió |
|---|---|
| 582 | **Alertas a clientes (`alertas-propiedades`).** (1) Leía como mucho 1000 avisos ya enviados: al pasar de ahí, los demás parecían «sin avisar» y se habrían repetido cada hora. (2) Si esa lectura fallaba, el error se ignoraba y contaba como «no se ha avisado nada»; ahora esa corrida no manda nada. (3) Solo revisaba las primeras 200 alertas activas: las siguientes nunca recibían aviso. Ahora se revisan todas y el tope de 200 es de avisos por corrida. Las lecturas van por páginas con `supabase/functions/_shared/fetchAll.js`. |
| 583 | **Dirección pública del sitio.** La dirección por omisión (`acl-propiedades.vercel.app`) responde «DEPLOYMENT_NOT_FOUND». El sitemap, `robots.txt` y las vistas previas usan ahora, si no hay `SITE_URL`, la dirección de producción que Vercel anuncia en `VERCEL_PROJECT_PRODUCTION_URL` (`server/siteUrl.js`). La función de alertas tenía otra dirección por omisión (`acl-propiedades.com`): ahora usa la misma constante que las demás. |
| 584 | **Listas del panel completas con más de 1000 registros:** ventas, liquidaciones, comisiones, ofertas abiertas, apartados, contratos, gastos, reportes de gastos, materiales, mano de obra, obras, inspecciones, estimaciones, firmas, solicitudes de avalúo y de crédito, selecciones, alertas, contactos de prospectos, vínculos de clientes, opiniones, bitácoras de Secretaría y el catálogo completo de propiedades. Se cortaban sin aviso y los totales habrían salido incompletos. |
| 585 | **El inicio y los listados ya no bajan las 1648 zonas al abrir.** Los nombres se piden al usar el campo de zona (`src/lib/useZoneNames.js`) y sin precios ni fechas (`db.getZoneNames`). |

## Notas

- **Una lista nueva que pueda crecer debe usar `fetchAll`** (o `fetchAllOrEmpty` si la tabla puede no existir todavía) con un orden
  que termine en una columna única (`.order("id")`), y agregarse a `src/lib/backend/supabase/listasCompletas.test.js`.
- `VERCEL_PROJECT_PRODUCTION_URL` requiere que el proyecto de Vercel tenga activado «Automatically expose System Environment
  Variables» (Settings → Environment Variables). `SITE_URL` / `VITE_SITE_URL` siguen mandando si están definidas.
- **Pendiente, solo lo puede hacer quien administra Supabase y GitHub:** el trabajo «Respaldo» ha fallado en todas sus corridas desde
  el 19 de noviembre de 2026; en la última, por contraseña rechazada en `SUPABASE_DB_URL`. Mientras no se corrija **no hay ningún respaldo**.

## Dependencias

Las 19 actualizaciones que Dependabot no podía instalar (PR 70). React 19.3 chocaba con `@react-three/fiber` 9.7 (pide React < 19.3), que está
excluido del grupo en `.github/dependabot.yml`; se subió a 9.8.2, que acepta hasta React 19.3. **Cuando salga React 19.4 pasará lo mismo:**
hay que subir `@react-three/fiber` en el mismo cambio. Además, `npm audit fix` dejó en 0 las vulnerabilidades conocidas de producción.

La «Vista 3D» de Construcción no tiene prueba automática (Construcción no existe en modo demo): tras actualizar three o
`@react-three/*` hay que abrirla a mano.
