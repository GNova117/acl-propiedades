import { useEffect, useMemo, useState } from "react";
import ZoneCombobox from "./ZoneCombobox";
import { useZoneCounts } from "../lib/useZoneCounts";
import { zoneTotals } from "../lib/zoneCounts";
import { CREDIT_TYPES } from "../lib/propertyExtras";
import { amenityLabel } from "../lib/amenityLabel";
import { hasMoreFiltersApplied } from "../lib/moreFilters";
import { isRentMode, rentActiveCount, RENT_LEASE_OPTIONS } from "../lib/rentFilters";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { propertyTypeLabel } from "../lib/format";
import { activeRangeKey, digitsOnly, formatCompactMXN, formatThousands, priceRangesFor } from "../lib/priceRanges";
import { db } from "../lib/dataStore";
import "./PropertyFilters.css";
import { propertyPath } from "../lib/propertyUrl.js";

const MIN_OPTIONS = ["1", "2", "3", "4", "5"];

// Cuántos campos de `filters` tienen algo capturado — se muestra junto al
// botón "Filtros" en celular para que se sepa si hay algo activo sin tener
// que abrir el panel.
function countActiveFilters(filters, showHomeFilters, rentOnly, showParking) {
  // 633: el texto escrito y el área del mapa también se pueden limpiar. 636: «bajó de precio» y crédito aplican en toda sección.
  const fields = ["q", "bounds", "type", "operationType", "status", "tipoNave", "zone", "minPrice", "maxPrice", "minArea", "maxArea", "dropped", "credit"];
  if (showHomeFilters) fields.push("minBedrooms", "minBathrooms", "gated");
  if (showHomeFilters || showParking) fields.push("minParking");
  return fields.filter((field) => filters[field]).length + (showHomeFilters ? filters.amenities?.length || 0 : 0) + rentActiveCount(filters, rentOnly);
}

