import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Properties from "./Properties";
import NotFound from "./NotFound";
import LoadFailed from "../components/LoadFailed";
import ZoneStats from "../components/ZoneStats";
import ZoneFaq, { buildZoneFaq } from "../components/ZoneFaq";
import { breadcrumbJsonLd, faqJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";
import { formatMXN } from "../lib/format";
import { db } from "../lib/dataStore";
import LoadingState from "../components/LoadingState";
import { useLandingCities } from "../lib/useLandingCities";
import { coloniesWithListings, findCityBySlug, findColonyZone, splitColonyZone } from "../lib/zoneLandingPages";
import { cityMarketSummary, colonyMarketSummary } from "../lib/zoneContext";
import { MIN_TYPE_CITY_LISTINGS, countTypeCity, listingHeading, parseTypeSlug, typeCityPages } from "../lib/typeCityPages";
import { COLONY_TEXTS_KEY, colonyTextOf } from "../lib/colonyTexts";
import "./ZoneLanding.css";

// Envoltura delgada de Properties.jsx: reutiliza todo el motor de filtros/orden/vista-mapa de "/propiedades". Sirve dos
// direcciones: la de una ciudad ("/propiedades/zona/torreon") y la de una colonia ("/propiedades/zona/torreon/las-villas").
// La ciudad lleva la franja de mercado y los enlaces a sus colonias; la colonia, su propia franja y un enlace a la ciudad.
export default function ZoneLanding() {
  const { t } = useTranslation();
  const { zoneSlug, colonySlug } = useParams();
  const { cities, ready } = useLandingCities(); // 506: las ciudades las define el panel
  const city = findCityBySlug(zoneSlug, cities);
  const [list, setList] = useState(null);
  const [zoneNames, setZoneNames] = useState(null);
  const [marketFailed, setMarketFailed] = useState(false);
  const [zonesFailed, setZonesFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!city) return undefined;
    let active = true;
    db.getMarketRows()
      .then((rows) => {
        if (!active) return;
        setList(rows);
        setMarketFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setList([]);
        setMarketFailed(true); // 626: sin datos por un corte no se le pide a Google que no la indexe
      });
    return () => {
      active = false;
    };
  }, [city, reloadKey]);

  useEffect(() => {
    if (!colonySlug || parseTypeSlug(colonySlug)) return undefined;
    let active = true;
    setZonesFailed(false);
    db.getZoneNames()
      .then((zones) => active && setZoneNames(zones.map((z) => z.name)))
      .catch(() => active && setZonesFailed(true));
    return () => {
      active = false;
    };
  }, [colonySlug, reloadKey]);

  // 884: el párrafo propio de la colonia, si la oficina escribió uno.
  const [colonyTexts, setColonyTexts] = useState(null);
  useEffect(() => {
    if (!colonySlug) return undefined;
    let active = true;
    Promise.resolve(db.getSiteSetting(COLONY_TEXTS_KEY))
      .then((value) => active && setColonyTexts(value))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [colonySlug]);

  const typePage = useMemo(() => parseTypeSlug(colonySlug), [colonySlug]);
  // Ciudad o colonia que se está viendo y sus preguntas frecuentes (con su JSON-LD para Google).
  const colonyZoneName = colonySlug && zoneNames ? findColonyZone(zoneNames, zoneSlug, colonySlug) : null;
  const place = colonyZoneName ? splitColonyZone(colonyZoneName)?.colony : city;
  const faqSummary = list && city ? (colonyZoneName ? colonyMarketSummary(list, colonyZoneName) : cityMarketSummary(list, city)) : null;
  const faqPairs = useMemo(() => (place ? buildZoneFaq(t, { place, summary: faqSummary, formatPrice: formatMXN }) : []), [t, place, faqSummary]);
  // 518: además de las preguntas frecuentes, la ruta de migas (Inicio › Propiedades › Ciudad › Colonia) para que Google la
  // muestre en el resultado en lugar de la dirección cruda.
  const zoneLd = useMemo(() => {
    if (!city) return undefined;
    const origin = siteOrigin();
    const crumbs = [
      { name: t("nav.home"), url: `${origin}/` },
      { name: t("nav.properties"), url: `${origin}/propiedades` },
      { name: city, url: `${origin}/propiedades/zona/${zoneSlug}` },
    ];
    if (typePage) crumbs.push({ name: listingHeading(t, { ...typePage, place: city }), url: `${origin}/propiedades/zona/${zoneSlug}/${colonySlug}` });
    else if (colonySlug && place && place !== city) crumbs.push({ name: place, url: `${origin}/propiedades/zona/${zoneSlug}/${colonySlug}` });
    return [breadcrumbJsonLd(crumbs), ...(!typePage && faqPairs.length ? [faqJsonLd(faqPairs)] : [])];
  }, [t, city, place, zoneSlug, colonySlug, faqPairs, typePage]);

  if (!city) return ready ? <NotFound /> : <LoadingState />;

  // 876: «casas-en-venta» no es una colonia: es la página de ese tipo en la ciudad.
  if (typePage) {
    const heading = listingHeading(t, { ...typePage, place: city });
    const count = list ? countTypeCity(list, city, typePage.type, typePage.operation) : null;
    return (
      <Properties
        key={colonySlug}
        cityFilter={city}
        fixedType={typePage.type}
        fixedOperation={typePage.operation}
        noindex={count !== null && count < MIN_TYPE_CITY_LISTINGS}
        jsonLd={zoneLd}
        title={heading}
        subtitle={t("properties.zoneSubtitle", { city })}
        seoDescription={t("listing.seo", { heading })}
        headerExtra={
          <p className="zone-landing__back">
            <Link to={`/propiedades/zona/${zoneSlug}`}>{t("properties.colonyBack", { city })}</Link>
          </p>
        }
      />
    );
  }

  if (colonySlug) {
    if (zonesFailed) return <LoadFailed className="container" onRetry={() => setReloadKey((n) => n + 1)} />;
    if (zoneNames === null) return <LoadingState variant="cards" />; // 627
    const zoneName = findColonyZone(zoneNames, zoneSlug, colonySlug);
    if (!zoneName) return <NotFound />;
    const { colony } = splitColonyZone(zoneName);
    const summary = list ? colonyMarketSummary(list, zoneName) : null;
    // 662: con una o dos propiedades, se ofrecen las otras colonias de la ciudad.
    const others = list && (summary?.available || 0) <= 2 ? coloniesWithListings(list, city).filter((c) => c.zone !== zoneName).slice(0, 6) : [];
    const colonyText = colonyTextOf(colonyTexts, zoneName);
    return (
      <Properties
        zoneFilter={zoneName}
        // Una colonia sin propiedades disponibles no se indexa: sería una página casi vacía.
        noindex={list !== null && !marketFailed && !summary}
        jsonLd={zoneLd}
        footerExtra={<ZoneFaq place={colony} pairs={faqPairs} />}
        title={t("properties.colonyTitle", { colony, city })}
        subtitle={t("properties.colonySubtitle", { colony, city })}
        seoDescription={t("properties.colonySeoDescription", { colony, city })}
        headerExtra={
          <>
            {colonyText && <p className="zone-landing__text">{colonyText}</p>}
            <ZoneStats summary={summary} city={colony} loading={list === null} />
            <p className="zone-landing__back">
              <Link to={`/propiedades/zona/${zoneSlug}`}>{t("properties.colonyBack", { city })}</Link>
            </p>
            {others.length > 0 && (
              <nav className="zone-landing__colonies" aria-label={t("properties.alsoIn")}>
                <h3>{t("properties.alsoIn")}</h3>
                <ul>
                  {others.map(({ zone, colony: name, count, path }) => (
                    <li key={zone}>
                      <Link to={path}>
                        {name} <span>({count})</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </>
        }
      />
    );
  }

  const summary = list ? cityMarketSummary(list, city) : null;
  const colonies = list ? coloniesWithListings(list, city) : [];
  const typePages = list ? typeCityPages(list, city) : [];
  return (
    <Properties
      cityFilter={city}
      jsonLd={zoneLd}
      footerExtra={<ZoneFaq place={city} pairs={faqPairs} />}
      title={t("properties.zoneTitle", { city })}
      subtitle={t("properties.zoneSubtitle", { city })}
      seoDescription={t("properties.zoneSeoDescription", { city })}
      headerExtra={
        <>
          <ZoneStats summary={summary} city={city} loading={list === null} />
          {typePages.length > 0 && (
            <nav className="zone-landing__colonies" aria-label={t("listing.byType", { city })}>
              <h3>{t("listing.byType", { city })}</h3>
              <ul>
                {typePages.map((page) => (
                  <li key={page.path}>
                    <Link to={page.path}>
                      {listingHeading(t, { type: page.type, operation: page.operation })} <span>({page.count})</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {colonies.length > 0 && (
            <nav className="zone-landing__colonies" aria-label={t("properties.coloniesTitle", { city })}>
              <h3>{t("properties.coloniesTitle", { city })}</h3>
              <ul>
                {colonies.map(({ zone, colony, count, path }) => (
                  <li key={zone}>
                    <Link to={path}>
                      {colony} <span>({count})</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </>
      }
    />
  );
}
