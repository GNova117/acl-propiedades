import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { readRecentSearches } from "../lib/recentSearches";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { propertyListPath, propertyTypeLabel } from "../lib/format";
import { formatThousands, digitsOnly } from "../lib/priceRanges";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import "./SearchBar.css";
import ZoneCombobox from "./ZoneCombobox";
import { useZoneCounts } from "../lib/useZoneCounts";
import { useZoneNames } from "../lib/useZoneNames";
import { zoneTotals } from "../lib/zoneCounts";
import { propertyPath } from "../lib/propertyUrl.js";

const LAST_SEARCH_KEY = "acl_last_search";
const EMPTY_SEARCH = { operation: "venta", type: "", zone: "", minPrice: "", maxPrice: "", bedrooms: "" };
const BEDROOM_OPTIONS = ["1", "2", "3", "4", "5"];
// Las recámaras solo tienen sentido en vivienda (o sin tipo elegido).
const asksBedrooms = (type) => !type || type === "casa" || type === "departamento";

function readLastSearch() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_SEARCH_KEY) || "null");
    if (!saved || typeof saved !== "object") return EMPTY_SEARCH;
    return Object.fromEntries(Object.keys(EMPTY_SEARCH).map((key) => [key, typeof saved[key] === "string" || typeof saved[key] === "number" ? String(saved[key]) : EMPTY_SEARCH[key]]));
  } catch {
    return EMPTY_SEARCH;
  }
}

function rememberSearch(form) {
  try {
    localStorage.setItem(LAST_SEARCH_KEY, JSON.stringify(form));
  } catch {
    /* sin almacenamiento: simplemente no se recuerda */
  }
}

// Lo que la portada le pide al listado: a qué página va y con qué filtros. Sirve para navegar y para contar antes de hacerlo.
function searchTarget(form) {
  const rent = form.operation === "renta";
  const path = rent ? "/rentas" : propertyListPath(form.type);
  // Si el mínimo quedó mayor que el máximo se acomodan (con los dos al revés no había resultados y sin explicación).
  let { minPrice, maxPrice } = form;
  if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) [minPrice, maxPrice] = [maxPrice, minPrice];
  const bedrooms = asksBedrooms(form.type) ? form.bedrooms : "";
  const params = new URLSearchParams();
  // El tipo solo va en la dirección donde conviven varios (/propiedades y /rentas); en los apartados de un tipo ya está implícito.
  if (form.type && (path === "/propiedades" || rent)) params.set("tipo", form.type);
  // Terrenos no distingue operación; las rentas tienen su propia página.
  if (!rent && path !== "/terrenos") params.set("operacion", "venta");
  if (form.zone) params.set("zona", form.zone);
  if (minPrice) params.set("min", minPrice);
  if (maxPrice) params.set("max", maxPrice);
  if (bedrooms) params.set("recamaras", bedrooms);
  return { path, params, minPrice, maxPrice, bedrooms };
}

// Cuántas propiedades mostrará el listado con lo elegido; null mientras no se sabe.
function useResultCount(form, propertyTypes) {
  const debounced = useDebouncedValue(form, 350);
  const [count, setCount] = useState(null);
  useEffect(() => {
    // Sin nada elegido no se pregunta: la portada no suma una consulta a la carga.
    const chosen = debounced.operation === "renta" || debounced.type || debounced.zone || debounced.minPrice || debounced.maxPrice || debounced.bedrooms;
    if (!chosen || propertyTypes.length === 0) {
      setCount(null);
      return undefined;
    }
    let active = true;
    const { path, minPrice, maxPrice, bedrooms } = searchTarget(debounced);
    const sectionTypes = propertyTypes.filter((pt) => pt.active !== false && (path === "/rentas" || propertyListPath(pt.key) === path)).map((pt) => pt.key);
    db.getProperties({
      activeOnly: true,
      type: debounced.type || undefined,
      types: debounced.type ? undefined : sectionTypes,
      operation_type: path === "/rentas" ? "renta" : path === "/terrenos" ? undefined : "venta",
      statuses: ["disponible", "apartada"],
      zone: debounced.zone || undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      minBedrooms: bedrooms ? Number(bedrooms) : undefined,
      page: 0,
      pageSize: 1,
    })
      .then(({ total }) => active && setCount(total))
      .catch(() => active && setCount(null));
    return () => {
      active = false;
    };
  }, [debounced, propertyTypes]);
  return count;
}

