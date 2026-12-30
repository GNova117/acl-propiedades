// Aplica las migraciones de supabase/migrations/ a una base de datos, llevando la cuenta de las que ya se aplicaron en
// supabase_migrations.schema_migrations (la misma tabla que usa la CLI de Supabase). Necesita `psql` y la conexión: DATABASE_URL
// (en Supabase: Project Settings → Database → Connection string, la «Session pooler» o la directa) o las variables PGHOST, PGUSER…
//
//   node scripts/migrate.mjs status                     qué está aplicado y qué falta (solo lee); de lo que falta, dice si parece que ya
//                                                       se corrió a mano (si las tablas, columnas y funciones que crea ya existen)
//   node scripts/migrate.mjs up [--to 0100] [--dry-run] aplica lo pendiente, en orden, cada una en su transacción
//   node scripts/migrate.mjs up --automatico            igual, pero se detiene si no se sabe qué tiene la base (publicar.yml)
//   node scripts/migrate.mjs baseline --through 0114    marca como aplicadas (SIN ejecutarlas) las migraciones hasta esa
//                                                       versión: para una base que ya las tiene porque se corrieron a mano
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { automaticProblem, nameConflicts, parseMigrationFileName, planBaseline, planMigrations, probePending, safeDbError } from "./schemaMigrations.js";

const DIR = new URL("../supabase/migrations/", import.meta.url);
const files = readdirSync(DIR).filter((f) => parseMigrationFileName(f)).sort();
const [command = "status", ...rest] = process.argv.slice(2);
const option = (name) => {
  const i = rest.indexOf(name);
  return i === -1 ? undefined : rest[i + 1];
};
const fail = (message, code = 1) => {
  console.error(message);
  process.exit(code);
};

const url = process.env.DATABASE_URL;
if (!url && !process.env.PGHOST) fail("Falta DATABASE_URL (la cadena de conexión de la base).", 2);

function psql(args, { capture = false } = {}) {
  const run = spawnSync("psql", [...(url ? [url] : []), "-v", "ON_ERROR_STOP=1", "-q", "-X", ...args], { encoding: "utf8" });
  if (run.error) fail(`No se pudo ejecutar psql: ${run.error.code || "error"}`);
  if (run.status !== 0) {
    const detail = run.stderr || run.stdout;
    fail(process.env.GITHUB_ACTIONS ? safeDbError(detail) : detail);
  }
  return capture ? run.stdout : "";
}

const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const TABLE = "supabase_migrations.schema_migrations";

const OBJECTS = `
  select 'tabla ' || table_name from information_schema.tables where table_schema = 'public'
  union all select 'columna ' || table_name || '.' || column_name from information_schema.columns where table_schema = 'public'
  union all select distinct 'función ' || proname from pg_proc where pronamespace = 'public'::regnamespace`;

const createTable = () => psql(["-c", `create schema if not exists supabase_migrations; create table if not exists ${TABLE} (version text primary key, statements text[], name text);`]);

function readApplied() {
  const exists = psql(["-At", "-c", `select to_regclass('${TABLE}') is not null`], { capture: true }).trim() === "t";
  if (!exists) return [];
  return psql(["-At", "-F", "\t", "-c", `select version, coalesce(name, '') from ${TABLE} order by version`], { capture: true })
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      const [version, name = ""] = l.split("\t");
      return { version: version.trim(), name: name.trim() };
    });
}

function plan(applied, options) {
  const conflicts = nameConflicts(files, rows);
  if (conflicts.length) {
    fail(
      `El mismo número es una migración distinta en la base y en el repositorio:\n${conflicts.map((c) => `  ${c.version}: en la base «${c.inDatabase}», aquí «${c.inRepository}»`).join("\n")}\nHay que cambiar el número de la de aquí al siguiente libre.`,
    );
  }
  try {
    return planMigrations(files, applied, options);
  } catch (err) {
    return fail(err.message);
  }
}

if (!["status", "up", "baseline"].includes(command)) fail(`Comando desconocido: ${command}. Usa status, up o baseline.`, 2);

const rows = readApplied();
const applied = rows.map((r) => r.version);

if (command === "status") {
  const done = new Set(applied);
  const missing = files.map((file) => ({ file, version: parseMigrationFileName(file).version })).filter((m) => !done.has(m.version));
  const existing = missing.length ? psql(["-At", "-c", OBJECTS], { capture: true }).split("\n") : [];
  const probe = probePending(missing.map((m) => ({ ...m, sql: readFileSync(new URL(m.file, DIR), "utf8") })), existing);
  for (const m of probe) {
    const note = m.missing.length ? `NO está en la base (falta ${m.missing.slice(0, 3).join(", ")}${m.missing.length > 3 ? "…" : ""})` : m.unknown ? "no se puede saber si ya se corrió" : "parece ya corrida: lo que crea ya existe";
    console.log(`· ${m.file} — ${note}`);
  }
  console.log(`\n${files.length - missing.length} anotadas como aplicadas, ${missing.length} sin anotar.`);
  plan(applied); // avisa de huecos y de números repetidos
} else if (command === "up") {
  const pending = plan(applied, { to: option("--to") });
  const problem = rest.includes("--automatico") ? automaticProblem(applied, pending) : "";
  if (problem) fail(problem);
  if (pending.length === 0) {
    console.log("Nada pendiente.");
  } else if (rest.includes("--dry-run")) {
    console.log(`Se aplicarían ${pending.length}:\n${pending.map((m) => `  ${m.file}`).join("\n")}`);
  } else {
    createTable();
    for (const m of pending) {
      process.stdout.write(`Aplicando ${m.file}… `);
      psql(["--single-transaction", "-f", new URL(m.file, DIR).pathname, "-c", `insert into ${TABLE} (version, name) values (${quote(m.version)}, ${quote(m.name)})`]);
      console.log("ok");
    }
  }
} else {
  const through = option("--through");
  if (!through) fail("Indica hasta qué versión: baseline --through 0114", 2);
  let toMark;
  try {
    toMark = planBaseline(files, applied, through);
  } catch (err) {
    fail(err.message, 2);
  }
  createTable();
  for (const m of toMark) psql(["-c", `insert into ${TABLE} (version, name) values (${quote(m.version)}, ${quote(m.name)}) on conflict do nothing`]);
  console.log(`${toMark.length} migraciones marcadas como aplicadas (sin ejecutarlas).`);
}
