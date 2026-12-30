import { videoLink } from "../lib/testimonialMedia";
import { DEVELOPMENT_LINKS } from "../lib/developments";
import { useEffect, useMemo, useRef, useState } from "react";
import ContactForm from "../components/ContactForm";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import Reveal from "../components/Reveal";
import Gallery from "../components/Gallery";
import DevelopmentProvenance from "../components/development/DevelopmentProvenance";
import AvailabilityMap from "../components/development/AvailabilityMap";
import SitePlanMap from "../components/development/SitePlanMap";
import UnitDialog from "../components/development/UnitDialog";
import WhatsAppIcon from "../components/icons/WhatsAppIcon";
import PaymentPlans from "../components/development/PaymentPlans";
import { hasPaymentInfo } from "../lib/paymentPlans";
import { db } from "../lib/dataStore";
import CollapsibleOnPhone from "../components/CollapsibleOnPhone";
import DevelopmentLocation from "../components/development/DevelopmentLocation";
import ModelCompare from "../components/development/ModelCompare";
import MobileContactBar from "../components/MobileContactBar";
import ResponsiveImg from "../components/ResponsiveImg";
import { developmentAmenityLabel } from "../lib/amenityLabel";
import { digitsOnly, formatThousands } from "../lib/priceRanges";
import { unitFiltersFromParams, unitFiltersToParams } from "../lib/unitFilterParams";
import {
  developmentStats,
  modelStats,
  filterUnits,
  resolveUnit,
  developmentWhatsappText,
  developmentKind,
  developmentBlocks,
  developmentSections,
  acceptedCredits,
  emptyUnitFilters,
  hasSitePlan,
  fitSeoText,
  sellsLand,
  UNIT_SORT_OPTIONS,
  EMPTY_UNIT_FILTERS,
  LAND_ONLY,
} from "../lib/developments";
import { formatMXN, formatArea, formatDeliveryDate } from "../lib/format";
import { estimateMonthlyPayment } from "../lib/monthlyEstimate";
import { OFFICE_WHATSAPP } from "../lib/office";
import "../components/development/development.css";
import "./Development.css";
import LoadingState from "../components/LoadingState";
import LoadFailed from "../components/LoadFailed";
import { siteOrigin } from "../lib/site";
import { breadcrumbJsonLd, developmentJsonLd } from "../lib/structuredData";
import DevelopmentSectionNav from "../components/development/DevelopmentSectionNav";

const PAGE_SIZE = 12;
// Parámetro de la URL que abre la ficha de una unidad: ?depto=801 en una torre, ?lote=3-12 en una privada.
const UNIT_PARAM = { torre: "depto", privada: "lote" };

function Stat({ label, value, sub }) {
  return (
    <div className="dev-stat">
      <span className="dev-stat__label">{label}</span>
      <strong className="dev-stat__value">{value}</strong>
      {sub && <span className="dev-stat__sub">{sub}</span>}
    </div>
  );
}

