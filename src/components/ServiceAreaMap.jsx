import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MAP, kmToMap, mapGrid, placeCities } from "../lib/aboutPage";
import { OFFICE, getOfficeVersion, subscribeOffice } from "../lib/office";
import { useLandingCities } from "../lib/useLandingCities";
import { slugify } from "../lib/zoneLandingPages";
import "./ServiceAreaMap.css";

const GRID = mapGrid();
const pct = (value, total) => `${((value / total) * 100).toFixed(2)}%`;
const cityPath = (slug) => `/propiedades/zona/${slug}`;

// Los municipios donde se trabaja, en su lugar real (coordenadas de cada cabecera, todo a la misma escala). Cada nombre abre las
// propiedades de ese municipio. Los nombres son HTML sobre el dibujo: así no se encogen con el mapa en el teléfono.
export default function ServiceAreaMap() {
  const { t } = useTranslation();
  const { cities } = useLandingCities();
  useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion);
  const { placed, others } = placeCities(cities);
  const officeSlug = slugify(OFFICE.city);
  const scaleBar = kmToMap(10);

  return (
    <section className="area-map" aria-labelledby="area-map-title">
      <h2 id="area-map-title" className="area-map__title">{t("aboutPage.areaTitle")}</h2>
      {placed.length > 0 && (
        <div className="area-map__canvas">
          <svg viewBox={`0 0 ${MAP.width} ${MAP.height}`} aria-hidden="true" focusable="false">
            <g className="area-map__grid">
              {GRID.vertical.map((x) => <line key={`v${x}`} x1={x} x2={x} y1="0" y2={MAP.height} />)}
              {GRID.horizontal.map((y) => <line key={`h${y}`} x1="0" x2={MAP.width} y1={y} y2={y} />)}
            </g>
            <path className="area-map__scale" d={`M12 ${MAP.height - 14} v4 h${scaleBar} v-4`} />
          </svg>
          <span className="area-map__scale-label" aria-hidden="true" style={{ left: pct(12 + scaleBar + 5, MAP.width) }}>10 km</span>
          <ul className="area-map__places">
            {placed.map((city) => (
              <li
                key={city.slug}
                className={`area-map__place area-map__place--${city.label}${city.slug === officeSlug ? " area-map__place--office" : ""}`}
                style={{ left: pct(city.x, MAP.width), top: pct(city.y, MAP.height) }}
              >
                <Link to={cityPath(city.slug)}>
                  {city.name}
                  {city.slug === officeSlug && <span className="area-map__office">{t("aboutPage.officeHere")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {others.length > 0 && (
        <ul className="area-map__others">
          {others.map((city) => (
            <li key={city.slug}><Link to={cityPath(city.slug)}>{city.name}</Link></li>
          ))}
        </ul>
      )}
      <p className="area-map__hint">{t("aboutPage.areaHint")}</p>
    </section>
  );
}
