// 1190 y 1191: proteger el respaldo de datos con una contraseña y poder revisar qué trae sin restaurarlo.
// Cifrado del navegador (AES-GCM con llave derivada por PBKDF2). Sin la contraseña no hay forma de abrirlo.

const ITERATIONS = 250000;

const toBase64 = (bytes) => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(password, salt, iterations) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encryptBackup(json, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(json)));
  return JSON.stringify({ app: "ACL Propiedades", encrypted: "AES-GCM", iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(data) });
}

// Devuelve { created_at, counts, rows, errors }. Lanza con `code`: "not_backup", "need_password" o "bad_password".
export async function inspectBackup(text, password = "") {
  const fail = (code) => Object.assign(new Error(code), { code });
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw fail("not_backup");
  }
  if (parsed?.encrypted) {
    if (!password) throw fail("need_password");
    try {
      const key = await deriveKey(password, fromBase64(parsed.salt), parsed.iterations);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(parsed.iv) }, key, fromBase64(parsed.data));
      parsed = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      throw fail("bad_password");
    }
  }
  if (!parsed?.tables || !parsed?.meta) throw fail("not_backup");
  const counts = Object.fromEntries(Object.entries(parsed.tables).map(([name, rows]) => [name, Array.isArray(rows) ? rows.length : 1]));
  return { created_at: parsed.meta.created_at, counts, rows: Object.values(counts).reduce((a, b) => a + b, 0), errors: Object.keys(parsed.meta.errors || {}) };
}
