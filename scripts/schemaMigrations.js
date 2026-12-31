// supabase/schema.sql nació como UN archivo que se pega en el SQL Editor; con el tiempo llegó a 8,000+ líneas y 110+ bloques.
// Ahora cada bloque es una migración (supabase/migrations/NNNN_titulo.sql, en orden) y schema.sql se GENERA uniéndolas
// (`npm run schema:build`), así el flujo de siempre (pegar el archivo completo) sigue sirviendo y lo nuevo se puede aplicar
// por migraciones sin repetir lo ya hecho (scripts/migrate.mjs). Esta parte es pura: partir, nombrar y volver a unir.
const RULE = "-- ───";

const isRule = (line) => line.startsWith(RULE);

// Un encabezado de bloque es: línea de ───, una o más líneas de comentario, otra línea de ───.
function headerStarts(lines) {
  const rules = lines.flatMap((line, i) => (isRule(line) ? [i] : []));
  const starts = [];
  for (let k = 0; k < rules.length; ) {
    const open = rules[k];
    const close = rules[k + 1];
    const between = close === undefined ? [] : lines.slice(open + 1, close);
    if (between.length > 0 && between.every((l) => l.startsWith("--"))) {
      starts.push(open);
      k += 2;
    } else {
      k += 1;
    }
  }
  return starts;
}

export function slugify(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ") // quita «(2026-11-18)» y aclaraciones entre paréntesis
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60)
    .replace(/_+$/g, "");
}

// Parte schema.sql en bloques. → [{ title, sql }] ; unirlos (join("")) devuelve el archivo EXACTO.
export function splitSchema(text) {
  const lines = String(text).split("\n");
  const starts = headerStarts(lines);
  const bounds = [0, ...starts.filter((s) => s > 0)];
  const chunks = bounds.map((from, i) => {
    const to = i + 1 < bounds.length ? bounds[i + 1] : lines.length;
    const body = lines.slice(from, to).join("\n");
    return i + 1 < bounds.length ? `${body}\n` : body;
  });
  return chunks.map((sql, i) => {
    const sqlLines = sql.split("\n");
    const titleLine = i === 0 ? sqlLines.find((l) => l.startsWith("--")) : sqlLines.slice(1).find((l) => l.startsWith("--"));
    const title = (titleLine || "").replace(/^--\s*/, "").trim() || `bloque ${i + 1}`;
    return { title: i === 0 ? "Esquema base" : title, sql };
  });
}

export const migrationFileName = (index, title) => `${String(index + 1).padStart(4, "0")}_${slugify(title) || "bloque"}.sql`;

// «0007_listado_y_ficha.sql» → { version: "0007", name: "listado_y_ficha" } (o null si no es una migración)
export function parseMigrationFileName(file) {
  const match = /^(\d{4,})_([a-z0-9_]+)\.sql$/.exec(String(file));
  return match ? { version: match[1], name: match[2] } : null;
}

// ¿El bloque dice ser re-ejecutable? (los de la primera época no lo eran: ver README de migraciones)
export const claimsReexecutable = (sql) => /re-ejecutable/i.test(sql);

// Qué migraciones faltan por aplicar. `files`: nombres de archivo; `applied`: versiones ya aplicadas; `to`: versión tope (opcional).
// Falla si lo aplicado no es un prefijo del orden (una migración intermedia sin aplicar), porque aplicar fuera de orden en un
// esquema que se construye por capas puede dejarlo a medias.
const parseAll = (files) => files.map((file) => ({ file, ...parseMigrationFileName(file) })).filter((m) => m.version).sort((a, b) => a.version.localeCompare(b.version));

export function planMigrations(files, applied, { to } = {}) {
  const all = parseAll(files);
  const done = new Set(applied);
  const firstPending = all.findIndex((m) => !done.has(m.version));
  const gap = firstPending === -1 ? [] : all.slice(firstPending + 1).filter((m) => done.has(m.version));
  if (gap.length) {
    throw new Error(`Hay migraciones aplicadas después de una pendiente (${all[firstPending].version}): ${gap.map((m) => m.version).join(", ")}. Revisa el orden antes de seguir.`);
  }
  const unknown = [...done].filter((version) => !all.some((m) => m.version === version));
  if (unknown.length) throw new Error(`La base tiene migraciones que no existen en el repositorio: ${unknown.join(", ")}.`);
  const pending = firstPending === -1 ? [] : all.slice(firstPending);
  return to ? pending.filter((m) => m.version <= to) : pending;
}

