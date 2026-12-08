import { useEffect, useMemo, useState } from "react";
import ContactForm from "../components/ContactForm";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import Reveal from "../components/Reveal";
import Gallery from "../components/Gallery";
import DevelopmentProvenance from "../components/development/DevelopmentProvenance";
import AvailabilityMap from "../components/development/AvailabilityMap";
import SitePlanMap from "../components/development/SitePlanMap";
import UnitDialog from "../components/development/UnitDialog";
import PaymentPlans from "../components/development/PaymentPlans";
import { db } from "../lib/dataStore";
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
import { siteOrigin } from "../lib/site";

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
  return (
    <button type="button" className={`dev-unit card dev-unit--${unit.status}`} onClick={() => onOpen(unit.number)}>
      <span className="dev-unit__image">
        {image && <img src={image} alt="" loading="lazy" decoding="async" />}
        <span className={`dev-status dev-status--${unit.status}`}>{t(`developments.legend.${unit.status}`)}</span>
        {privada && (unit.corner || unit.green_area) && (
          <span className="dev-unit__tag">{unit.corner ? t("developments.unit.corner") : t("developments.unit.greenArea")}</span>
        )}
      </span>
      <span className="dev-unit__body">
        <span className="dev-unit__title">{title}</span>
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

export default function Development() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [development, setDevelopment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(EMPTY_UNIT_FILTERS);
  const [visible, setVisible] = useState(PAGE_SIZE);
  // Privada con plano de lotificación: la disponibilidad se ve «en el plano» (por defecto) o «por manzana».
  const [mapView, setMapView] = useState("plano");

  useEffect(() => {
    let active = true;
    setLoading(true);
    db.getDevelopmentBySlug(slug)
      .then((data) => {
        if (!active) return;
        setDevelopment(data);
        // Una privada se ordena por manzana y lote; una torre, por piso.
        setFilters(emptyUnitFilters(developmentKind(data)));
      })
      .catch(() => active && setDevelopment(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug]);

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

  const showSitePlan = privada && hasSitePlan(development);
  const onPlan = showSitePlan && mapView === "plano";

  const openUnitDialog = (number) => setSearchParams({ [unitParam]: number }, { replace: true });
  const closeUnitDialog = () => setSearchParams({}, { replace: true });

  const updateFilters = (patch) => {
    setVisible(PAGE_SIZE);
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const listId = privada ? "lotes" : "departamentos";
  const showModel = (key) => {
    updateFilters({ model: key });
    document.getElementById(listId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (loading) return <LoadingState />;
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
  const filtersActive =
    filters.model ||
    filters.bedrooms !== "" ||
    filters.floorFrom !== "" ||
    filters.block !== "" ||
    filters.section !== "" ||
    filters.minLand !== "" ||
    filters.premium ||
    filters.maxPrice ||
    filters.status !== "disponible";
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

  return (
    <>
      <Seo
        title={`${development.name} — ${development.zone}`}
        description={development.tagline || development.description?.slice(0, 155)}
        image={seoImage}
      />

      <header className="dev-hero" style={development.hero_image ? { backgroundImage: `url("${development.hero_image}")` } : undefined}>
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
        {development.delivery_date && <Stat label={t("developments.stats.delivery")} value={formatDeliveryDate(development.delivery_date, i18n.language)} />}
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

      {development.description && (
        <section className="container dev-intro">
          {development.description.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </section>
      )}

      <section className="section dev-section">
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
        </div>
      </section>

      <section className="section dev-section dev-section--alt">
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

          <div className="dev-filters card">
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
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="10"
                      placeholder={t("developments.filters.anyLand")}
                      value={filters.minLand}
                      onChange={(e) => updateFilters({ minLand: e.target.value })}
                    />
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
                type="number"
                inputMode="numeric"
                min="0"
                step="100000"
                placeholder={t("developments.filters.anyPrice")}
                value={filters.maxPrice}
                onChange={(e) => updateFilters({ maxPrice: e.target.value })}
              />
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
                  <button type="button" className="btn btn-outline" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    +{Math.min(PAGE_SIZE, units.length - visible)}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {(development.images?.length > 0 || development.amenities?.length > 0) && (
        <section className="section dev-section dev-section--alt">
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
                    <li key={amenity}>{amenity}</li>
                  ))}
                </ul>
                {development.lat != null && development.lng != null && (
                  <>
                    <h2>{t("developments.sections.location")}</h2>
                    <p>{development.address}</p>
                    <a
                      className="btn btn-outline btn-sm"
                      href={`https://www.google.com/maps?q=${development.lat},${development.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("developments.map")}
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="section dev-cta">
        <div className="container dev-cta__inner">
          <div>
            <h2>{t("developments.contact.title", { name: development.name })}</h2>
            <p>{t("developments.contact.text", { context })}</p>
          </div>
          <a className="btn btn-primary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            {t("developments.contact.whatsapp")}
          </a>
        </div>
        <div className="container dev-cta__form">
          <h3>{t("developments.contact.formTitle")}</h3>
          <ContactForm showTopic={false} initialMessage={t("developments.contact.formMessage", { name: development.name })} />
        </div>
      </section>

      <section className="container dev-disclaimer">
        <h3>{t("developments.disclaimer.title")}</h3>
        <p>{development.disclaimer || t("developments.disclaimer.default")}</p>
      </section>

      {openUnit && <UnitDialog development={development} unit={openUnit} onSelect={openUnitDialog} onClose={closeUnitDialog} />}
    </>
  );
}
