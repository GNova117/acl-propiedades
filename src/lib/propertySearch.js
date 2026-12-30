// Búsqueda por texto libre del listado público ("casa con alberca Senderos").
// Cada palabra debe aparecer en el título, la descripción, la zona, la
// dirección o el código; todas las palabras a la vez (Y), en cualquier orden.
//
// Los acentos no pueden estorbar: quien escribe "torreon" debe encontrar
// "Torreón". En modo demo se compara sin acentos de ambos lados. En Supabase
// (`ilike` distingue acentos) cada palabra se manda también con una vocal
// acentuada a la vez (torreón, torréon…), que cubre el español de a diario sin
// necesitar una extensión de Postgres ni correr SQL nuevo.
//
// 511: «casa con alberca» daba 0 resultados aunque hubiera una casa con alberca: las palabras de relleno («con», «de», «en»…)
// tenían que aparecer tal cual, y ni el tipo ni las amenidades se buscaban. Ahora esas palabras se ignoran, el plural cuenta
// como singular («casas» → casa), y cada palabra también puede coincidir con el tipo («depa», «nave»), con una amenidad
// («alberca», «mascotas», «jardín») o con la operación («renta», «venta»).

export const SEARCH_COLUMNS = ["title", "description", "zone", "address", "code"];
export const SEARCH_MAX_TOKENS = 4;
export const SEARCH_MAX_TOKEN_LENGTH = 30;
const MAX_VARIANTS = 10;

const ACCENTED = { a: "á", e: "é", i: "í", o: "ó", u: "ú", n: "ñ" };

// Palabras que no dicen qué se busca. No va «sin»: «sin alberca» no debe volverse «alberca».
export const SEARCH_STOPWORDS = new Set([
  "con", "de", "del", "la", "las", "el", "los", "en", "para", "por", "un", "una", "unos", "unas", "que", "al", "cerca",
  "with", "and", "the", "in", "of", "for", "near",
]);

// Otras formas de nombrar un tipo (las claves de tipo se buscan además por su propio texto: «casa», «depa», «nave»…).
const TYPE_SYNONYMS = { depto: "departamento", deptos: "departamento", lote: "terreno" };

// Palabras que apuntan a una amenidad (por su clave). La palabra misma también se prueba como clave («alberca», «bodega»).
const AMENITY_SYNONYMS = {
  piscina: "alberca",
  mascota: "acepta_mascotas",
  acepta: "acepta_mascotas",
  perro: "acepta_mascotas",
  seguridad: "seguridad_24h",
  vigilancia: "seguridad_24h",
  jardin: "area_comun",
  comun: "area_comun",
  amueblada: "amueblado",
  mueble: "amueblado",
  clima: "aire_acondicionado",
  aire: "aire_acondicionado",
  acondicionado: "aire_acondicionado",
  minisplit: "aire_acondicionado",
  techado: "estacionamiento_techado",
};

const OPERATION_WORDS = { renta: "renta", alquiler: "renta", venta: "venta" };

export function stripAccents(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// 629 / 809: patrón (expresión regular de Postgres, sin distinguir mayúsculas) que encuentra un texto con o sin acentos:
// «Torreon» encuentra «Torreón» y «Gómez» encuentra «Gomez».
const ACCENT_CLASSES = { a: "[aáàä]", e: "[eéèë]", i: "[iíìï]", o: "[oóòö]", u: "[uúùü]", n: "[nñ]" };
export function accentPattern(text) {
  return stripAccents(text)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[aeioun]/g, (c) => ACCENT_CLASSES[c]);
}