// Las que hay que anotar al «marcar como aplicadas hasta»: todas las que falten hasta ese número, aunque haya huecos (justo para eso se usa).
export function planBaseline(files, applied, through) {
  const all = parseAll(files);
  if (!all.some((m) => m.version === through)) throw new Error(`No hay ninguna migración ${through} en el repositorio.`);
  const done = new Set(applied);
  return all.filter((m) => m.version <= through && !done.has(m.version));
}

// Dos ramas pueden usar el mismo número para cosas distintas. Si una ya se corrió a mano en la base, la otra parecería «ya aplicada» y
// se saltaría sin avisar: por eso se compara también el nombre. `rows`: [{ version, name }] de la base (sin nombre no se compara).
export function nameConflicts(files, rows) {
  const byVersion = new Map(parseAll(files).map((m) => [m.version, m.name]));
  return rows.filter((r) => r.name && byVersion.has(r.version) && byVersion.get(r.version) !== r.name).map((r) => ({ version: r.version, inDatabase: r.name, inRepository: byVersion.get(r.version) }));
}

// Freno de la publicación automática: una base de la que no se sabe qué tiene no se toca. Devuelve el motivo, o "" si se puede.
export const MAX_AUTOMATIC = 15;
export function automaticProblem(applied, pending, { max = MAX_AUTOMATIC } = {}) {
  if (pending.length === 0) return "";
  if (applied.length === 0) return "La base no tiene anotada ninguna migración. Si ya se corrió SQL a mano, primero hay que marcar hasta cuál (opción «marcar»).";
  if (pending.length > max) return `Faltan ${pending.length} migraciones, demasiadas para aplicarlas solas (máximo ${max}). Revisa la lista: lo que ya se corrió a mano hay que marcarlo primero (opción «marcar»).`;
  return "";
}

// El repositorio es público y sus registros también: Postgres pone datos de las filas en DETAIL, CONTEXT y en la línea citada.
export function safeDbError(text) {
  const lines = String(text || "").split("\n");
  const kept = lines.filter((l) => /(ERROR|FATAL|HINT|error):/.test(l) && !/^\s*(DETAIL|CONTEXT):/.test(l));
  return (kept.join("\n") || "Error de la base (sin detalle).").replace(/postgres(ql)?:\/\/\S+/gi, "<conexión>");
}

// Qué tablas, columnas y funciones crea una migración: sirve para adivinar si ya se corrió a mano en una base que no lo anotó.
export function createdObjects(sql) {
  const code = String(sql).replace(/^\s*--.*$/gm, "").toLowerCase();
  const found = [];
  for (const m of code.matchAll(/create table (?:if not exists )?(?:public\.)?(\w+)\s*\(/g)) found.push(`tabla ${m[1]}`);
  for (const m of code.matchAll(/alter table (?:if exists )?(?:only )?(?:public\.)?(\w+)\s([^;]*)/g)) {
    for (const c of m[2].matchAll(/add column (?:if not exists )?(\w+)/g)) found.push(`columna ${m[1]}.${c[1]}`);
  }
  for (const m of code.matchAll(/create (?:or replace )?function (?:public\.)?(\w+)\s*\(/g)) found.push(`función ${m[1]}`);
  return [...new Set(found)];
}

// → [{ version, missing: [...], unknown }] de las pendientes. `missing` con algo: seguro que NO se ha corrido completa. Vacío: lo que crea ya
// existe (probablemente sí se corrió). `unknown`: no crea nada que se pueda buscar.
export function probePending(pending, existing) {
  const have = new Set(existing);
  return pending.map(({ version, file, sql }) => {
    const objects = createdObjects(sql);
    return { version, file, missing: objects.filter((o) => !have.has(o)), unknown: objects.length === 0 };
  });
}
