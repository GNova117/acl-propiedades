# Publicación automática en Supabase

`.github/workflows/publicar.yml` hace lo que antes se hacía a mano al aceptar un cambio: **aplica el SQL que falte** y **sube las 19
funciones** a Supabase. El sitio lo sigue publicando Vercel, como siempre.

Nace **apagada**. Para encenderla, una sola vez:

## 1. Guardar las llaves

GitHub → el repositorio → **Settings → Secrets and variables → Actions → New repository secret**:

| Nombre | De dónde sale |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | **Es el nuevo.** Supabase → tu foto → *Account preferences* → *Access Tokens* → *Generate new token* |
| `SUPABASE_DB_URL` | Supabase → *Connect* → *Session pooler* (es la misma del respaldo) |
| `SUPABASE_DB_PASSWORD` | La contraseña de la base (la misma del respaldo; ver `docs/respaldos.md`) |
| `SUPABASE_URL` | `https://<proyecto>.supabase.co` (la misma del respaldo) |

Nunca se pegan en un chat, un comentario ni un archivo: solo ahí.

## 2. Revisar qué tiene la base (no cambia nada)

**Actions → Publicar en Supabase → Run workflow**, con «revisar». El resumen trae las migraciones que no están anotadas y, de cada una:

- **parece ya corrida**: las tablas, columnas y funciones que crea ya existen.
- **NO está en la base**: le falta algo de lo que crea. En las viejas puede ser normal (la `0014` crea una columna que otra posterior
  quitó); lo que importa son las **últimas** de la lista.
- **no se puede saber**: no crea nada que se pueda buscar (solo cambia datos o permisos).

## 3. Marcar lo que ya se corrió a mano (no ejecuta nada)

La misma pantalla, con «marcar» y, en «hasta», el número de la última que la base **sí** tiene. Es el paso delicado: lo que se marca ya no
se vuelve a aplicar, así que si hay duda con una, se marca hasta la anterior (las recientes se pueden volver a correr sin problema).

## 4. Publicar una vez a mano y encenderla

1. «publicar» aplica lo que falte y sube las funciones.
2. Si salió bien: **Settings → Secrets and variables → Actions → pestaña Variables → New repository variable**, nombre
   `PUBLICAR_AUTOMATICO`, valor `si`. Desde ahí corre sola cada vez que llega a `main` un cambio de SQL o de funciones.

Para apagarla se borra esa variable.

## Qué la detiene

- La base no tiene nada anotado, o faltan más de 15 migraciones: no se sabe qué tiene, así que no la toca.
- Un número se usó en la base para otra migración (dos ramas con el mismo número): dice cuál, y a la nueva se le pone el siguiente libre.
- Falta una llave: se revisa **antes** de tocar la base.
- Una migración falla: esa se deshace completa, las anteriores se quedan y las funciones no se suben.

Cuando falla sola, abre un aviso en **Issues** y lo cierra al volver a salir bien. El registro es público: no imprime datos de la base.

## Lo que hay que saber

- **Las funciones se suben desde el repositorio.** Un cambio hecho directo en el panel de Supabase se pierde en la siguiente publicación.
- **Vercel no espera a Supabase:** por unos minutos el sitio nuevo puede estar arriba antes que su SQL.
- **No borra nada:** una función que ya no exista en el repositorio se queda en Supabase hasta quitarla a mano.
- Una función nueva tiene que estar en `supabase/config.toml`, que dice si exige sesión (una prueba lo revisa).
- Los secretos **de las funciones** (`RESEND_API_KEY`, llaves de WhatsApp, etc.) se siguen poniendo en Supabase; esto no los toca.
