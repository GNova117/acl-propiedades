#!/usr/bin/env bash
# Aviso en Issues de que un trabajo automático falló («failed») o ya volvió a funcionar («ok»). Un solo aviso abierto a la vez.
# Sin más datos es el del respaldo; la publicación (publicar.yml) manda su propio NOTICE_TITLE y NOTICE_BODY.
# El repositorio puede ser público: aquí no va ningún dato, solo la liga a la corrida.
set -euo pipefail

TITLE="${NOTICE_TITLE:-El respaldo automático está fallando}"
NUMBER="$(gh issue list --state open --search "\"$TITLE\" in:title" --json number,title --jq "map(select(.title == \"$TITLE\"))[0].number // empty")"

if [ "$1" = "failed" ]; then
  BODY="${NOTICE_BODY:-El trabajo **Respaldo** falló: $RUN_URL

Mientras no se corrija, no hay copia nueva de la base ni de los archivos. En la corrida, el paso en rojo dice qué falta; los pasos para arreglarlo están en \`docs/respaldos.md\`. Este aviso se cierra solo cuando el respaldo vuelva a salir bien.}"
  if [ -n "$NUMBER" ]; then
    gh issue comment "$NUMBER" --body "Volvió a fallar: $RUN_URL"
  else
    gh issue create --title "$TITLE" --body "$BODY" --assignee "${GITHUB_REPOSITORY_OWNER:-}" || gh issue create --title "$TITLE" --body "$BODY"
  fi
elif [ -n "$NUMBER" ]; then
  gh issue close "$NUMBER" --comment "Ya salió bien: $RUN_URL"
fi
