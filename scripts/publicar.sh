#!/usr/bin/env bash
# Lo que hace .github/workflows/publicar.yml con la base y las funciones de Supabase. Uso: publicar.sh revisar|marcar|publicar
# La conexión llega en DATABASE_URL y DATABASE_PASSWORD (los mismos secretos que usa el respaldo). El registro es público: aquí no se
# imprime ningún dato de la base (ver safeDbError en schemaMigrations.js).
set -euo pipefail
cd "$(dirname "$0")/.."

SUPABASE_CLI="supabase@3.8.0"

ref=""
if [ "$1" = "publicar" ]; then
  # Todo se revisa antes de tocar la base: así nunca queda el SQL aplicado y las funciones viejas por una llave que faltaba.
  if [[ "${SUPABASE_URL:-}" =~ ^https://([a-z0-9]{20})\.supabase\.co/?$ ]]; then
    ref="${BASH_REMATCH[1]}"
  else
    echo "Falta el secreto SUPABASE_URL o no tiene la forma https://<proyecto>.supabase.co." >&2
    exit 1
  fi
  if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then
    echo "Falta el secreto SUPABASE_ACCESS_TOKEN (ver docs/publicacion-automatica.md)." >&2
    exit 1
  fi
fi

conexion="$(node scripts/dbConnection.mjs env)"
migrar() {
  # Las variables de la conexión solo existen dentro de este comando.
  (unset DATABASE_URL DATABASE_PASSWORD SUPABASE_ACCESS_TOKEN; eval "$conexion"; node scripts/migrate.mjs "$@")
}

case "$1" in
  revisar)
    migrar status
    ;;
  marcar)
    if ! [[ "${HASTA:-}" =~ ^[0-9]{4}$ ]]; then
      echo "En «hasta» escribe el número de la última migración que la base ya tiene, con cuatro cifras (por ejemplo 0166)." >&2
      exit 1
    fi
    migrar baseline --through "$HASTA"
    ;;
  publicar)
    migrar up --automatico
    # Primero el SQL y luego las funciones, que suelen necesitar las columnas nuevas. La verificación de sesión sale de supabase/config.toml.
    echo "Subiendo las funciones…"
    env -u DATABASE_URL -u DATABASE_PASSWORD npx --yes "$SUPABASE_CLI" functions deploy --use-api --jobs 4 --yes --remote="$ref"
    ;;
  *)
    echo "Uso: publicar.sh revisar|marcar|publicar" >&2
    exit 2
    ;;
esac
