#!/usr/bin/env bash
# Respaldo cifrado de la base de datos (tablas del sitio y cuentas de acceso). Uso:
#   DATABASE_URL=… BACKUP_PASSPHRASE=… scripts/backupDb.sh [carpeta-de-salida]
# DATABASE_PASSWORD (opcional): la contraseña aparte y tal cual; manda sobre la que traiga DATABASE_URL.
# Deja <carpeta>/db-AAAA-MM-DD.dump.gpg (formato personalizado de pg_dump, cifrado con AES-256) y comprueba que el archivo se
# pueda leer de vuelta (pg_restore --list) ANTES de darlo por bueno: un respaldo que no se puede restaurar no sirve.
# Necesita pg_dump/pg_restore (versión igual o mayor que la de la base), node y gpg.
set -euo pipefail

: "${BACKUP_PASSPHRASE:?Falta BACKUP_PASSPHRASE (la frase con la que se cifra; guárdala en otro lugar: sin ella no se puede restaurar)}"

HERE="$(cd "$(dirname "$0")" && pwd)"
CONNECTION="$(node "$HERE/dbConnection.mjs" env)" # sale con un mensaje claro si la cadena no sirve
eval "$CONNECTION"

OUT="${1:-backup}"
STAMP="$(date -u +%Y-%m-%d)"
mkdir -p "$OUT"
RAW="$OUT/db-$STAMP.dump"

# public = los datos del sitio; auth = las cuentas del panel (correos y contraseñas ya cifradas por Supabase).
# Sin dueños ni permisos: se restauran sobre el usuario que corra pg_restore.
ERRORS="$(mktemp)"
trap 'rm -f "$ERRORS" "$RAW"' EXIT # nunca se deja el respaldo sin cifrar en disco, tampoco si algo falla
if ! pg_dump --format=custom --no-owner --no-privileges --schema=public --schema=auth --file="$RAW" 2> "$ERRORS"; then
  cat "$ERRORS" >&2
  node "$HERE/dbConnection.mjs" explain < "$ERRORS"
  exit 1
fi
cat "$ERRORS" >&2

pg_restore --list "$RAW" > /dev/null   # falla si el archivo está dañado
TABLES="$(pg_restore --list "$RAW" | grep -c ' TABLE DATA public ' || true)"
if [ "$TABLES" -lt "${BACKUP_MIN_TABLES:-50}" ]; then
  echo "El respaldo solo trae $TABLES tablas del sitio: no parece la base de producción." >&2
  exit 1
fi

gpg --batch --yes --quiet --pinentry-mode loopback --symmetric --cipher-algo AES256 --passphrase "$BACKUP_PASSPHRASE" --output "$RAW.gpg" "$RAW"

echo "Respaldo listo: $RAW.gpg ($(du -h "$RAW.gpg" | cut -f1), $TABLES tablas)"
