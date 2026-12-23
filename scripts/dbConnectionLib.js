// Parte pura de la conexión del respaldo (scripts/backupDb.sh): separa la cadena de conexión en las variables que lee pg_dump y
// explica en español por qué no sirve. Nada de aquí devuelve ni escribe la contraseña en un mensaje.

// La contraseña va «golosa» (hasta la última @): Supabase la da sin codificar y con @ # / ? la cadena ya no es una URL válida.
const PATTERN = /^postgres(?:ql)?:\/\/([^:@/]+)(?::(.*))?@([^@/:?]+)(?::(\d+))?(?:\/([^?]*))?(?:\?(.*))?$/s;

// %40 → @, solo si TODOS los % son códigos válidos; si no, la contraseña venía tal cual.
function decodePassword(raw) {
  if (!raw.includes("%") || /%(?![0-9a-f]{2})/i.test(raw)) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * @param {string | undefined} url cadena de conexión (secreto SUPABASE_DB_URL)
 * @param {string | undefined} separatePassword contraseña aparte y tal cual (secreto SUPABASE_DB_PASSWORD); si está, manda
 * @returns {{ env: Record<string, string>, problem: null } | { env: null, problem: string }}
 */
export function parseConnection(url, separatePassword) {
  const fail = (problem) => ({ env: null, problem });
  const text = String(url || "").trim().replace(/^(["'])(.*)\1$/s, "$2");
  if (!text) return fail("Falta el secreto SUPABASE_DB_URL (la cadena de conexión «Session pooler»).");
  const match = PATTERN.exec(text);
  if (!match) return fail("SUPABASE_DB_URL no es una cadena de conexión de PostgreSQL (debe empezar con postgresql://).");
  const [, user, inline = "", host, port = "5432", database, query = ""] = match;
  const password = separatePassword?.trim() || decodePassword(inline);
  if (!password || /^\[?YOUR[-_ ]?PASSWORD\]?$/i.test(password)) {
    return fail("Falta la contraseña de la base: SUPABASE_DB_URL todavía trae [YOUR-PASSWORD] o está vacía. Ponla en el secreto SUPABASE_DB_PASSWORD.");
  }
  if (/^db\..+\.supabase\.co$/.test(host)) {
    return fail("SUPABASE_DB_URL usa la conexión directa (db.….supabase.co), que GitHub no alcanza. Copia la de «Session pooler».");
  }
  const pooler = /\.pooler\.supabase\.com$/.test(host);
  if (pooler && port === "6543") return fail("SUPABASE_DB_URL usa «Transaction pooler» (puerto 6543), que no sirve para respaldar. Copia la de «Session pooler» (puerto 5432).");
  if (pooler && !decodeURIComponent(user).includes(".")) return fail("Al usuario de SUPABASE_DB_URL le falta el proyecto (debe ser postgres.<id del proyecto>). Copia la cadena «Session pooler» completa.");
  const sslmode = new URLSearchParams(query).get("sslmode") || (pooler ? "require" : "");
  return {
    problem: null,
    env: {
      PGHOST: host,
      PGPORT: port,
      PGUSER: decodeURIComponent(user),
      PGPASSWORD: password,
      PGDATABASE: database || "postgres",
      ...(sslmode ? { PGSSLMODE: sslmode } : {}),
    },
  };
}

/** Las variables como `export` para `eval` en bash, con las comillas protegidas. */
export const toShellExports = (env) =>
  Object.entries(env)
    .map(([name, value]) => `export ${name}='${String(value).replaceAll("'", `'\\''`)}'`)
    .join("\n");

/** Qué hacer según lo que contestó pg_dump. "" si no se reconoce (queda el error original en el registro). */
export function explainDumpError(stderr) {
  const text = String(stderr || "");
  if (/password authentication failed/i.test(text)) {
    return "La base rechazó la contraseña. En Supabase → Project Settings → Database → «Reset database password» genera una nueva y guárdala en GitHub, en el secreto SUPABASE_DB_PASSWORD.";
  }
  if (/tenant or user not found/i.test(text)) return "Supabase no reconoce el proyecto o la región de SUPABASE_DB_URL. Copia otra vez la cadena «Session pooler».";
  if (/network is unreachable|could not translate host name|timeout expired|connection refused/i.test(text)) return "No se pudo llegar a la base. Revisa que SUPABASE_DB_URL sea la de «Session pooler» y que el proyecto de Supabase no esté pausado.";
  if (/server version mismatch/i.test(text)) return "La base es de una versión de PostgreSQL más nueva que el pg_dump del trabajo: sube la versión en .github/workflows/backup.yml.";
  if (/permission denied/i.test(text)) return "El usuario de SUPABASE_DB_URL no puede leer todas las tablas: usa el usuario postgres del proyecto.";
  return "";
}
