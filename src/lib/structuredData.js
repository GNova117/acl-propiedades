// Datos estructurados (vocabulario schema.org, en JSON-LD) para Google: la inmobiliaria como negocio local y las
// preguntas frecuentes de una ficha. Funciones puras; Seo.jsx los pone en la página.
import { OFFICE } from "./office.js";
import { normalizeOperation } from "./operationType.js";
import { OFFICE_DAYS, OFFICE_SHIFTS } from "./officeHours.js";

// Con getters: los datos de la oficina se pueden cambiar desde el panel (456) y esto siempre lee los vigentes.
export const BUSINESS = {
  get name() { return OFFICE.name; },
  get phone() { return `+52 ${OFFICE.phoneDisplay}`; },
  get email() { return OFFICE.email; },
  get streetAddress() { return OFFICE.streetAddress; },
  get postalCode() { return OFFICE.postalCode; },
  get city() { return OFFICE.city; },
  get region() { return OFFICE.region; },
  get country() { return OFFICE.country; },
  get areaServed() { return OFFICE.areaServed; },
  get sameAs() { return OFFICE.facebook ? [OFFICE.facebook] : []; },
};

const SCHEMA_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hhmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const openingHours = (days, shifts) =>
  shifts.map(([from, to]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: days.map((day) => SCHEMA_DAYS[day]), opens: hhmm(from), closes: hhmm(to) }));

// Inmobiliaria como negocio local. `siteUrl` sin «/» al final; `socials`: direcciones extra (LinkedIn, Instagram).
export function localBusinessJsonLd({ siteUrl, socials = [] }) {
  return {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    "@id": `${siteUrl}/#negocio`,
    name: BUSINESS.name,
    url: siteUrl,
    // 863: logotipo, foto y horario (el vigente, el mismo que se ve en Contacto).
    logo: `${siteUrl}/icon-512.png`,
    image: `${siteUrl}/og-default.png`,
    openingHoursSpecification: openingHours(OFFICE_DAYS, OFFICE_SHIFTS),
    telephone: BUSINESS.phone,
    email: BUSINESS.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS.streetAddress,
      postalCode: BUSINESS.postalCode,
      addressLocality: BUSINESS.city,
      addressRegion: BUSINESS.region,
      addressCountry: BUSINESS.country,
    },
    areaServed: BUSINESS.areaServed.map((name) => ({ "@type": "City", name })),
    sameAs: [...BUSINESS.sameAs, ...socials.filter(Boolean)],
  };
}

// Preguntas frecuentes: pares [pregunta, respuesta]. Sin pares no hay datos (null).
export function faqJsonLd(pairs) {
  const items = pairs.filter(([q, a]) => String(q || "").trim() && String(a || "").trim());
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
  };
}

// ── Ficha de propiedad ──

// Disponibilidad schema.org: solo «disponible» está en venta; «apartada» sigue vigente pero con un trato en curso (no «agotada»);
// vendida o rentada ya no se ofrece.
export function schemaAvailability(status) {
  if (status === "disponible") return "https://schema.org/InStock";
  if (status === "apartada") return "https://schema.org/LimitedAvailability";
  return "https://schema.org/SoldOut";
}

// «Torreón - Las Villas» → ciudad «Torreón» (la zona puede ser la ciudad sola o «Ciudad - Colonia»).
const cityOfZone = (zone) => String(zone || "").split(" - ")[0].trim();

// 859 / 860: Gómez Palacio y Lerdo son de Durango; las demás, el estado de la oficina.
const DURANGO = new Set(["gomez palacio", "lerdo", "ciudad lerdo"]);
export const stateOfCity = (city) => (DURANGO.has(String(city || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()) ? "Durango" : BUSINESS.region);

// 862: lo que se anuncia, con recámaras, baños y metros. Los datos de vivienda solo aplican a casas y departamentos; en lo demás
// la superficie va como propiedad adicional de un lugar.
const RESIDENCE_TYPES = { casa: "House", departamento: "Apartment" };
function listingSubject(property) {
  const number = (value) => (value != null && value !== "" && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null);
  const area = number(property.area_m2);
  const kind = RESIDENCE_TYPES[property.type];
  if (!kind) return { "@type": "Place", ...(area ? { additionalProperty: { "@type": "PropertyValue", name: "Superficie", value: area, unitCode: "MTK" } } : {}) };
  const bedrooms = number(property.bedrooms);
  const bathrooms = number(property.bathrooms);
  return {
    "@type": kind,
    ...(bedrooms ? { numberOfBedrooms: bedrooms } : {}),
    ...(bathrooms ? { numberOfBathroomsTotal: bathrooms } : {}),
    ...(area ? { floorSize: { "@type": "QuantitativeValue", value: area, unitCode: "MTK" } } : {}),
  };
}

// Ficha como RealEstateListing. `geo` solo si hay coordenadas de verdad; con ubicación aproximada no se publica la calle ni el punto
// exacto. El estado sale de la ciudad (stateOfCity).
export function propertyListingJsonLd({ property, url }) {
  const lat = Number(property.lat);
  const lng = Number(property.lng);
  const hasGeo = property.lat != null && property.lng != null && property.lat !== "" && property.lng !== "" && Number.isFinite(lat) && Number.isFinite(lng) && !property.location_approximate;
  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: property.title,
    description: property.description,
    url,
    image: property.images,
    ...(property.created_at ? { datePosted: String(property.created_at).slice(0, 10) } : {}),
    about: listingSubject(property),
    offers: {
      "@type": "Offer",
      price: property.price,
      priceCurrency: "MXN",
      availability: schemaAvailability(property.status),
      // 861: en renta el precio es por mes.
      ...(normalizeOperation(property.operation_type) === "renta"
        ? { priceSpecification: { "@type": "UnitPriceSpecification", price: property.price, priceCurrency: "MXN", unitCode: "MON" } }
        : {}),
    },
    address: {
      "@type": "PostalAddress",
      ...(property.location_approximate ? {} : { streetAddress: property.address }),
      addressLocality: cityOfZone(property.zone) || BUSINESS.city,
      addressRegion: stateOfCity(cityOfZone(property.zone) || BUSINESS.city),
      addressCountry: "MX",
    },
    ...(hasGeo ? { geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng } } : {}),
  };
}

