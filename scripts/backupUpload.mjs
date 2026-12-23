// Guarda el respaldo ya cifrado como «release» de un repositorio PRIVADO. Lo usa .github/workflows/backup.yml.
//   node scripts/backupUpload.mjs check            ¿hay un lugar seguro donde guardarlo? (antes de leer ningún dato)
//   node scripts/backupUpload.mjs upload <carpeta> sube los .gpg de la carpeta y borra los respaldos vencidos
// Variables: GITHUB_REPOSITORY, GITHUB_TOKEN (para saber si este repositorio es privado), BACKUP_REPO, BACKUP_REPO_TOKEN, BACKUP_RETENTION_DAYS (60), BACKUP_INCOMPLETE ("true" si
// falló la base o los archivos), GITHUB_RUN_ID, GITHUB_OUTPUT.
import { appendFileSync, openAsBlob, readdirSync } from "node:fs";
import { join } from "node:path";
import { chooseDestination, releasesToDelete } from "./backupUploadLib.js";

const { BACKUP_REPO: repo, BACKUP_REPO_TOKEN: token } = process.env;
const api = process.env.BACKUP_API_URL || "https://api.github.com";
const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "respaldo" };

async function call(path, { method = "GET", body, allow = [] } = {}) {
  const res = await fetch(`${api}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok && !allow.includes(res.status)) throw new Error(`GitHub contestó ${res.status} a ${method} ${path}. Revisa que BACKUP_REPO_TOKEN siga vigente y tenga permiso «Contents: Read and write» en ese repositorio.`);
  return res.status === 204 ? null : { status: res.status, data: await res.json() };
}

async function ensurePrivateRepo() {
  const { data } = await call(`/repos/${repo}`);
  if (data.private !== true) throw new Error("BACKUP_REPO es un repositorio público: debe ser privado.");
  if (data.permissions && !data.permissions.push) throw new Error("BACKUP_REPO_TOKEN solo puede leer BACKUP_REPO: dale «Contents: Read and write».");
}

// Se pregunta a GitHub: en las corridas programadas el evento no siempre lo trae. Si no se puede saber, se toma como público.
async function thisRepoIsPrivate() {
  const res = await fetch(`${api}/repos/${process.env.GITHUB_REPOSITORY}`, { headers: { ...headers, Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } });
  return res.ok && (await res.json()).private === true;
}

async function check() {
  const { mode, problem } = chooseDestination({ isPrivate: await thisRepoIsPrivate(), repo, token });
  if (problem) throw new Error(problem);
  if (mode === "repo") await ensurePrivateRepo();
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `mode=${mode}\n`);
  console.log(mode === "repo" ? "El respaldo se guarda en el repositorio privado." : "El respaldo se guarda como artefacto.");
}

async function upload(dir) {
  await ensurePrivateRepo();
  const files = readdirSync(dir).filter((f) => /\.gpg(\.\d+)?$/.test(f)).sort(); // solo lo cifrado
  if (files.length === 0) throw new Error("No hay ningún archivo cifrado que guardar.");
  // Un repositorio recién creado y vacío no admite releases: se le pone un primer archivo.
  const commits = await call(`/repos/${repo}/commits?per_page=1`, { allow: [409] });
  if (commits.status === 409) {
    const content = Buffer.from("# Respaldos de ACL Propiedades\n\nCada respaldo está en Releases, cifrado. Cómo restaurar: docs/respaldos.md del repositorio del sitio.\n").toString("base64");
    await call(`/repos/${repo}/contents/README.md`, { method: "PUT", body: { message: "Repositorio de respaldos", content } });
  }
  const tag = `respaldo-${new Date().toISOString().slice(0, 10)}-${process.env.GITHUB_RUN_ID || Date.now()}-${process.env.GITHUB_RUN_ATTEMPT || 1}${process.env.BACKUP_INCOMPLETE === "true" ? "-incompleto" : ""}`;
  // En borrador hasta que esté todo arriba: un respaldo a medias nunca se ve como bueno.
  const { data: release } = await call(`/repos/${repo}/releases`, { method: "POST", body: { tag_name: tag, name: tag, draft: true } });
  const target = release.upload_url.replace(/\{.*$/, "");
  for (const file of files) {
    const body = await openAsBlob(join(dir, file)); // se lee del disco mientras se sube, no cabe entero en memoria
    const { size } = body;
    const res = await fetch(`${target}?name=${encodeURIComponent(file)}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/octet-stream" },
      body,
    });
    if (!res.ok) throw new Error(`No se pudo guardar ${file}: GitHub contestó ${res.status}.`);
    const asset = await res.json();
    if (asset.size !== size) throw new Error(`${file} llegó incompleto.`);
    console.log(`Guardado: ${file} (${(size / 1024 ** 2).toFixed(1)} MB)`);
  }
  await call(`/repos/${repo}/releases/${release.id}`, { method: "PATCH", body: { draft: false } });

  const { data: releases } = await call(`/repos/${repo}/releases?per_page=100`);
  const days = Number(process.env.BACKUP_RETENTION_DAYS) || 60;
  for (const old of releasesToDelete(releases, { now: Date.now(), days })) {
    await call(`/repos/${repo}/releases/${old.id}`, { method: "DELETE" });
    await call(`/repos/${repo}/git/refs/tags/${old.tag_name}`, { method: "DELETE", allow: [404, 422] });
    console.log(`Borrado por antigüedad: ${old.tag_name}`);
  }
}

try {
  if (process.argv[2] === "check") await check();
  else await upload(process.argv[3] || "backup");
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
