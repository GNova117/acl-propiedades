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