function UnitCard({ unit, privada, fallbackImage, onOpen, t }) {
  const monthly = estimateMonthlyPayment(unit);
  const image = unit.images[0] || (privada ? fallbackImage : "");
  const title = privada ? t("developments.unit.lotTitle", { lot: unit.lot ?? unit.number }) : t("developments.unit.title", { number: unit.number });
  const sub = privada
    ? [unit.land_only ? t("developments.unit.landOnly") : unit.model_name, unit.block ? t("developments.unit.block", { block: unit.block }) : null, unit.section || null, unit.view || null]
        .filter(Boolean)
        .join(" · ")
    : `${unit.model_name} · ${t("developments.unit.floor", { floor: unit.floor })}${unit.view ? ` · ${unit.view}` : ""}`;
  const tag = privada && (unit.corner || unit.green_area) ? t(unit.corner ? "developments.unit.corner" : "developments.unit.greenArea") : null;
  // 535: en celular la tarjeta es una fila (foto chica a la izquierda); la etiqueta «Esquina»/«Frente a área verde» no cabe
  // sobre la foto chica y se muestra junto al título. Solo una de las dos copias se ve a la vez (la otra va con display: none).
  return (
    <button type="button" className={`dev-unit card dev-unit--${unit.status}`} onClick={() => onOpen(unit.number)}>
      <span className="dev-unit__image">
        {image && <img src={image} alt="" loading="lazy" decoding="async" />}
        <span className={`dev-status dev-status--${unit.status}`}>{t(`developments.legend.${unit.status}`)}</span>
        {tag && <span className="dev-unit__tag">{tag}</span>}
      </span>
      <span className="dev-unit__body">
        <span className="dev-unit__title">
          {title}
          {tag && <span className="dev-unit__tag dev-unit__tag--inline">{tag}</span>}
        </span>
        <span className="dev-unit__sub">{sub}</span>
        <span className="dev-unit__price">{formatMXN(unit.price)}</span>
        {monthly && <span className="dev-unit__monthly">{t("developments.unit.perMonth", { amount: formatMXN(monthly.payment) })}</span>}
        <span className="dev-unit__meta">
          {privada && unit.land_m2 != null && <span>{t("developments.unit.land", { area: formatArea(unit.land_m2) })}</span>}
          {unit.area_m2 != null && <span>{privada ? t("developments.unit.built", { area: formatArea(unit.area_m2) }) : formatArea(unit.area_m2)}</span>}
          {unit.bedrooms != null && <span>{t("developments.model.bedrooms", { count: unit.bedrooms })}</span>}
          {unit.bathrooms != null && <span>{t("developments.model.bathrooms", { count: unit.bathrooms })}</span>}
        </span>
      </span>
    </button>
  );
}

// «Desde – hasta» de un rango (m², recámaras…); un solo valor si coinciden.
function rangeLabel(t, min, max, format = (n) => n) {
  if (min == null) return "—";
  return min === max ? format(min) : t("developments.range", { min, max: format(max) });
}

// 526: descripción para Google con lo que busca la gente (qué es, dónde, desde cuánto, cuántos quedan y la entrega), no solo el lema.
// La misma idea que developmentSeoDescription() de lib/developments.js (la que usa la vista previa de WhatsApp), con traducciones.
function developmentDescription(t, development, stats, privada, deliveryText) {
  const zone = String(development.zone || "").trim();
  const what = t("developments.seo.what", { context: privada ? "privada" : undefined });
  const intro = `${development.name}: ${what}${zone ? ` ${t("developments.seo.inZone", { zone })}` : ""}.`;
  const offer =
    stats.fromPrice != null
      ? t("developments.seo.offer", {
          context: privada ? (sellsLand(development) ? "privadaLand" : "privada") : undefined,
          price: formatMXN(stats.fromPrice),
          available: stats.available,
          total: stats.total,
        })
      : null;
  const delivery = deliveryText ? t("developments.seo.delivery", { date: deliveryText }) : null;
  const tagline = String(development.tagline || "").trim();
  return fitSeoText([intro, offer, delivery, tagline ? (/[.!?]$/.test(tagline) ? tagline : `${tagline}.`) : null]);
}

// 525: con la ficha de un lote o depto abierta (?lote=2-6), la pestaña y lo que se comparte dicen qué unidad es y cuánto cuesta.
function unitSeo(t, development, unit, privada) {
  const name = privada
    ? [t("developments.unit.lotTitle", { lot: unit.lot ?? unit.number }), unit.block ? t("developments.unit.block", { block: unit.block }) : null]
    : [t("developments.unit.title", { number: unit.number }), unit.floor != null ? t("developments.unit.floor", { floor: unit.floor }) : null];
  const details = [
    privada && unit.land_only ? t("developments.unit.landOnly") : unit.model_name || null,
    privada && unit.land_m2 != null ? t("developments.unit.land", { area: formatArea(unit.land_m2) }) : null,
    unit.area_m2 != null ? (privada ? t("developments.unit.built", { area: formatArea(unit.area_m2) }) : formatArea(unit.area_m2)) : null,
    unit.bedrooms != null ? t("developments.model.bedrooms", { count: unit.bedrooms }) : null,
    unit.status === "disponible" ? `${t("developments.legend.disponible")}: ${formatMXN(unit.price)}` : t(`developments.legend.${unit.status}`),
  ].filter(Boolean);
  return {
    title: [...name.filter(Boolean), development.name].join(" · "),
    description: fitSeoText([`${details.join(" · ")}.`, development.zone ? `${development.name}, ${development.zone}.` : null]),
  };
}

