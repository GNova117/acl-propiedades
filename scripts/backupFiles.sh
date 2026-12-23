#!/usr/bin/env bash
# Respaldo cifrado de los archivos de Supabase Storage. Uso (lo corre .github/workflows/backup.yml):
#   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… BACKUP_PASSPHRASE=… scripts/backupFiles.sh [carpeta-de-salida]
# Deja <carpeta>/storage-AAAA-MM-DD.tar.gpg.000, .001… (partes de 1.9 GB: GitHub no acepta archivos de más de 2 GB).
set -euo pipefail

: "${BACKUP_PASSPHRASE:?Falta BACKUP_PASSPHRASE (la frase con la que se cifra; guárdala en otro lugar: sin ella no se puede restaurar)}"

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-backup}"
PART="$OUT/storage-$(date -u +%Y-%m-%d).tar.gpg"
mkdir -p "$OUT"
trap 'rm -rf "$OUT/storage"' EXIT # nunca se guarda nada sin cifrar

# Si falta algún archivo (código 1) se guarda lo que sí bajó y se avisa al final: es mejor que no tener nada.
STATUS=0
node "$HERE/backupStorage.mjs" "$OUT/storage" || STATUS=$?
if [ ! -f "$OUT/storage/manifest.json" ]; then
  echo "No se pudo leer el Storage: no hay archivos que guardar." >&2
  exit 1
fi

tar -C "$OUT" -cf - storage \
  | gpg --batch --yes --quiet --pinentry-mode loopback --symmetric --cipher-algo AES256 --passphrase "$BACKUP_PASSPHRASE" \
  | split -b "${BACKUP_PART_SIZE:-1900M}" -d -a 3 - "$PART."
exit "$STATUS"