// Palabras de la búsqueda, ya limpias de lo que rompería un filtro de
// PostgREST (, ( ) { } : " \) o actuaría de comodín (% * _), y sin las de relleno.
export function searchTokens(query) {
  return String(query ?? "")
    .replace(/[,(){}:"'\\%*_]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim().slice(0, SEARCH_MAX_TOKEN_LENGTH))
    .filter((token) => token.length >= 2 && !SEARCH_STOPWORDS.has(stripAccents(token)))
    .slice(0, SEARCH_MAX_TOKENS);
}

// Plural a singular, lo justo para que «casas», «naves» o «jardines» encuentren «Casa», «Nave», «Jardín». Solo se quita «es»
// tras l, n o d (jardines, locales, ciudades); en lo demás, solo la «s» (torres → torre, no «torr», que encontraría Torreón).
export function searchStem(token) {
  const word = String(token ?? "");
  if (/[0-9-]/.test(word)) return word;
  const plain = stripAccents(word);
  if (/[lnd]es$/.test(plain) && plain.length - 2 >= 4) return word.slice(0, -2);
  if (plain.endsWith("s") && plain.length - 1 >= 4) return word.slice(0, -1);
  return word;
}

// La palabra tal cual, sin acentos y con UNA vocal (o la n) acentuada en cada
// posición posible, sin repetir.
export function accentVariants(token) {
  const lower = String(token).toLowerCase();
  const plain = stripAccents(lower);
  const variants = new Set([lower, plain]);
  for (let i = 0; i < plain.length && variants.size < MAX_VARIANTS; i += 1) {
    const accented = ACCENTED[plain[i]];
    if (accented) variants.add(plain.slice(0, i) + accented + plain.slice(i + 1));
  }
  return [...variants].slice(0, MAX_VARIANTS);
}

// Lo que una palabra puede significar además del texto: tipo, amenidad u operación. Todo en minúsculas y sin acentos.
export function searchMeanings(token) {
  const plain = stripAccents(searchStem(token));
  const amenityKeys = new Set([plain]);
  if (AMENITY_SYNONYMS[plain]) amenityKeys.add(AMENITY_SYNONYMS[plain]);
  return {
    plain,
    types: TYPE_SYNONYMS[plain] ? [TYPE_SYNONYMS[plain]] : [],
    amenities: [...amenityKeys].filter((key) => /^[a-z0-9_]+$/.test(key)),
    operation: OPERATION_WORDS[plain] || null,
  };
}

// Un filtro `or` de PostgREST por palabra (varios `.or()` seguidos se
// combinan con Y): la palabra, en cualquiera de sus variantes, en cualquiera
// de las columnas; o el tipo, una amenidad o la operación que nombra.
export function supabaseSearchFilters(query) {
  return searchTokens(query).map((token) => {
    const { plain, types, amenities, operation } = searchMeanings(token);
    return [
      ...accentVariants(searchStem(token)).flatMap((variant) => SEARCH_COLUMNS.map((column) => `${column}.ilike.%${variant}%`)),
      `type.ilike.%${plain}%`,
      ...types.map((type) => `type.eq.${type}`),
      ...amenities.map((key) => `amenities.cs.{${key}}`),
      ...(operation ? [`operation_type.eq.${operation}`] : []),
    ].join(",");
  });
}

// Espejo en modo demo: sin acentos ni mayúsculas, todas las palabras.
export function matchesSearch(property, query) {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return true;
  const haystack = stripAccents(SEARCH_COLUMNS.map((column) => property[column] ?? "").join(" \n "));
  const type = stripAccents(property.type);
  const amenities = (property.amenities || []).map(stripAccents);
  return tokens.every((token) => {
    const { plain, types, amenities: keys, operation } = searchMeanings(token);
    return (
      haystack.includes(plain) ||
      type.includes(plain) ||
      types.includes(type) ||
      keys.some((key) => amenities.includes(key)) ||
      (operation != null && (property.operation_type || "venta") === operation)
    );
  });
}

// Zona del mapa ("buscar en esta zona"): { south, west, north, east }.
export function isValidBounds(bounds) {
  if (!bounds) return false;
  const { south, west, north, east } = bounds;
  return [south, west, north, east].every(Number.isFinite) && south < north && west < east;
}

export function matchesBounds(property, bounds) {
  if (!isValidBounds(bounds)) return true;
  const lat = Number(property.lat);
  const lng = Number(property.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east;
}

const round5 = (n) => Math.round(n * 1e5) / 1e5;

// En la dirección del navegador: "sur,oeste,norte,este".
export function boundsToParam(bounds) {
  if (!isValidBounds(bounds)) return "";
  return [bounds.south, bounds.west, bounds.north, bounds.east].map(round5).join(",");
}

export function boundsFromParam(param) {
  if (!param) return null;
  const parts = String(param).split(",").map(Number);
  if (parts.length !== 4) return null;
  const [south, west, north, east] = parts;
  const bounds = { south, west, north, east };
  return isValidBounds(bounds) ? bounds : null;
}