export default function Development() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [development, setDevelopment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filters, setFilters] = useState(EMPTY_UNIT_FILTERS);
  const [amenitiesCatalog, setAmenitiesCatalog] = useState([]);
  useEffect(() => {
    db.getAmenities().then(setAmenitiesCatalog).catch(() => setAmenitiesCatalog([]));
  }, []);
  const [visible, setVisible] = useState(PAGE_SIZE);
  // 527: en celular los filtros de lotes (hasta 7 campos) van plegados tras un botón.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Privada con plano de lotificación: la disponibilidad se ve «en el plano» (por defecto) o «por manzana».
  const [mapView, setMapView] = useState("plano");
  // 551: «Quiero que me llamen» desde la ficha de un lote o depto: el formulario de abajo se vuelve a montar (`formKey`) con el
  // lote y la forma de pago ya escritos, y al cerrarse la ficha la página baja a él con el cursor en el primer dato que falte.
  const [callbackMessage, setCallbackMessage] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const callbackPending = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    db.getDevelopmentBySlug(slug)
      .then((data) => {
        if (!active) return;
        setDevelopment(data);
        // Una privada se ordena por manzana y lote; una torre, por piso.
        // 703: los filtros que vengan en la dirección.
        setFilters(unitFiltersFromParams(new URLSearchParams(window.location.search), developmentKind(data)));
      })
      // 698: un fallo de red no es «no existe».
      .catch(() => {
        if (!active) return;
        setDevelopment(null);
        setLoadFailed(true);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug, reloadKey]);

  const stats = useMemo(() => (development ? developmentStats(development) : null), [development]);
  const models = useMemo(() => (development ? modelStats(development) : []), [development]);
  const units = useMemo(() => (development ? filterUnits(development, filters) : []), [development, filters]);

  const kind = developmentKind(development);
  const privada = kind === "privada";
  const context = privada ? "privada" : undefined;
  const unitParam = UNIT_PARAM[kind];
  // Se acepta también el parámetro del otro tipo, por si alguien comparte un enlace armado a mano.
  const openNumber = searchParams.get(unitParam) || searchParams.get(privada ? "depto" : "lote");
  const openUnit = useMemo(() => {
    if (!development || !openNumber) return null;
    const raw = development.units.find((u) => u.number === openNumber);
    return raw ? resolveUnit(development, raw) : null;
  }, [development, openNumber]);

  // 526: descripción, datos estructurados y migas de pan; memorizados para que Seo no los reescriba en cada cambio de filtro.
  const seo = useMemo(() => {
    if (!development || !stats) return null;
    const isPriv = developmentKind(development) === "privada";
    const deliveryText = development.delivery_date ? formatDeliveryDate(development.delivery_date, i18n.language) : "";
    const description = developmentDescription(t, development, stats, isPriv, deliveryText) || development.description?.slice(0, 155);
    const origin = siteOrigin();
    const url = `${origin}/desarrollos/${development.slug}`;
    const jsonLd = [
      developmentJsonLd({ development, stats, url, description }),
      breadcrumbJsonLd([
        { name: t("nav.home"), url: `${origin}/` },
        { name: t("nav.developments"), url: `${origin}/desarrollos` },
        { name: development.name, url },
      ]),
    ];
    return { deliveryText, description, jsonLd };
  }, [development, stats, t, i18n.language]);

  const showSitePlan = privada && hasSitePlan(development);
  const onPlan = showSitePlan && mapView === "plano";

  // 696: la ficha de un lote o depto entra al historial, así «Atrás» en el celular la cierra en vez de salir de la página.
  // 697: solo cambia el dato de la unidad; el idioma y el origen de la campaña (lang, utm_source) se quedan en la dirección.
  const withUnit = (number) => {
    const next = new URLSearchParams(searchParams);
    next.delete("lote");
    next.delete("depto");
    if (number != null) next.set(unitParam, number);
    return next;
  };
  const openUnitDialog = (number) =>
    setSearchParams(withUnit(number), openNumber ? { replace: true, state: location.state } : { state: { unitPushed: true } });
  const closeUnitDialog = () => {
    if (location.state?.unitPushed) navigate(-1);
    else setSearchParams(withUnit(null), { replace: true }); // se llegó con el enlace directo a la unidad
  };
  const requestCallback = (message) => {
    setCallbackMessage(message);
    setFormKey((key) => key + 1);
    callbackPending.current = true;
    closeUnitDialog();
  };

  useEffect(() => {
    if (!callbackPending.current || openUnit) return;
    callbackPending.current = false;
    document.getElementById("contacto")?.scrollIntoView({ behavior: "smooth", block: "start" });
    const field = ["contact-name", "contact-phone"].map((id) => document.getElementById(id)).find((input) => input && !input.value);
    (field || document.getElementById("contact-message"))?.focus({ preventScroll: true });
  }, [formKey, openUnit]);

  const updateFilters = (patch) => {
    setVisible(PAGE_SIZE);
    const next = { ...filters, ...patch };
    setFilters(next);
    setSearchParams((params) => unitFiltersToParams(params, next, kind), { replace: true });
  };

  const listId = privada ? "lotes" : "departamentos";
  const showModel = (key) => {
    updateFilters({ model: key });
    document.getElementById(listId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // 521: la ficha de un desarrollo es larga; con la silueta corta el pie quedaba a media pantalla y al llegar los datos
  // saltaba hacia abajo (desplazamiento de diseño de 0.49 en computadora). `tall` la hace más alta que la pantalla.
  if (loading) return <LoadingState tall />;
  if (loadFailed) return <LoadFailed className="container" onRetry={() => setReloadKey((n) => n + 1)} />;
  if (!development) {
    return (
      <div className="container empty-state">
        <p>{t("developments.notFound")}</p>
        <Link to="/propiedades" className="btn btn-primary btn-sm">
          {t("developments.backToProperties")}
        </Link>
      </div>
    );
  }

  const pageUrl = `${siteOrigin()}/desarrollos/${development.slug}`;
  const whatsappUrl = `https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(developmentWhatsappText(development, pageUrl))}`;
  const seoImage = development.hero_image?.startsWith("http") ? development.hero_image : undefined;
  const activeFilterCount = [
    filters.model,
    filters.bedrooms !== "",
    filters.floorFrom !== "",
    filters.block !== "",
    filters.section !== "",
    filters.minLand !== "",
    filters.premium,
    filters.maxPrice,
    filters.status !== "disponible",
  ].filter(Boolean).length;
  const filtersActive = activeFilterCount > 0;
  const maxBedrooms = Math.max(0, ...development.models.map((m) => Number(m.bedrooms) || 0));
  const sizeLabel = rangeLabel(t, stats.minArea, stats.maxArea, formatArea);
  const landLabel = rangeLabel(t, stats.minLand, stats.maxLand, formatArea);
  const bedroomsLabel = rangeLabel(t, stats.minBedrooms, stats.maxBedrooms);
  const blocks = privada ? developmentBlocks(development, filters.section) : [];
  const sections = privada ? developmentSections(development) : [];
  const credits = acceptedCredits(development);
  const maintenanceFee = Number(development.maintenance_fee) > 0 ? Number(development.maintenance_fee) : null;
  const hasPremium = privada && development.units.some((u) => u.corner || u.green_area);
  const landOnlyUnits = privada ? development.units.filter((u) => !u.model) : [];
  const landOnlyAvailable = landOnlyUnits.filter((u) => u.status === "disponible");
  const landOnlyFrom = landOnlyAvailable.length ? Math.min(...landOnlyAvailable.map((u) => u.price)) : null;
  const hasLocation = development.lat != null && development.lng != null;
  // 700: la ubicación cuenta por sí sola; antes solo salía si había amenidades.
  const hasExtra = development.images?.length > 0 || development.amenities?.length > 0;
  const extraNavKey = development.amenities?.length ? "amenities" : "gallery";
  const prices = development.units.map((u) => Number(u.price)).filter((n) => n > 0);
  const lands = development.units.map((u) => Number(u.land_m2)).filter((n) => n > 0);
  const agendar = () => requestCallback(t("developments.contact.visitMessage", { name: development.name }));
  const navSections = [
    // 536: «Formas de pago» va antes que «Modelos», en el mismo orden que en la página.
    ...(hasPaymentInfo(development) ? [{ id: "formas-de-pago", label: t("developments.nav.payments") }] : []),
    { id: "modelos", label: t("developments.nav.models") },
    { id: "disponibilidad", label: t("developments.nav.availability", { context: showSitePlan ? "plano" : undefined }) },
    { id: listId, label: t("developments.nav.units", { context }) },
    ...(hasExtra ? [{ id: "amenidades", label: t(`developments.nav.${extraNavKey}`) }] : []),
    ...(hasLocation ? [{ id: "ubicacion", label: t("developments.nav.location") }] : []),
    { id: "contacto", label: t("developments.nav.contact") },
  ];

  const { deliveryText, description, jsonLd } = seo;
  const openSeo = openUnit ? unitSeo(t, development, openUnit, privada) : null;
  const openImage = openUnit?.images?.[0]?.startsWith("http") ? openUnit.images[0] : seoImage;

  return (
    <>
      <Seo
        title={openSeo ? openSeo.title : `${development.name} — ${development.zone}`}
        description={openSeo ? openSeo.description : description}
        image={openSeo ? openImage : seoImage}
        jsonLd={jsonLd}
      />

      <header className="dev-hero">
        {development.hero_image && (
          <ResponsiveImg className="dev-hero__image" src={development.hero_image} sizes="100vw" alt={t("developments.heroAlt", { name: development.name })} fetchPriority="high" decoding="async" />
        )}
        <div className="dev-hero__shade" />
        <div className="container dev-hero__content">
          <span className="dev-hero__stage">{t(`developments.stage.${development.stage}`)}</span>
          <h1>{development.name}</h1>
          {development.tagline && <p className="dev-hero__tagline">{development.tagline}</p>}
          <p className="dev-hero__zone">{[development.zone, development.address].filter(Boolean).join(" · ")}</p>
        </div>
      </header>

      <div className="dev-provenance-wrap">
        <div className="container">
          <DevelopmentProvenance development={development} />
        </div>
      </div>

      <DevelopmentSectionNav sections={navSections} label={t("developments.nav.label")} />

      <section className="container dev-stats" aria-label={development.name}>
        <Stat label={t("developments.stats.from")} value={stats.fromPrice != null ? formatMXN(stats.fromPrice) : "—"} />
        <Stat
          label={t("developments.stats.available")}
          value={stats.available}
          sub={t("developments.stats.availableOf", { total: stats.total })}
        />
        <Stat label={t("developments.stats.bedrooms")} value={bedroomsLabel} />
        {privada && <Stat label={t("developments.stats.land")} value={landLabel} />}
        <Stat label={t("developments.stats.area", { context })} value={sizeLabel} />
        {development.delivery_date && <Stat label={t("developments.stats.delivery")} value={deliveryText} />}
      </section>

      {(maintenanceFee != null || credits.length > 0) && (
        <section className="container dev-terms" aria-label={t("developments.terms.label")}>
          {maintenanceFee != null && (
            <p className="dev-terms__item">
              <span className="dev-terms__label">{t("developments.terms.maintenance")}</span>
              <strong>{t("developments.terms.perMonth", { amount: formatMXN(maintenanceFee) })}</strong>
            </p>
          )}
          {credits.length > 0 && (
            <div className="dev-terms__item">
              <span className="dev-terms__label">{t("developments.terms.credits")}</span>
              <ul className="dev-terms__credits">
                {credits.map((credit) => (
                  <li key={credit}>{t(`developments.credits.${credit}`)}</li>
                ))}
              </ul>
              <Link to="/comparar-creditos" className="dev-terms__link">
                {t("developments.terms.compare")}
              </Link>
            </div>
          )}
        </section>
      )}



      <PaymentPlans development={development} fromPrice={stats.fromPrice} />

      {DEVELOPMENT_LINKS.some((key) => development[key]) && (
        <p className="container dev-links">
          {DEVELOPMENT_LINKS.map((key) => development[key] && videoLink(development[key]) && (
            <a key={key} className="btn btn-outline btn-sm" href={videoLink(development[key]).url} target="_blank" rel="noreferrer">{t(`developments.links.${key}`)}</a>
          ))}
        </p>
      )}

      {development.description && (
        <CollapsibleOnPhone title={t("developments.about")}>
          <section className="container dev-intro">
            {development.description.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </section>
        </CollapsibleOnPhone>
      )}

      <section className="section dev-section" id="modelos">
        <div className="container">
          <Reveal className="section-heading">
            <h2>{t("developments.sections.models", { context })}</h2>
            <p>{t("developments.sections.modelsSubtitle")}</p>
          </Reveal>
          <div className="dev-models">
            {models.map(({ model, available, fromPrice }, index) => (
              <Reveal key={model.key} delay={(index % 4) * 70}>
                <article className="dev-model card">
                  <div className="dev-model__image">
                    {(model.images?.[0] || model.plan_image) && <img src={model.images?.[0] || model.plan_image} alt={model.name} loading="lazy" decoding="async" />}
                  </div>
                  <div className="dev-model__body">
                    <h3>{model.name}</h3>
                    <ul className="dev-specs">
                      {model.area_m2 != null && <li>{privada ? t("developments.unit.built", { area: formatArea(model.area_m2) }) : formatArea(model.area_m2)}</li>}
                      {privada && model.levels != null && <li>{t("developments.model.levels", { count: model.levels })}</li>}
                      {model.bedrooms != null && <li>{t("developments.model.bedrooms", { count: model.bedrooms })}</li>}
                      {model.bathrooms != null && <li>{t("developments.model.bathrooms", { count: model.bathrooms })}</li>}
                      {model.parking != null && <li>{t("developments.model.parking", { count: model.parking })}</li>}
                    </ul>
                    {model.description && <p className="dev-model__text">{model.description}</p>}
                    <p className="dev-model__availability">
                      {available === 0
                        ? t("developments.model.none")
                        : available === 1
                          ? t("developments.model.availableOne")
                          : t("developments.model.available", { count: available })}
                      {fromPrice != null && <> · {t("developments.model.from", { price: formatMXN(fromPrice) })}</>}
                    </p>
                    {available > 0 && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => showModel(model.key)}>
                        {t("developments.model.see", { context })}
                      </button>
                    )}
                  </div>
                </article>
              </Reveal>
            ))}
            {landOnlyUnits.length > 0 && (
              <Reveal delay={(models.length % 4) * 70}>
                <article className="dev-model dev-model--land card">
                  <div className="dev-model__image">
                    {development.hero_image && <img src={development.hero_image} alt="" loading="lazy" decoding="async" />}
                  </div>
                  <div className="dev-model__body">
                    <h3>{t("developments.model.landOnlyTitle")}</h3>
                    <ul className="dev-specs">
                      <li>{rangeLabel(t, Math.min(...landOnlyUnits.map((u) => Number(u.land_m2) || 0)), Math.max(...landOnlyUnits.map((u) => Number(u.land_m2) || 0)), formatArea)}</li>
                    </ul>
                    <p className="dev-model__text">{t("developments.model.landOnlyText")}</p>
                    <p className="dev-model__availability">
                      {landOnlyAvailable.length === 0
                        ? t("developments.model.none")
                        : landOnlyAvailable.length === 1
                          ? t("developments.model.availableOne")
                          : t("developments.model.available", { count: landOnlyAvailable.length })}
                      {landOnlyFrom != null && <> · {t("developments.model.from", { price: formatMXN(landOnlyFrom) })}</>}
                    </p>
                    {landOnlyAvailable.length > 0 && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => showModel(LAND_ONLY)}>
                        {t("developments.model.seeLand")}
                      </button>
                    )}
                  </div>
                </article>
              </Reveal>
            )}
          </div>
          <ModelCompare models={models} privada={privada} />
        </div>
      </section>

      <section className="section dev-section dev-section--alt" id="disponibilidad">
        <div className="container">
          <Reveal className="section-heading">
            <h2>{t("developments.sections.availability", { context: onPlan ? "plano" : context })}</h2>
            <p>{t("developments.sections.availabilitySubtitle", { context: onPlan ? "plano" : context })}</p>
          </Reveal>
          {showSitePlan && (
            <div className="dev-map-views" role="group" aria-label={t("developments.plan.viewLabel")}>
              {["plano", "manzanas"].map((view) => (
                <button key={view} type="button" aria-pressed={mapView === view} onClick={() => setMapView(view)}>
                  {t(`developments.plan.views.${view}`)}
                </button>
              ))}
            </div>
          )}
          {onPlan ? (
            <SitePlanMap development={development} selected={openNumber} onSelect={openUnitDialog} />
          ) : (
            <AvailabilityMap development={development} selected={openNumber} onSelect={openUnitDialog} />
          )}
        </div>
      </section>

      <section className="section dev-section" id={listId}>
        <div className="container">
          <Reveal className="section-heading">
            <h2>{t("developments.sections.units", { context })}</h2>
          </Reveal>

          <button
            type="button"
            className="btn btn-primary btn-sm dev-filters__toggle"
            aria-expanded={filtersOpen}
            aria-controls="dev-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            {filtersOpen ? t("developments.filters.hide") : t("developments.filters.show", { context })}
            {activeFilterCount > 0 && <span className="dev-filters__count">{activeFilterCount}</span>}
          </button>
          <div id="dev-filters" className={`dev-filters card${filtersOpen ? " is-open" : ""}`}>
            <label>
              <span>{t("developments.filters.model")}</span>
              <select value={filters.model} onChange={(e) => updateFilters({ model: e.target.value })}>
                <option value="">{t("developments.filters.all")}</option>
                {development.models.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name}
                  </option>
                ))}
                {landOnlyUnits.length > 0 && <option value={LAND_ONLY}>{t("developments.filters.landOnly")}</option>}
              </select>
            </label>
            <label>
              <span>{t("developments.filters.bedrooms")}</span>
              <select value={filters.bedrooms} onChange={(e) => updateFilters({ bedrooms: e.target.value })}>
                <option value="">{t("developments.filters.all")}</option>
                {Array.from({ length: maxBedrooms }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {t("developments.filters.bedroomsMin", { count: n })}
                  </option>
                ))}
              </select>
            </label>
            {privada ? (
              <>
                {sections.length > 1 && (
                  <label>
                    <span>{t("developments.filters.section")}</span>
                    {/* Al cambiar de etapa se quita la manzana elegida: puede no estar en la etapa nueva. */}
                    <select value={filters.section} onChange={(e) => updateFilters({ section: e.target.value, block: "" })}>
                      <option value="">{t("developments.filters.all")}</option>
                      {sections.map((section) => (
                        <option key={section} value={section}>
                          {section}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {blocks.length > 1 && (
                  <label>
                    <span>{t("developments.filters.block")}</span>
                    <select value={filters.block} onChange={(e) => updateFilters({ block: e.target.value })}>
                      <option value="">{t("developments.filters.all")}</option>
                      {blocks.map((block) => (
                        <option key={block} value={block}>
                          {block}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {stats.minLand != null && (
                  <label>
                    <span>{t("developments.filters.minLand")}</span>
                    <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={t("developments.filters.anyLand")}
                    value={formatThousands(filters.minLand)}
                    onChange={(e) => updateFilters({ minLand: digitsOnly(e.target.value) })}
                    />
                    {lands.length > 0 && <small className="dev-filters__range">{t("developments.filters.range", { min: formatArea(Math.min(...lands)), max: formatArea(Math.max(...lands)) })}</small>}
                  </label>
                )}
              </>
            ) : (
              <label>
                <span>{t("developments.filters.floorFrom")}</span>
                <select value={filters.floorFrom} onChange={(e) => updateFilters({ floorFrom: e.target.value })}>
                  <option value="">{t("developments.filters.all")}</option>
                  {Array.from({ length: stats.floors }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span>{t("developments.filters.maxPrice")}</span>
              <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder={t("developments.filters.anyPrice")}
              value={formatThousands(filters.maxPrice)}
              onChange={(e) => updateFilters({ maxPrice: digitsOnly(e.target.value) })}
              />
              {prices.length > 0 && <small className="dev-filters__range">{t("developments.filters.range", { min: formatMXN(Math.min(...prices)), max: formatMXN(Math.max(...prices)) })}</small>}
            </label>
            <label>
              <span>{t("developments.filters.sortBy")}</span>
              <select value={filters.sortBy} onChange={(e) => updateFilters({ sortBy: e.target.value })}>
                {UNIT_SORT_OPTIONS[kind].map((option) => (
                  <option key={option} value={option}>
                    {t(`developments.filters.sort.${option}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="dev-filters__check">
              <input
                type="checkbox"
                checked={filters.status === "disponible"}
                onChange={(e) => updateFilters({ status: e.target.checked ? "disponible" : "" })}
              />
              <span>{t("developments.filters.onlyAvailable")}</span>
            </label>
            {hasPremium && (
              <label className="dev-filters__check">
                <input type="checkbox" checked={filters.premium} onChange={(e) => updateFilters({ premium: e.target.checked })} />
                <span>{t("developments.filters.premium")}</span>
              </label>
            )}
          </div>

          <div className="dev-results-bar">
            <span>{t(units.length === 1 ? "developments.results_one" : "developments.results_other", { count: units.length, context })}</span>
            {filtersActive && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => updateFilters(emptyUnitFilters(kind))}>
                {t("developments.filters.clear")}
              </button>
            )}
          </div>

          {units.length === 0 ? (
            <p className="empty-state">{t("developments.noResults", { context })}</p>
          ) : (
            <>
              <div className="dev-units">
                {units.slice(0, visible).map((unit) => (
                  <UnitCard key={unit.number} unit={unit} privada={privada} fallbackImage={development.hero_image} onOpen={openUnitDialog} t={t} />
                ))}
              </div>
              {units.length > visible && (
                <div className="dev-more">
                  {/* 528: decía solo «+9»; ahora dice qué hace, también para lectores de pantalla. */}
                  <button type="button" className="btn btn-outline" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    {t("developments.moreUnits", { count: Math.min(PAGE_SIZE, units.length - visible), context })}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {hasExtra && (
        <section className="section dev-section dev-section--alt" id="amenidades">
          <div className="container dev-extra">
            {development.images?.length > 0 && (
              <div>
                <Gallery images={development.images} alt={development.name} />
              </div>
            )}
            {development.amenities?.length > 0 && (
              <div>
                <h2>{t("developments.sections.amenities", { context })}</h2>
                <ul className="dev-amenities">
                  {development.amenities.map((amenity) => (
                    <li key={amenity}>{developmentAmenityLabel(t, i18n.language, amenity, amenitiesCatalog)}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {hasLocation && (
        <section className="section dev-section" id="ubicacion">
          <div className="container dev-location">
            <h2>{t("developments.sections.location")}</h2>
            <DevelopmentLocation development={development} fromPrice={stats.fromPrice} />
          </div>
        </section>
      )}

      <section className="section dev-cta" id="contacto">
        <div className="container dev-cta__inner">
          <div>
            <h2>{t("developments.contact.title", { name: development.name })}</h2>
            <p>{t("developments.contact.text", { context })}</p>
          </div>
          <a className="btn btn-primary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={18} />
            {t("developments.contact.whatsapp")}
          </a>
          {/* 719: el pedido llega al asesor, que avisa cuando haya cambios. */}
          <button type="button" className="btn btn-outline" onClick={() => requestCallback(t("developments.contact.watchMessage", { name: development.name }))}>
            {t("developments.contact.watch")}
          </button>
        </div>
        <div className="container dev-cta__form">
          <h3>{t("developments.contact.formTitle")}</h3>
          <ContactForm key={formKey} showTopic={false} initialMessage={callbackMessage ?? t("developments.contact.formMessage", { name: development.name })} />
        </div>
      </section>

      <CollapsibleOnPhone title={t("developments.disclaimer.title")}>
        <section className="container dev-disclaimer">
          <h3>{t("developments.disclaimer.title")}</h3>
          <p>{development.disclaimer || t("developments.disclaimer.default")}</p>
        </section>
      </CollapsibleOnPhone>

      {!openUnit && <MobileContactBar whatsappText={developmentWhatsappText(development, pageUrl)} onSchedule={agendar} />}

      {openUnit && <UnitDialog development={development} unit={openUnit} onSelect={openUnitDialog} onClose={closeUnitDialog} onCallback={requestCallback} />}
    </>
  );
}
