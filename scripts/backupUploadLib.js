// Dónde se guarda el respaldo. Los artefactos de un repositorio PÚBLICO los puede bajar cualquiera con cuenta de GitHub, y el respaldo
// trae INE y CURP: aunque vaya cifrado, ahí no se deja. Con el repositorio público va a otro repositorio, privado, como «release».

/**
 * @param {{ isPrivate: boolean, repo?: string, token?: string }} options
 * @returns {{ mode: "artifact" | "repo" | "none", problem: string }}
 */
export function chooseDestination({ isPrivate, repo, token }) {
  if (repo && token) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { mode: "none", problem: "La variable BACKUP_REPO debe ser usuario/repositorio (por ejemplo GNova117/acl-respaldos)." };
    return { mode: "repo", problem: "" };
  }
  if (repo) return { mode: "none", problem: "Falta el secreto BACKUP_REPO_TOKEN (el permiso para guardar en BACKUP_REPO)." };
  if (isPrivate) return { mode: "artifact", problem: "" };
  return {
    mode: "none",
    problem: "Este repositorio es PÚBLICO: cualquiera con cuenta de GitHub podría bajar el respaldo. Crea un repositorio privado y ponlo en BACKUP_REPO con BACKUP_REPO_TOKEN (pasos en docs/respaldos.md).",
  };
}

const TAG = /^respaldo-(\d{4}-\d{2}-\d{2})/;

/** Qué respaldos viejos borrar: los que pasaron de `days`, conservando siempre los `keep` completos más nuevos. */
export function releasesToDelete(releases, { now, days, keep = 4 }) {
  const ours = (releases || []).filter((r) => TAG.test(r.tag_name)).sort((a, b) => b.tag_name.localeCompare(a.tag_name));
  const kept = new Set(ours.filter((r) => !r.draft && !r.tag_name.endsWith("-incompleto")).slice(0, keep));
  return ours
    .filter((r) => !kept.has(r))
    .filter((r) => now - Date.parse(TAG.exec(r.tag_name)[1]) > days * 864e5);
}
