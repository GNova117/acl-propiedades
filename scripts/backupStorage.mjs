// Respalda los archivos de Supabase Storage (fotos, INE, PDFs…) a una carpeta local. Uso:
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backupStorage.mjs [carpeta-de-salida]
// Opcionales: BACKUP_BUCKETS (lista separada por comas; por omisión todos los del proyecto), BACKUP_MAX_GB (tope total, 2 por omisión).
// La llave de servicio lee TODO el Storage: úsala solo en el servidor de respaldos (secreto de GitHub), nunca en el navegador.
import { mkdirSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { bucketNames, listBucketFiles, planDownloads, safeRelativePath } from "./storageBackupLib.js";

process.on("uncaughtException", (err) => {
  console.error(err.message); // en una línea: es lo que se lee en el registro del trabajo
  process.exit(1);
});

const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) {
  console.error("Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}
const out = process.argv[2] || "backup/storage";
const maxBytes = Math.round(Number(process.env.BACKUP_MAX_GB || 2) * 1024 ** 3);
const headers = { Authorization: `Bearer ${key}`, apikey: key };

async function allBuckets() {
  const res = await fetch(`${base}/storage/v1/bucket`, { headers });
  if (!res.ok) throw new Error(`Supabase rechazó la lista de buckets (HTTP ${res.status}): revisa SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.`);
  return bucketNames(await res.json());
}
const chosenBuckets = (process.env.BACKUP_BUCKETS || "").split(",").map((b) => b.trim()).filter(Boolean);
const buckets = chosenBuckets.length ? chosenBuckets : await allBuckets();

const listPageFor = (bucket) => async (prefix, offset) => {
  const res = await fetch(`${base}/storage/v1/object/list/${bucket}`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: "name", order: "asc" } }),
  });
  if (res.status === 404) return []; // el bucket no existe en este proyecto
  if (!res.ok) throw new Error(`No se pudo listar ${bucket}/${prefix}: HTTP ${res.status}`);
  return res.json();
};

// Un tropiezo de red en un archivo entre miles no debe tirar el respaldo de la semana.
async function fetchWithRetry(url, options, tries = 3) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, options);
      if (res.status < 500 || attempt >= tries) return res;
    } catch (err) {
      if (attempt >= tries) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
  }
}

const manifest = { startedAt: new Date().toISOString(), buckets: {} };
let remaining = maxBytes;
let failures = 0;

for (const bucket of buckets) {
  const files = await listBucketFiles(listPageFor(bucket));
  const { chosen, skipped, bytes } = planDownloads(files, remaining);
  remaining -= bytes;
  const entry = { files: files.length, downloaded: 0, bytes: 0, skippedForSize: skipped.length, failed: [] };
  for (const file of chosen) {
    try {
      const res = await fetchWithRetry(`${base}/storage/v1/object/${bucket}/${file.path.split("/").map(encodeURIComponent).join("/")}`, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const target = join(out, bucket, safeRelativePath(file.path));
      mkdirSync(dirname(target), { recursive: true });
      await pipeline(Readable.fromWeb(res.body), createWriteStream(target));
      entry.downloaded += 1;
      entry.bytes += file.size;
    } catch (err) {
      failures += 1;
      entry.failed.push({ path: file.path, error: String(err.message || err) });
    }
  }
  manifest.buckets[bucket] = entry;
  console.log(`${bucket}: ${entry.downloaded}/${files.length} archivos, ${(entry.bytes / 1024 ** 2).toFixed(1)} MB${skipped.length ? `, ${skipped.length} omitidos por el tope` : ""}${entry.failed.length ? `, ${entry.failed.length} con error` : ""}`);
}

mkdirSync(out, { recursive: true });
manifest.finishedAt = new Date().toISOString();
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
const skippedAny = Object.values(manifest.buckets).some((b) => b.skippedForSize > 0);
if (failures > 0 || skippedAny) {
  console.error(`\nRespaldo INCOMPLETO: ${failures} archivo(s) con error${skippedAny ? " y archivos omitidos por el tope de tamaño (sube BACKUP_MAX_GB)" : ""}. Ver manifest.json.`);
  process.exit(1);
}
