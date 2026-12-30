# Lo que falta para poner en marcha el PR #42 (en orden)

Supuesto: producción tiene **hasta aproximadamente el 6 de noviembre** (Agendar visita, fases 1 a 8). Ya se vio que **le falta al menos «Selección de propiedades en un solo enlace» (13 de nov.)**, así que el archivo de abajo empieza más atrás y es seguro aunque ya tenga parte.

## 0. Publicación automática — para dejar de hacer a mano lo de abajo

El SQL y las funciones ya se pueden aplicar solos al aceptar un cambio. Se enciende una vez, siguiendo `docs/publicacion-automatica.md` (la única llave nueva es `SUPABASE_ACCESS_TOKEN`). Mientras no se encienda, sigue valiendo lo de abajo.

## 1H. «Cada mensaje se vuelve prospecto solo» (migración 0168) — agregado después

**Solo SQL**, sin funciones ni variables nuevas: con la publicación automática se aplica sola. A mano: pega `supabase/migrations/0168_cada_mensaje_del_sitio_se_vuelve_prospecto_solo.sql` en el SQL Editor (es re-ejecutable) y anótalo:
```sql
insert into supabase_migrations.schema_migrations (version, name) values
  ('0168', 'cada_mensaje_del_sitio_se_vuelve_prospecto_solo') on conflict do nothing;
```
Sin ella todo sigue como antes, con el botón «Pasar a prospecto».

## 1. SQL (Supabase → SQL Editor)

Archivo: **`supabase/pendiente-de-aplicar.sql`** (migraciones 0099 a 0114, ~2,700 líneas) — pégalo **completo** y ejecútalo **una vez**.

Es seguro aunque a tu base ya le falte o ya tenga parte de lo anterior: cada bloque es re-ejecutable y van en orden, así que lo que existe se respeta y lo que falta se crea. Trae: Desarrollos · Portal del cliente · Agendar visita (fases 1 a 8) · Selección de propiedades en un solo enlace · Listado y ficha · Avisos por correo al cliente · Encuesta tras la visita · Ofertas y apartados · Contratos, comisiones y fusión · Freno de envíos públicos · Verificación en dos pasos y dispositivos · Monitoreo de errores (programa un cron cada 30 min) · Tiempo real · Conteo por tipo.

Verificado contra un Postgres 16 real **partiendo de tres estados distintos** (base hasta la migración 0098, hasta la 0105 y completa): se aplica sin errores en los tres y pasan las pruebas de SQL. **No verificado contra tu Supabase real.** Si falla con otro «relation … does not exist», significa que a tu base le falta algo todavía más antiguo: pásame el mensaje exacto.

**Camino fácil (sin instalar nada):** pega `supabase/marcar-migraciones-aplicadas.sql` en el SQL Editor y ejecútalo; al final debe devolver **114**. Es lo mismo que los comandos de abajo.

**Camino con comandos:** una sola vez, desde tu computadora (necesita `psql` y la cadena de conexión «Session pooler»):

```bash
export DATABASE_URL='postgresql://postgres.…@…pooler.supabase.com:5432/postgres'
npm run db:migrate -- baseline --through 0114   # marca las migraciones como aplicadas, SIN ejecutarlas
npm run db:migrate -- status                    # debe decir 114 aplicadas, 0 pendientes
```

(De ahí en adelante el SQL nuevo va como migración: `npm run migration:new -- "Qué hace"`.)

## 1B. «Reportar un problema» (migración 0115) — agregado después

Si ya aplicaste lo de la sección 1, esto es **un cambio más**:

