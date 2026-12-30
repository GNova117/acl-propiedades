import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import Reveal from "../components/Reveal";
import DevelopmentCard from "../components/DevelopmentCard";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import LoadFailed from "../components/LoadFailed";
import { db } from "../lib/dataStore";
import { developmentKind } from "../lib/developments";
import { EMPTY_LIST_FILTERS, filterDevelopmentList, listOptions, MIN_TO_FILTER } from "../lib/developmentListFilters";
import { digitsOnly, formatThousands } from "../lib/priceRanges";
import { itemListJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";
import "./Developments.css";

// ?tipo=torres / ?tipo=privadas en la URL, para poder compartir la lista ya filtrada.
const KIND_PARAM = { torre: "torres", privada: "privadas" };

// 270/316: página que lista todos los desarrollos (torres y proyectos con varios departamentos). Hasta ahora solo existían
// la tira del listado de propiedades y la ficha de cada desarrollo; no había a dónde llevar «Ver todos» ni un enlace en el menú.
// Con torres y privadas publicadas a la vez sale arriba un selector «Todos · Torres · Privadas».
export default function Developments() {
  const { t } = useTranslation();
  const [developments, setDevelopments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    db.getDevelopments({ publishedOnly: true })
      .then((data) => active && setDevelopments(data))
      .catch(() => active && setLoadFailed(true)) // 699
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const kinds = ["torre", "privada"].filter((kind) => developments.some((d) => developmentKind(d) === kind));
  const showTabs = kinds.length > 1;
  const requested = Object.keys(KIND_PARAM).find((kind) => KIND_PARAM[kind] === searchParams.get("tipo")) || "";
  const activeKind = showTabs ? requested : "";
  const [filters, setFilters] = useState(EMPTY_LIST_FILTERS);
  const showFilters = developments.length >= MIN_TO_FILTER;
  const options = listOptions(developments);
  const byKind = activeKind ? developments.filter((d) => developmentKind(d) === activeKind) : developments;
  const visible = showFilters ? filterDevelopmentList(byKind, filters) : byKind;
  const change = (key) => (e) => setFilters((prev) => ({ ...prev, [key]: key === "maxPrice" ? digitsOnly(e.target.value) : e.target.value }));
  const chooseKind = (kind) => setSearchParams(kind ? { tipo: KIND_PARAM[kind] } : {}, { replace: true });

  // 544: como en /propiedades, la lista de desarrollos (los que se ven) para que Google entienda la página como un listado.
  // Depende de la lista y del tipo elegido, no de `visible` (un arreglo nuevo en cada render): así Seo no se reescribe de más.
  const jsonLd = useMemo(() => {
    const origin = siteOrigin();
    const shown = activeKind ? developments.filter((d) => developmentKind(d) === activeKind) : developments;
    return itemListJsonLd(shown.map((d) => ({ url: `${origin}/desarrollos/${d.slug}`, name: d.name }))) ?? undefined;
  }, [developments, activeKind]);

  return (
    <>
      <Seo title={t("developments.listTitle")} description={t("developments.listSeoDescription")} jsonLd={jsonLd} />
      <section className="section">
        <div className="container">
          <Reveal className="section-heading">
            <span className="section-heading__eyebrow">{t("developments.eyebrow")}</span>
            <h1>{t("developments.listTitle")}</h1>
            <p>{t("developments.stripSubtitle")}</p>
          </Reveal>
          {loading ? (
            // 515: siluetas de tarjeta y `tall` (como la ficha): con 3 renglones grises el pie de página quedaba a media
            // pantalla y saltaba hacia abajo al llegar los desarrollos (desplazamiento de diseño de 0.14).
            <LoadingState variant="cards" count={3} tall />
          ) : loadFailed ? (
            <LoadFailed onRetry={() => setReloadKey((n) => n + 1)} />
          ) : developments.length === 0 ? (
            <EmptyState illustration="search" title={t("developments.listEmptyTitle")} text={t("developments.listEmptyText")}>
              <Link to="/propiedades" className="btn btn-primary">{t("developments.backToProperties")}</Link>
            </EmptyState>
          ) : (
            <>
              {showTabs && (
                <div className="developments-page__kinds" role="group" aria-label={t("developments.kindFilter")}>
                  {["", ...kinds].map((kind) => (
                    <button key={kind || "all"} type="button" aria-pressed={activeKind === kind} className={activeKind === kind ? "active" : ""} onClick={() => chooseKind(kind)}>
                      {kind ? t(`developments.kindTabs.${kind}`) : t("developments.kindAll")}
                    </button>
                  ))}
                </div>
              )}
              {showFilters && (
                <div className="developments-page__filters">
                  <label>
                    <span>{t("developments.listFilters.city")}</span>
                    <select value={filters.zone} onChange={change("zone")}>
                      <option value="">{t("developments.filters.all")}</option>
                      {options.zones.map((zone) => (
                        <option key={zone}>{zone}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>{t("developments.filters.maxPrice")}</span>
                    <input type="text" inputMode="numeric" autoComplete="off" placeholder={t("developments.filters.anyPrice")} value={formatThousands(filters.maxPrice)} onChange={change("maxPrice")} />
                  </label>
                  <label>
                    <span>{t("developments.listFilters.year")}</span>
                    <select value={filters.year} onChange={change("year")}>
                      <option value="">{t("developments.filters.all")}</option>
                      {options.years.map((year) => (
                        <option key={year}>{year}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>{t("developments.filters.sortBy")}</span>
                    <select value={filters.sort} onChange={change("sort")}>
                      <option value="">{t("developments.listFilters.sortDefault")}</option>
                      <option value="price">{t("developments.filters.sort.price_asc")}</option>
                      <option value="delivery">{t("developments.listFilters.sortDelivery")}</option>
                    </select>
                  </label>
                </div>
              )}
              {visible.length === 0 && <p className="empty-state">{t("developments.listFilters.none")}</p>}
              <div className="developments-page__grid">
                {visible.map((development) => (
                  <DevelopmentCard key={development.id} development={development} headingLevel={2} />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