export default function SearchBar() {
  const { t } = useTranslation();
  const zoneCounts = useZoneCounts();
  const navigate = useNavigate();
  const [zones, loadZones] = useZoneNames();
  const [propertyTypes, setPropertyTypes] = useState([]);
  // La última búsqueda se recuerda en este navegador: quien vuelve al inicio la encuentra puesta.
  const [form, setForm] = useState(readLastSearch);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [searchingCode, setSearchingCode] = useState(false);

  useEffect(() => {
    db.getPropertyTypes().then(setPropertyTypes).catch(() => setPropertyTypes([]));
  }, []);

  // El número de cada zona cuenta lo que mostrará el listado: el tipo elegido o, sin tipo, los de /propiedades (las naves tienen su sección).
  const zoneTotalsForSearch = useMemo(() => {
    const types = form.type ? [form.type] : propertyTypes.filter((pt) => pt.active !== false && pt.key !== "nave_industrial").map((pt) => pt.key);
    return zoneTotals(zoneCounts, types);
  }, [zoneCounts, form.type, propertyTypes]);

  const count = useResultCount(form, propertyTypes);
  const [recent] = useState(readRecentSearches);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };
  const handlePrice = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: digitsOnly(e.target.value) }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { path, params, minPrice, maxPrice } = searchTarget(form);
    const query = params.toString();
    rememberSearch({ ...form, minPrice: minPrice || "", maxPrice: maxPrice || "" });
    navigate(query ? `${path}?${query}` : path);
  };

  const handleCodeSearch = async (e) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setSearchingCode(true);
    setCodeError(false);
    try {
      const found = await db.getPropertyByCode(codeInput);
      if (found) {
        navigate(propertyPath(found));
      } else {
        setCodeError(true);
      }
    } catch (err) {
      // Sin red el botón se quedaba en «buscando»: ahora avisa que no se pudo buscar.
      console.error("getPropertyByCode", err);
      setCodeError("network");
    } finally {
      setSearchingCode(false);
    }
  };

  return (
    <div>
      <form className="search-bar" onSubmit={handleSubmit}>
        <div className="search-bar__field">
          <label htmlFor="search-operation">{t("hero.searchOperation")}</label>
          <select id="search-operation" name="operation" value={form.operation} onChange={handleChange}>
            <option value="venta">{t("hero.buy")}</option>
            <option value="renta">{t("hero.rent")}</option>
          </select>
        </div>

        <div className="search-bar__field">
          <label htmlFor="search-type">{t("hero.searchType")}</label>
          <select id="search-type" name="type" value={form.type} onChange={handleChange}>
            <option value="">{t("hero.allTypes")}</option>
            {propertyTypes.filter((pt) => pt.active !== false).map((pt) => (
              <option key={pt.id} value={pt.key}>
                {propertyTypeLabel(t, pt.key)}
              </option>
            ))}
          </select>
        </div>

        <div className="search-bar__field">
          <label htmlFor="search-zone">{t("hero.searchZone")}</label>
          <ZoneCombobox id="search-zone" name="zone" value={form.zone} onChange={handleChange} zones={zones} onNeedZones={loadZones} counts={zoneTotalsForSearch} placeholder={t("hero.allZones")} />
        </div>

        <div className="search-bar__field">
          <label htmlFor="search-bedrooms">{t("hero.searchBedrooms")}</label>
          <select id="search-bedrooms" name="bedrooms" value={asksBedrooms(form.type) ? form.bedrooms : ""} onChange={handleChange} disabled={!asksBedrooms(form.type)}>
            <option value="">{t("hero.anyBedrooms")}</option>
            {BEDROOM_OPTIONS.map((n) => (
              <option key={n} value={n}>{n}+</option>
            ))}
          </select>
        </div>

        <div className="search-bar__field">
          <label htmlFor="search-min">{t("hero.searchMin")}</label>
          <input id="search-min" name="minPrice" type="text" inputMode="numeric" autoComplete="off" placeholder="$0" value={formatThousands(form.minPrice)} onChange={handlePrice} />
        </div>

        <div className="search-bar__field">
          <label htmlFor="search-max">{t("hero.searchMax")}</label>
          <input id="search-max" name="maxPrice" type="text" inputMode="numeric" autoComplete="off" placeholder={t("hero.maxPricePlaceholder")} value={formatThousands(form.maxPrice)} onChange={handlePrice} />
        </div>

        <button type="submit" className="btn btn-primary search-bar__submit">
          {count > 0 ? t("hero.searchCount", { count }) : t("hero.searchButton")}
        </button>
      </form>

      {recent.length > 0 && (
        <p className="search-bar__recent">
          <span>{t("hero.recentSearches")}</span>
          {recent.map((search) => (
            <Link key={search.url} to={search.url}>{search.label}</Link>
          ))}
        </p>
      )}

      <form className="search-bar__code" onSubmit={handleCodeSearch}>
        <label htmlFor="search-code">{t("properties.searchByCode")}</label>
        <input
          id="search-code"
          placeholder={t("properties.codePlaceholder")}
          value={codeInput}
          onChange={(e) => {
            setCodeInput(e.target.value);
            setCodeError(false);
          }}
        />
        <button type="submit" className="btn btn-outline btn-sm" disabled={searchingCode || !codeInput.trim()}>
          {t("properties.codeSearchButton")}
        </button>
        {codeError && <span className="form-error" role="alert">{t(codeError === "network" ? "properties.codeSearchError" : "properties.codeNotFound")}</span>}
      </form>
    </div>
  );
}