1. **SQL:** pega en el SQL Editor el archivo `supabase/migrations/0115_reportes_de_problemas_del_equipo_desde_el_panel.sql` y ejecútalo (es re-ejecutable). Después anótalo:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name)
   values ('0115', 'reportes_de_problemas_del_equipo_desde_el_panel') on conflict do nothing;
   ```
2. **Función:** volver a desplegar `errores-aviso` para que el correo deje fuera los reportes del equipo (esos se ven solo en «Errores del sitio»):
   ```powershell
   npx supabase@latest functions deploy errores-aviso --no-verify-jwt --remote=TU-CODIGO-DE-PROYECTO
   ```
3. **Sitio:** el botón «Reportar un problema» sale en el menú lateral del panel cuando se despliegue este PR.

## 1C. «Enlace de registro del cliente» (migraciones 0116 y 0117) — agregado después

Un cambio más, **solo SQL** (no hay funciones ni variables nuevas; el aviso push usa `enviar-push` y las llaves que ya tienes):

1. Pega en el SQL Editor, **en este orden**, los archivos `supabase/migrations/0116_enlace_para_que_el_cliente_mismo_capture_sus_datos.sql` y `supabase/migrations/0117_aviso_al_asesor_cuando_el_cliente_llena_su_registro.sql` y ejecútalos (son re-ejecutables). Después anótalos:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name) values
     ('0116', 'enlace_para_que_el_cliente_mismo_capture_sus_datos'),
     ('0117', 'aviso_al_asesor_cuando_el_cliente_llena_su_registro')
   on conflict do nothing;
   ```
2. **Sitio:** al desplegar este PR aparece el botón **«Enlace de registro»** en Clientes y el aviso en la campana. Sin las migraciones, el botón sale pero al generar un enlace marcará error.
3. Quien quiera recibir el aviso como notificación del dispositivo debe activarlas en la campana del panel (igual que con los mensajes de contacto).

## 1F. «Página y tarjeta digital del asesor» (migración 0164) — agregado después

Otro cambio **solo SQL** (sin funciones ni variables nuevas; el push usa `enviar-push` y las llaves que ya tienes):

1. Pega en el SQL Editor el archivo `supabase/migrations/0164_pagina_y_tarjeta_digital_del_asesor.sql` y ejecútalo (es re-ejecutable). Después anótalo:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name) values
     ('0164', 'pagina_y_tarjeta_digital_del_asesor')
   on conflict do nothing;
   ```
2. **Sitio:** al desplegar este PR cada asesor activo y visible en el equipo tiene su página `/asesor/<nombre>` y, en **Mi perfil**, su enlace y su QR. Sin la migración la página no encuentra a nadie.
3. Lo que escriban en esa página le llega al asesor por WhatsApp, por push (si activó las notificaciones) y como prospecto nuevo.

## 1G. «Aviso push de “le encaja”» (migración 0165 y una función) — agregado después

Esta sí lleva una **función** (el SQL va después de desplegarla):

1. **Función:** desplegar `prospecto-coincidencias` con la verificación de JWT **desactivada** (igual que las demás de cron; usa el mismo `CRON_SECRET`). Y confirmar que `enviar-push` es la versión actual (la que entiende `advisorId` y `office`):
   ```bash
   npx supabase@latest functions deploy prospecto-coincidencias --no-verify-jwt --remote=TU-CODIGO-DE-PROYECTO
   npx supabase@latest functions deploy enviar-push --no-verify-jwt --remote=TU-CODIGO-DE-PROYECTO
   ```
2. Pega en el SQL Editor `supabase/migrations/0165_aviso_push_cuando_una_propiedad_le_encaja_a_un_prospecto.sql` y ejecútalo (es re-ejecutable). Después anótalo:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name) values
     ('0165', 'aviso_push_cuando_una_propiedad_le_encaja_a_un_prospecto')
   on conflict do nothing;
   ```
3. Quien quiera recibir el aviso debe activar las notificaciones en la campana del panel. Sin eso (o sin este paso), «Propiedades nuevas para tus prospectos» en Mi día sigue funcionando.

## 2. Supabase (panel)

