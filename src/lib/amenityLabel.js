// 172: el nombre de una amenidad en el idioma de quien navega. El nombre en español es el de la base (`label`). En inglés: el nombre en
// inglés que capturó el equipo (`label_en`), o —para las amenidades de fábrica— la traducción del sitio (`amenityNames.<key>`), o el de la base.
// `t` y `language` vienen de useTranslation (i18n.language).
export function amenityLabel(t, language, amenity) {
  if (!amenity) return "";
  if (!String(language || "").startsWith("en")) return amenity.label;
  const own = String(amenity.label_en ?? "").trim();
  if (own) return own;
  const key = `amenityNames.${amenity.key}`;
  const translated = amenity.key ? t(key) : key;
  return translated !== key ? translated : amenity.label;
}

const plain = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

// 715: los desarrollos guardan sus amenidades como texto en español. Se busca en el catálogo (o entre las sugerencias del
// panel) para mostrarlas en inglés; lo que no esté ahí se deja como se escribió.
export function developmentAmenityLabel(t, language, text, catalog = []) {
  if (!String(language || "").startsWith("en")) return text;
  const found = catalog.find((amenity) => plain(amenity.label) === plain(text));
  if (found) return amenityLabel(t, language, found);
  const key = `developmentAmenities.${plain(text).replace(/[^a-z0-9]+/g, "_")}`;
  const translated = t(key);
  return translated !== key ? translated : text;
}
