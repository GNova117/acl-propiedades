# Respaldos automáticos

El trabajo **Respaldo** (`.github/workflows/backup.yml`) corre solo **cada domingo a las 3:00 am (hora de México)** y cuando lo pidas a mano
(pestaña **Actions → Respaldo → Run workflow**). Guarda dos cosas **cifradas** (AES-256):

- `db-AAAA-MM-DD.dump.gpg` — los datos del sitio (`public`) y las cuentas del panel (`auth`), hechos con `pg_dump` y comprobados con `pg_restore --list` antes de cifrarse.
- `storage-AAAA-MM-DD.tar.gpg.000`, `.001`… — todos los archivos de Supabase Storage (fotos, INE, PDFs, planos…), con un `manifest.json` de lo que se bajó. Van en partes de 1.9 GB porque GitHub no acepta archivos más grandes.

> **Del 19 de noviembre al 20 de diciembre de 2026 fallaron las 6 corridas** (la base rechazó la contraseña), así que de esas fechas no hay ningún respaldo automático. Hasta que una corrida termine en verde, no lo hay.

## Dónde se guardan

Este repositorio es **público**, y los artefactos de un repositorio público los puede bajar cualquiera con cuenta de GitHub. Aunque vayan cifrados, con INE y CURP
adentro ahí no se dejan: van a **otro repositorio, privado**, como *releases*. Si no está configurado, el trabajo se detiene antes de leer un solo dato.
(Si algún día este repositorio se hace privado, sin `BACKUP_REPO` se guardan como artefacto del trabajo.)

## Lo que tienes que hacer tú (una sola vez)

1. **Repositorio privado.** En GitHub → New repository: por ejemplo `acl-respaldos`, marcado **Private**. Puede quedar vacío.
2. **Permiso para guardar ahí.** GitHub → foto de perfil → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token: en *Repository access* elige **solo** ese repositorio y en *Permissions* pon **Contents: Read and write**. Apunta cuándo vence: ese día hay que renovarlo.
3. **Contraseña de la base.** Si no la tienes, Supabase → Project Settings → Database → **Reset database password**. Ni el sitio ni las funciones la usan, pero cualquier otro programa conectado directo a la base sí necesitará la nueva.
4. En el repositorio **del sitio** → Settings → Secrets and variables → Actions:

| Pestaña | Nombre | Qué es |
|---|---|---|
| Secrets | `SUPABASE_DB_URL` | La cadena **«Session pooler»** (Supabase → botón Connect), copiada completa. El usuario debe verse como `postgres.<id del proyecto>` y el puerto ser 5432. Puede quedarse con `[YOUR-PASSWORD]`. |
| Secrets | `SUPABASE_DB_PASSWORD` | La contraseña de la base, tal cual, sin codificar símbolos. Manda sobre la que traiga la cadena. |
| Secrets | `SUPABASE_URL` | La URL del proyecto (`https://xxxx.supabase.co`). |
| Secrets | `SUPABASE_SERVICE_ROLE_KEY` | La llave `service_role` (Project Settings → API). **Lee todo el Storage**: solo en este secreto. |
| Secrets | `BACKUP_PASSPHRASE` | Una frase larga y aleatoria con la que se cifra todo. **Guárdala también fuera de GitHub** (gestor de contraseñas): sin ella los respaldos no se pueden abrir. |
| Secrets | `BACKUP_REPO_TOKEN` | El permiso del paso 2. |
| Variables | `BACKUP_REPO` | El repositorio del paso 1: `usuario/acl-respaldos`. |

Variables opcionales: `BACKUP_MAX_GB` (tope de lo que se baja de Storage, 2 por omisión) y `BACKUP_RETENTION_DAYS` (cuántos días se conserva cada respaldo, 60 por omisión; los 4 completos más nuevos se quedan siempre).

5. **Actions → Respaldo → Run workflow.** Debe terminar en verde y dejar una *release* `respaldo-…` en el repositorio privado.

## Si falla

- Se abre un aviso en **Issues** con la liga a la corrida («El respaldo automático está fallando»); se cierra solo cuando vuelve a salir bien.
- El paso en rojo dice en español qué falta o qué está mal (contraseña rechazada, cadena equivocada, llave que no es, permiso vencido…).
- Si falla solo la base o solo los archivos, la otra mitad se guarda igual, con `-incompleto` en el nombre.

## Cómo restaurar

Descarga los archivos de la *release*, descífralos y restaura **en una base de pruebas** (nunca encima de producción):

```bash
gpg --decrypt db-2026-12-27.dump.gpg > db.dump            # pide la frase (BACKUP_PASSPHRASE)
createdb restauracion
pg_restore --no-owner --clean --if-exists -d restauracion db.dump
psql restauracion -c "select count(*) from public.properties"
cat storage-2026-12-27.tar.gpg.* | gpg --decrypt | tar -x  # los archivos, en ./storage/<bucket>/…
```

El camino completo (respaldar → cifrar → subir → bajar → descifrar → restaurar → los datos están) se probó con un Postgres real y con un Supabase Storage y un GitHub simulados.
**Contra el proyecto real no se ha corrido**: la primera corrida a mano es la prueba.

## Límites (a propósito, para que no te sorprendan)

- Es un respaldo **semanal**: lo capturado entre un domingo y la falla se pierde. Si necesitas menos, cambia el `cron` o activa los respaldos diarios de Supabase (plan Pro), que son complementarios.
- Vive en la misma cuenta de GitHub que el código. Para una copia verdaderamente aparte, descarga uno cada mes y guárdalo en otro lugar (disco externo, Drive de la empresa).
- Si el Storage pasa del tope (`BACKUP_MAX_GB`), el trabajo **falla a propósito** (respaldo incompleto) en lugar de decir que salió bien: sube el tope.
- Contiene datos personales sensibles (INE, CURP): el cifrado protege el archivo, no a quien conozca la frase. Compártela solo con quien deba restaurar.
- El respaldo manual del panel (`src/lib/backup.js`, apartado **Respaldo**) es independiente y **no va cifrado**. Trae solo lo que puede ver quien lo descarga, y deja fuera contadores y registros técnicos (`TABLES_LEFT_OUT`). Una prueba exige que toda tabla o grupo de archivos nuevo se incluya o se descarte a propósito.