1. **Authentication → Multi-Factor:** activar **TOTP**. Sin esto, «Seguridad → verificación en dos pasos» no funciona.
2. **Edge Functions:**
   - **Nuevas** (con la verificación de JWT **desactivada**, `--no-verify-jwt`): `errores-aviso`, `portal-avisos`.
   - **Nueva** (con JWT activado, la llama el panel): `invitar-usuario`.
   - **Volver a desplegar** (cambió la plantilla de correo): `visita-correo`, `visita-recordatorios`, `alertas-propiedades`, `reporte-semanal`, `enviar-correo`.
3. **Secretos de las funciones:** ya deben existir `CRON_SECRET`, `RESEND_API_KEY`. Agregar/revisar: `SITE_URL` (`supabase secrets set SITE_URL=https://tu-dominio`; **obligatoria**: la dirección por omisión, `acl-propiedades.vercel.app`, ya no existe y los enlaces de los correos no abrirían), opcional `RESEND_FROM` (con el dominio verificado en Resend) y `ERRORS_REPORT_TO` (a quién avisar de errores; por omisión, los administradores).
4. **Vault** (para los crons nuevos): deben existir `project_url`, `publishable_key` y `agenda_cron_secret` (ya los usan los avisos anteriores).

## 3. Vercel (variables de entorno)

| Variable | Para qué | ¿Obligatoria? |
|---|---|---|
| `SITE_URL` y `VITE_SITE_URL` | Dirección pública (sitemap, vistas previas, canonical). Sin ellas se usa la dirección de producción que Vercel anuncia sola. | No |
| `VITE_LINKEDIN_URL`, `VITE_INSTAGRAM_URL` | Iconos del pie del sitio | No (sin ellas no aparecen) |
| `VITE_GOOGLE_REVIEW_URL` | Invitar a reseñar en Google a quien califica 4 o 5 | No |
| `VITE_HERO_IMAGE_URL`, `VITE_HERO_VIDEO_URL`, `VITE_HERO_POSTER_URL` | Foto o video propio en la portada | No (necesita material tuyo) |
| `VITE_IDLE_LOGOUT_MINUTES` | Minutos de inactividad antes de cerrar sesión del panel (30 por omisión; 0 la apaga) | No |

Después de cambiar variables, **redesplegar**.

## 4. GitHub

1. **Respaldos: hoy no hay ninguno.** Las 6 corridas (19-nov a 20-dic de 2026) fallaron porque la base rechazó la contraseña. Falta crear un repositorio privado donde guardarlos, su permiso y corregir la contraseña: los 5 pasos están en [`respaldos.md`](./respaldos.md).
2. **Correr «Respaldo» a mano una vez** (Actions → Respaldo → Run workflow) y confirmar que termina en verde y deja la *release* en el repositorio privado. Es la prueba real.
3. **Dependabot** ya está configurado: solo hay que revisar y aceptar sus PRs (lunes).
4. Los trabajos de CI `sql` y `lighthouse` ya corrieron en este PR; `lighthouse` pasa tras corregir la ficha.

## 5. Google Analytics

Admin → Eventos → **marcar como «evento clave»** los que quieras contar como conversión: `generate_lead`, `contact_whatsapp`, `contact_phone`, `visit_booked`, `visit_requested`.

## 6. Pruebas manuales recomendadas antes de confiar

- Entrar al panel, **activar la verificación en dos pasos** con tu teléfono, cerrar sesión y volver a entrar.
- Mandarte **un correo de cada tipo** (confirmación de visita, recordatorio, aviso de alerta, resumen semanal, aviso de errores) y revisar que lleguen con el diseño de ACL.
- Provocar un error de prueba y ver que aparece en `/admin/errores` y llega el correo.
- Abrir el sitio con el Analytics real y comprobar que los mapas, el geocodificador y las rutas siguen cargando (se endureció la política de seguridad y esos servicios externos no se pudieron probar desde aquí). Si algo no carga, el remedio inmediato está en `vercel.json` (cambiar `Content-Security-Policy` a `Content-Security-Policy-Report-Only`).
- Instalar el sitio en un teléfono («ACL Propiedades») y abrir una propiedad por su enlace nuevo.