export default function PropertyFilters({ filters, zones, onNeedZones, typeOptions = [], countTypes = null, showOperation = true, showNaveTipo = false, showHomeFilters = true, rentOnly = false, hideZone = false, showParking = false, onChange, onClear }) {
  const { t, i18n } = useTranslation();
  const zoneCounts = useZoneCounts();
  // El número de cada zona cuenta solo los tipos que esta sección lista (y el tipo elegido, si hay uno).
  const zoneTotalsByType = useMemo(() => zoneTotals(zoneCounts, filters.type ? [filters.type] : countTypes), [zoneCounts, filters.type, countTypes]);
  const navigate = useNavigate();
  const [amenities, setAmenities] = useState([]);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [searchingCode, setSearchingCode] = useState(false);
  // En celular el panel arranca cerrado (el CSS lo esconde bajo los 980px,
  // el mismo corte donde el panel deja de ser sticky) para que lo primero
  // que se vea sean resultados, no un formulario largo — en escritorio esta
  // bandera no importa, la regla que la usa vive dentro de esa media query.
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeCount = countActiveFilters(filters, showHomeFilters, rentOnly, showParking);

  useEffect(() => {
    db.getAmenities().then(setAmenities).catch(() => setAmenities([]));
  }, []);

  const handle = (field) => (e) => onChange({ ...filters, [field]: e.target.value });

  // Precio: el campo muestra comas (1,500,000) pero guarda solo los dígitos.
  const handlePrice = (field) => (e) => onChange({ ...filters, [field]: digitsOnly(e.target.value) });
  const rentMode = isRentMode(filters, rentOnly);
  const ranges = priceRangesFor(rentOnly ? "renta" : filters.operationType, filters.type || (countTypes?.length === 1 ? countTypes[0] : ""));
  const activeRange = activeRangeKey(ranges, filters.minPrice, filters.maxPrice);
  const rangeLabel = (range) => {
    if (range.min == null) return t("priceRanges.upTo", { max: formatCompactMXN(range.max) });
    if (range.max == null) return t("priceRanges.from", { min: formatCompactMXN(range.min) });
    return t("priceRanges.between", { min: formatCompactMXN(range.min), max: formatCompactMXN(range.max) });
  };
  // Tocar el rango activo lo quita; tocar otro reemplaza el precio capturado.
  const toggleRange = (range) =>
    onChange({
      ...filters,
      minPrice: activeRange === range.key || range.min == null ? "" : String(range.min),
      maxPrice: activeRange === range.key || range.max == null ? "" : String(range.max),
    });

  const toggleAmenity = (key) => {
    const current = filters.amenities || [];
    onChange({
      ...filters,
      amenities: current.includes(key) ? current.filter((a) => a !== key) : [...current, key],
    });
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
    // 524: en celular, cerrado, el panel es solo el botón «Filtros (n)» sin tarjeta alrededor (el título «Filtros» repetía
    // el del botón) y «Limpiar filtros» aparece solo si hay algo que limpiar: antes eran ~90 px de tarjeta casi vacía.
    <div className={`property-filters card${mobileOpen ? " is-open" : ""}`}>
      <div className="property-filters__header">
        <h2>{t("properties.filters")}</h2>
        <div className="property-filters__header-actions">
          <button type="button" className={`btn btn-outline btn-sm property-filters__clear${activeCount === 0 ? " is-idle" : ""}`} onClick={onClear} disabled={activeCount === 0}>
            {t("properties.clear")}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm property-filters__toggle"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? t("properties.hideFilters") : t("properties.showFilters")}
            {activeCount > 0 && <span className="property-filters__toggle-count">{activeCount}</span>}
          </button>
        </div>
      </div>

      <div className={`property-filters__body${mobileOpen ? " is-open" : ""}`}>

      <form className="form-field" onSubmit={handleCodeSearch}>
        <label htmlFor="filter-code">{t("properties.searchByCode")}</label>
        <div className="property-filters__code-row">
          <input
            id="filter-code"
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
        </div>
        {codeError && <span className="form-error">{t(codeError === "network" ? "properties.codeSearchError" : "properties.codeNotFound")}</span>}
      </form>

      {typeOptions.length > 0 && (
        <div className="form-field">
          <label htmlFor="filter-type">{t("properties.type")}</label>
          <select id="filter-type" value={filters.type} onChange={handle("type")}>
            <option value="">{t("hero.allTypes")}</option>
            {typeOptions.map((type) => (
              <option key={type} value={type}>
                {propertyTypeLabel(t, type)}
              </option>
            ))}
          </select>
        </div>
      )}

      {showOperation && (
        <div className="form-field">
          <label htmlFor="filter-operation">{t("properties.operationType")}</label>
          <select id="filter-operation" value={filters.operationType} onChange={handle("operationType")}>
            <option value="">{t("hero.allOperations")}</option>
            <option value="venta">{t("propertyOperation.venta")}</option>
            <option value="renta">{t("propertyOperation.renta")}</option>
          </select>
        </div>
      )}

      {rentMode && (
        <fieldset className="form-field property-filters__rent" data-testid="rent-filters">
          <legend>{t("rentFilters.title")}</legend>
          <label className="property-filters__amenity">
            <input type="checkbox" id="filter-furnished" checked={Boolean(filters.furnished)} onChange={(e) => onChange({ ...filters, furnished: e.target.checked })} />
            {t("rentFilters.furnished")}
          </label>
          <label className="property-filters__amenity">
            <input type="checkbox" id="filter-pets" checked={Boolean(filters.petsAllowed)} onChange={(e) => onChange({ ...filters, petsAllowed: e.target.checked })} />
            {t("rentFilters.pets")}
          </label>
          <div className="form-field">
            <label htmlFor="filter-max-deposit">{t("rentFilters.maxDeposit")}</label>
            <div className="property-filters__money">
              <span aria-hidden="true">$</span>
              <input id="filter-max-deposit" type="text" inputMode="numeric" autoComplete="off" placeholder="0" value={formatThousands(filters.maxDeposit)} onChange={handlePrice("maxDeposit")} />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="filter-max-lease">{t("rentFilters.maxLease")}</label>
            <select id="filter-max-lease" value={filters.maxLease || ""} onChange={handle("maxLease")}>
              <option value="">{t("rentFilters.anyLease")}</option>
              {RENT_LEASE_OPTIONS.map((months) => (
                <option key={months} value={String(months)}>{t("rentFilters.leaseMonths", { count: months })}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="filter-available-by">{t("rentFilters.availableBy")}</label>
            <input id="filter-available-by" type="date" value={filters.availableBy || ""} onChange={handle("availableBy")} />
          </div>
        </fieldset>
      )}

      <div className="form-field">
        <label htmlFor="filter-status">{t("properties.statusFilter")}</label>
        <select id="filter-status" value={filters.status || ""} onChange={handle("status")}>
          <option value="">{t("properties.statusDefault")}</option>
          <option value="disponible">{t("properties.statusOnlyAvailable")}</option>
          <option value="todas">{t("properties.statusAll")}</option>
        </select>
      </div>

      {showNaveTipo && (
        <div className="form-field">
          <label htmlFor="filter-nave-tipo">{t("properties.naveTipo")}</label>
          <select id="filter-nave-tipo" value={filters.tipoNave} onChange={handle("tipoNave")}>
            <option value="">{t("hero.allTypes")}</option>
            <option value="A">{t("naveTipo.A")}</option>
            <option value="B">{t("naveTipo.B")}</option>
          </select>
        </div>
      )}

      {/* 625: en la página de una colonia la zona ya la fija la dirección. */}
      {!hideZone && (
        <div className="form-field">
          <label htmlFor="filter-zone">{t("properties.zone")}</label>
          <ZoneCombobox id="filter-zone" name="zone" value={filters.zone} onChange={handle("zone")} zones={zones} onNeedZones={onNeedZones} counts={zoneTotalsByType} placeholder={t("hero.allZones")} />
        </div>
      )}

      <div className="form-field">
        <span className="property-filters__label" id="filter-price-label">{t("properties.priceRange")}</span>
        <div className="property-filters__ranges" role="group" aria-labelledby="filter-price-label">
          {ranges.map((range) => (
            <button
              key={range.key}
              type="button"
              className={`property-filters__range${activeRange === range.key ? " is-active" : ""}`}
              aria-pressed={activeRange === range.key}
              onClick={() => toggleRange(range)}
            >
              {rangeLabel(range)}
            </button>
          ))}
        </div>
      </div>

      <div className="form-row">
        <div className="form-field">
          <label htmlFor="filter-min-price">{t("properties.minPrice")}</label>
          <div className="property-filters__money">
            <span aria-hidden="true">$</span>
            <input id="filter-min-price" type="text" inputMode="numeric" autoComplete="off" placeholder="0" value={formatThousands(filters.minPrice)} onChange={handlePrice("minPrice")} />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="filter-max-price">{t("properties.maxPrice")}</label>
          <div className="property-filters__money">
            <span aria-hidden="true">$</span>
            <input id="filter-max-price" type="text" inputMode="numeric" autoComplete="off" placeholder={t("properties.noLimit")} value={formatThousands(filters.maxPrice)} onChange={handlePrice("maxPrice")} />
          </div>
        </div>
      </div>

      {/* 287: «Más filtros» arranca cerrado (antes `open`, que no ocultaba nada) y se abre solo si ya hay alguno de ellos aplicado. */}
      <details className="property-filters__more" open={hasMoreFiltersApplied(filters) || undefined}>
        <summary>{t("properties.moreFilters")}</summary>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="filter-min-area">{t("properties.minArea")}</label>
            <input id="filter-min-area" type="number" min="0" value={filters.minArea} onChange={handle("minArea")} />
          </div>
          <div className="form-field">
            <label htmlFor="filter-max-area">{t("properties.maxArea")}</label>
            <input id="filter-max-area" type="number" min="0" value={filters.maxArea} onChange={handle("maxArea")} />
          </div>
        </div>

        {showHomeFilters && (
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="filter-bedrooms">{t("properties.minBedrooms")}</label>
              <select id="filter-bedrooms" value={filters.minBedrooms} onChange={handle("minBedrooms")}>
                <option value="">{t("properties.anyValue")}</option>
                {MIN_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}+
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="filter-bathrooms">{t("properties.minBathrooms")}</label>
              <select id="filter-bathrooms" value={filters.minBathrooms} onChange={handle("minBathrooms")}>
                <option value="">{t("properties.anyValue")}</option>
                {MIN_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}+
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {(showHomeFilters || showParking) && (
          <div className="form-field">
            <label htmlFor="filter-parking">{t("properties.minParking")}</label>
            <select id="filter-parking" value={filters.minParking} onChange={handle("minParking")}>
              <option value="">{t("properties.anyValue")}</option>
              {MIN_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}+
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="form-field">
          {showHomeFilters && (
            <label className="property-filters__amenity">
              <input type="checkbox" checked={Boolean(filters.gated)} onChange={(e) => onChange({ ...filters, gated: e.target.checked })} />
              {t("properties.gatedOnly")}
            </label>
          )}
          <label className="property-filters__amenity">
            <input type="checkbox" checked={Boolean(filters.dropped)} onChange={(e) => onChange({ ...filters, dropped: e.target.checked })} />
            {t("properties.droppedOnly")}
          </label>
        </div>

        <div className="form-field">
          <label htmlFor="filter-credit">{t("properties.creditFilter")}</label>
          <select id="filter-credit" value={filters.credit || ""} onChange={handle("credit")}>
            <option value="">{t("properties.allCredits")}</option>
            {CREDIT_TYPES.map((credit) => (
              <option key={credit} value={credit}>{t(`propertyExtras.credit.${credit}`)}</option>
            ))}
          </select>
        </div>

        {showHomeFilters && amenities.length > 0 && (
          <fieldset className="form-field">
            <legend>{t("properties.amenities")}</legend>
            <div className="property-filters__amenities">
              {amenities.map((amenity) => (
                <label key={amenity.id} className="property-filters__amenity">
                  <input
                    type="checkbox"
                    checked={(filters.amenities || []).includes(amenity.key)}
                    onChange={() => toggleAmenity(amenity.key)}
                  />
                  {amenityLabel(t, i18n.language, amenity)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </details>

      <button type="button" className="btn btn-primary btn-block property-filters__view-results" onClick={() => setMobileOpen(false)}>
        {t("properties.viewResults")}
      </button>

      </div>
    </div>
  );
}