// Migas de pan: [{ name, url }] en orden.
export function breadcrumbJsonLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })),
  };
}

// Artículo del blog con editorial (publisher con logotipo) y la página principal.
export function articleJsonLd({ post, url, siteUrl, authorUrl }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    headline: post.title,
    description: post.excerpt || undefined,
    image: post.cover_image || undefined,
    datePublished: post.published_at,
    dateModified: post.updated_at || post.published_at,
    // 864: si el artículo lo firma una persona, se dice quién (con su página, si la tiene).
    author: post.author_name ? { "@type": "Person", name: post.author_name, ...(authorUrl ? { url: authorUrl } : {}) } : { "@type": "Organization", name: BUSINESS.name },
    publisher: { "@type": "Organization", name: BUSINESS.name, logo: { "@type": "ImageObject", url: `${siteUrl}/icon-512.png` } },
  };
}

// ── Desarrollos (526) ──

// Torre o privada como un anuncio (RealEstateListing) de UN conjunto: «about» es el conjunto (ApartmentComplex o
// GatedResidenceCommunity, con domicilio, punto en el mapa y amenidades) y «offers» el rango de precios de lo disponible.
// Solo fotos con dirección completa (las del modo de demostración son ilustraciones locales). `stats` es developmentStats() de
// lib/developments.js: se recibe ya calculado para que este módulo (que usa el inicio) no cargue el de desarrollos.
export function developmentJsonLd({ development, stats, url, description }) {
  const privada = development.kind === "privada";
  const lat = Number(development.lat);
  const lng = Number(development.lng);
  const hasGeo = development.lat != null && development.lng != null && development.lat !== "" && development.lng !== "" && Number.isFinite(lat) && Number.isFinite(lng);
  const images = [development.hero_image, ...(development.images || [])].filter((src) => typeof src === "string" && /^https?:\/\//.test(src));
  const amenities = (development.amenities || []).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: development.name,
    description: description || development.tagline || undefined,
    url,
    ...(images.length ? { image: images } : {}),
    ...(stats.fromPrice != null
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "MXN",
            lowPrice: stats.fromPrice,
            highPrice: stats.toPrice,
            offerCount: stats.available,
            availability: "https://schema.org/InStock",
          },
        }
      : {}),
    about: {
      "@type": privada ? "GatedResidenceCommunity" : "ApartmentComplex",
      name: development.name,
      address: {
        "@type": "PostalAddress",
        ...(development.address ? { streetAddress: development.address } : {}),
        addressLocality: cityOfZone(development.zone) || BUSINESS.city,
        addressRegion: stateOfCity(cityOfZone(development.zone) || BUSINESS.city),
        addressCountry: "MX",
      },
      ...(hasGeo ? { geo: { "@type": "GeoCoordinates", latitude: lat, longitude: lng } } : {}),
      ...(amenities.length ? { amenityFeature: amenities.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })) } : {}),
      ...(privada ? {} : { numberOfAccommodationUnits: stats.total }),
    },
  };
}

// ── Listados (518) ──

// Las propiedades que se ven en un listado, en orden: Google entiende la página como una lista de anuncios. `items`: [{ url, name }].
export function itemListJsonLd(items) {
  if (!items.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, url: item.url, name: item.name })),
  };
}

// 865: un asesor como persona de la inmobiliaria (su página pública).
export function advisorJsonLd({ advisor, url, siteUrl }) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: advisor.name,
    url,
    jobTitle: "Asesor inmobiliario",
    ...(advisor.photo_url ? { image: new URL(advisor.photo_url, siteUrl).href } : {}),
    worksFor: { "@type": "RealEstateAgent", "@id": `${siteUrl}/#negocio`, name: BUSINESS.name, url: siteUrl },
  };
}

// 866: las calculadoras, como herramientas gratuitas.
export function freeToolJsonLd({ name, description, url }) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name,
    description,
    url,
    applicationCategory: "FinanceApplication",
    operatingSystem: "All",
    offers: { "@type": "Offer", price: 0, priceCurrency: "MXN" },
    provider: { "@type": "Organization", name: BUSINESS.name },
  };
}