## 7. Decisiones y cosas del negocio

- **Comprar y apuntar el dominio propio** (luego `SITE_URL`/`VITE_SITE_URL` y `RESEND_FROM`).
- **Direcciones reales** de LinkedIn e Instagram.
- **Fotos o video propios de La Laguna** para la portada.
- **Aviso de privacidad:** el registro de errores guarda el navegador y la ruta (sin parámetros) de quien visita; conviene que quien lleve lo legal lo revise.
- **Crear un proyecto de Supabase aparte (staging)** para probar Auth/MFA, Realtime, Storage y correos antes de producción (guía en `docs/migraciones-y-pruebas-de-sql.md`).
- Si alguien pierde el teléfono con la verificación en dos pasos, **no hay códigos de recuperación**: un administrador debe quitarle el factor desde el panel de Supabase.

## 8. Lo que NO se hizo (queda como trabajo futuro)

Bandeja de WhatsApp en el panel (29) · Publicación en portales (43) · Páginas generadas en el servidor (77) · Avisos push para clientes (parte del 99) · Turnstile (82) · Fotos AVIF (88) · Sincronización de dos vías con Google Calendar (35) · Cerrar un dispositivo por uno (85) · Subir fotos en «Vende tu casa» · Revisión de tipos de todo el JavaScript (93, solo 134 archivos) · Las 167 etiquetas del panel que siguen solo en español.

## 1D. SQL de la rama de la auditoría (migraciones 0120 en adelante) — TODO JUNTO

Si tu base ya tiene hasta la migración **0117**, este es **el único SQL que falta**: pega **completo** `supabase/pendiente-de-aplicar-0120-en-adelante.sql` en el SQL Editor y ejecútalo **una vez** (es re-ejecutable; al final anota las migraciones y devuelve la última, hoy `0166`). Se regenera con `npm run sql:pendiente` cada vez que se agrega SQL nuevo, así que siempre es un solo archivo. Qué trae y qué hay que hacer después de cada parte: `docs/auditoria-seguridad-101-121.md`, `docs/auditoria-122-141.md`, `docs/retencion-de-datos.md` y los documentos de cada tanda.

## 1E. Formulario de cliente por pasos y contraseña del portal con permiso (migración 0160)

Va dentro del mismo `supabase/pendiente-de-aplicar-0120-en-adelante.sql` (sección 1D). **Aplica el SQL antes de desplegar el
sitio**: la pantalla nueva pide la contraseña a la base con `client_portal_password`, que no existe sin la migración.

1. **Quién ve las contraseñas del portal de los clientes:** de entrada **solo el rol «admin»**. A cualquier otro rol que deba
   verlas (p. ej. quien hace los trámites de crédito) dale en **/admin/roles** el apartado nuevo **«Ver contraseñas del portal de
   los clientes»** (además de «Clientes»). Los demás pueden seguir capturándola y cambiándola, pero no verla; el rol de solo
   lectura nunca la ve. Cada vez que alguien la muestra queda registrado (tabla `client_portal_password_views`, la ve quien
   tiene «Roles»).
2. **Por confirmar con el cliente:** la regla del **registro patronal** quedó como 11 caracteres, el primero letra o número y los
   otros 10 dígitos (A4081503104, 32…). Si él confirma que siempre empieza con letra, se cambia en `isValidRegistroPatronal`
   (`src/lib/clientFormSteps.js`).
3. **Clientes que ya existían:** los capturados con el domicilio en un renglón muestran un aviso en el paso «Domicilio» para
   separarlo en calle, colonia, municipio, estado y C.P. Los que llegaron del enlace de registro sin apellidos separados los
   traen ya precargados del nombre completo (revísalos antes de guardar).

