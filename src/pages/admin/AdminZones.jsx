import { useEffect, useMemo, useRef, useState } from "react";
import { suggestPricePerM2 } from "../../lib/zonePriceSuggestion";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN, propertyTypeLabel } from "../../lib/format";
import { applyPropertyTypeLabels } from "../../lib/propertyTypeLabels";
import InlineRename from "../../components/InlineRename";
import EnglishLabelField from "../../components/EnglishLabelField";
import { cityOfZone } from "../../lib/zones";
import { mergeDrafts } from "../../lib/mergeDrafts";
import { useLandingCities } from "../../lib/useLandingCities";
import "./admin.css";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";
import { STALE_PRICE_MONTHS, isPriceStale, priceAgeMonths } from "../../lib/testimonialMedia";
import { deletePrompt } from "../../lib/deletePrompt";
import MoneyInput from "../../components/MoneyInput";

const ZONES_PER_PAGE = 25; // 1089: una tabla con páginas en lugar de cientos de tarjetas

const normalize = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// 443: «Según N ventas en esta zona: $X/m²» con botón para usarlo (no se guarda hasta pulsar Guardar).
function SuggestionHint({ zoneName, kind, properties, current, onUse }) {
  const { t } = useTranslation();
  const suggestion = useMemo(() => suggestPricePerM2(properties, zoneName, kind), [properties, zoneName, kind]);
  if (!suggestion || Number(current) === suggestion.value) return null;
  return (
    <span className="form-hint">
      {t("zones.suggestion", { count: suggestion.count, value: formatMXN(suggestion.value) })}{" "}
      <button type="button" className="btn btn-link btn-sm" onClick={() => onUse(suggestion.value)}>
        {t("zones.useSuggestion")}
      </button>
    </span>
  );
}

export default function AdminZones() {
  const { t, i18n } = useTranslation();
  const { cities } = useLandingCities(); // 506
  const [zones, setZones] = useState([]);
  const [properties, setProperties] = useState([]);
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [drafts, setDrafts] = useState({});
  const draftsBase = useRef({}); // lo último que se leyó, para saber qué está sin guardar
  const [savingAll, setSavingAll] = useState(false);
  const [savedAll, setSavedAll] = useState(false);
  const [page, setPage] = useState(1);
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newLandPrice, setNewLandPrice] = useState("");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [newTypeLabel, setNewTypeLabel] = useState("");
  const [addingType, setAddingType] = useState(false);
  const [deletingTypeId, setDeletingTypeId] = useState(null);
  const [togglingTypeId, setTogglingTypeId] = useState(null);
  const [uploadingImageId, setUploadingImageId] = useState(null);
  const [newAmenityLabel, setNewAmenityLabel] = useState("");
  const [addingAmenity, setAddingAmenity] = useState(false);
  const [deletingAmenityId, setDeletingAmenityId] = useState(null);
  const [zoneSearch, setZoneSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [bulkPct, setBulkPct] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [newCity, setNewCity] = useState("");

  const load = () => {
    Promise.all([db.getZones(), db.getProperties({}), db.getPropertyTypes(), db.getAmenities()]).then(
      ([zoneData, propertyData, typeData, amenityData]) => {
        setZones(zoneData);
        setProperties(propertyData);
        setPropertyTypes(typeData);
        applyPropertyTypeLabels(typeData);
        setAmenities(amenityData);
        const fresh = Object.fromEntries(zoneData.map((z) => [z.id, { built: z.price_per_m2, land: z.land_price_per_m2 ?? 0 }]));
        const base = draftsBase.current;
        draftsBase.current = fresh;
        setDrafts((prev) => mergeDrafts(prev, base, fresh));
      }
    ).catch(notifyLoadError);
  };

  useEffect(load, []);

  const availableCities = cities.filter((city) => zones.some((z) => cityOfZone(z.name) === city));
  const staleCount = zones.filter((z) => isPriceStale(z.updated_at)).length; // 444: precios con más de 6 meses sin tocar
  const visibleZones = zones.filter((z) => {
    if (cityFilter && cityOfZone(z.name) !== cityFilter) return false;
    if (zoneSearch.trim() && !normalize(z.name).includes(normalize(zoneSearch.trim()))) return false;
    return true;
  });

  const propertyCountByZone = (zoneName) => properties.filter((p) => p.zone === zoneName).length;
  const propertyCountByType = (typeKey) => properties.filter((p) => p.type === typeKey).length;
  const propertyCountByAmenity = (key) => properties.filter((p) => (p.amenities || []).includes(key)).length;

  const pageCount = Math.max(1, Math.ceil(visibleZones.length / ZONES_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const pageZones = visibleZones.slice((currentPage - 1) * ZONES_PER_PAGE, currentPage * ZONES_PER_PAGE);

  const isDirty = (zone) => {
    const draft = drafts[zone.id];
    return Boolean(draft) && (Number(draft.built) !== Number(zone.price_per_m2) || Number(draft.land) !== Number(zone.land_price_per_m2 ?? 0));
  };
  const dirtyZones = zones.filter(isDirty);

  const handleSaveAll = async () => {
    setSavingAll(true);
    try {
      for (const zone of dirtyZones) {
        const draft = drafts[zone.id];
        // El precio de terreno solo viaja si cambió: así guardar la construcción
        // no falla en una base a la que aún no se le agregó esa columna.
        const landChanged = Number(draft.land) !== Number(zone.land_price_per_m2 ?? 0);
        await db.updateZonePrice(zone.id, draft.built, landChanged ? draft.land : undefined);
        draftsBase.current = { ...draftsBase.current, [zone.id]: draft };
      }
      setSavedAll(true);
      setTimeout(() => setSavedAll(false), 1500);
    } catch (err) {
      notify(err.message || "Error al guardar la zona");
    } finally {
      setSavingAll(false);
      load();
    }
  };

  const setDraft = (id, field, value) => setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));

  // Las propiedades guardan el nombre de la zona como texto: renombrarla las
  // renombra también (ver db.renameZone), así que se avisa antes si hay alguna.
  const handleRenameZone = async (zone, name) => {
    const inUse = propertyCountByZone(zone.name);
    if (inUse > 0 && !await confirmDialog(t("zones.renameConfirm", { count: inUse, name }))) return;
    const result = await db.renameZone(zone.id, name);
    const moved = result?.moved;
    // 504: se dice cuántas alertas y prospectos acompañaron el cambio (sin conteo si la base aún no tiene la 0148).
    if (moved && (moved.alerts > 0 || moved.prospects > 0)) notify(t("zones.renamedMoved", { alerts: moved.alerts, prospects: moved.prospects }));
    load();
  };

  const handleRenameType = async (type, label) => {
    await db.renamePropertyType(type.id, label);
    load();
  };

  // 172: nombre en inglés de la amenidad (para el sitio en inglés).
  const handleAmenityLabelEn = async (amenity, labelEn) => {
    await db.setAmenityLabelEn(amenity.id, labelEn);
    notify(t("englishLabel.saved"));
    load();
  };

  const handleRenameAmenity = async (amenity, label) => {
    await db.renameAmenity(amenity.id, label);
    load();
  };

  // Sube (o baja) de una vez los precios de las zonas de la ciudad elegida, con vista previa antes de guardar.
  const bulkTargets = cityFilter ? zones.filter((z) => cityOfZone(z.name) === cityFilter) : [];
  const scaled = (value, pct) => Math.round(Number(value || 0) * (1 + pct / 100));
  const applyBulk = async () => {
    const pct = Number(bulkPct);
    const sample = bulkTargets.slice(0, 3).map((z) => `${z.name}: ${formatMXN(z.price_per_m2)} → ${formatMXN(scaled(z.price_per_m2, pct))}`).join("\n");
    if (!await confirmDialog(t("zones.bulkConfirm", { pct: bulkPct, count: bulkTargets.length, city: cityFilter, sample }))) return;
    setBulkSaving(true);
    try {
      for (const z of bulkTargets) {
        const land = Number(z.land_price_per_m2 ?? 0);
        await db.updateZonePrice(z.id, scaled(z.price_per_m2, pct), land ? scaled(land, pct) : undefined);
      }
      setBulkPct("");
    } catch (err) {
      notify(err.message || t("zones.bulkError"));
    } finally {
      setBulkSaving(false);
      load();
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await db.addZone({ name: newCity ? `${newCity} - ${newName.trim()}` : newName, price_per_m2: newPrice, land_price_per_m2: newLandPrice });
      setNewName("");
      setNewPrice("");
      setNewLandPrice("");
      load();
    } catch (err) {
      notify(err.message || "Error al agregar la zona");
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (zone) => {
    if (!await confirmDialog(deletePrompt(t, zone.name))) return;
    setDeletingId(zone.id);
    try {
      await db.deleteZone(zone.id);
      load();
    } catch (err) {
      notify(err.message || "Error al eliminar la zona");
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddType = async (e) => {
    e.preventDefault();
    if (!newTypeLabel.trim()) return;
    setAddingType(true);
    try {
      await db.addPropertyType({ label: newTypeLabel });
      setNewTypeLabel("");
      load();
    } catch (err) {
      notify(err.message || "Error al agregar el tipo de propiedad");
    } finally {
      setAddingType(false);
    }
  };

  const handleDeleteType = async (type) => {
    if (!await confirmDialog(deletePrompt(t, type.label))) return;
    setDeletingTypeId(type.id);
    try {
      await db.deletePropertyType(type.id);
      load();
    } catch (err) {
      notify(err.message || "Error al eliminar el tipo de propiedad");
    } finally {
      setDeletingTypeId(null);
    }
  };

  const handleToggleTypeActive = async (type) => {
    setTogglingTypeId(type.id);
    try {
      await db.togglePropertyTypeActive(type.id, type.active === false);
      load();
    } catch (err) {
      notify(err.message || "Error al cambiar el estado del tipo de propiedad");
    } finally {
      setTogglingTypeId(null);
    }
  };

  const handleTypeImageChange = async (type, file) => {
    if (!file) return;
    setUploadingImageId(type.id);
    try {
      await db.updatePropertyTypeImage(type.id, file);
      load();
    } catch (err) {
      notify(err.message || "Error al subir la imagen");
    } finally {
      setUploadingImageId(null);
    }
  };

  const handleAddAmenity = async (e) => {
    e.preventDefault();
    if (!newAmenityLabel.trim()) return;
    setAddingAmenity(true);
    try {
      await db.addAmenity({ label: newAmenityLabel });
      setNewAmenityLabel("");
      load();
    } catch (err) {
      notify(err.message || "Error al agregar la amenidad");
    } finally {
      setAddingAmenity(false);
    }
  };

  const handleDeleteAmenity = async (amenity) => {
    if (!await confirmDialog(deletePrompt(t, amenity.label))) return;
    setDeletingAmenityId(amenity.id);
    try {
      await db.deleteAmenity(amenity.id);
      load();
    } catch (err) {
      notify(err.message || "Error al eliminar la amenidad");
    } finally {
      setDeletingAmenityId(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("admin.zones")}</h1>
      </div>
      <p className="form-hint mt-n2 mb-5">{t("zones.pricesDisclaimer")}</p>
      {staleCount > 0 && (
        <p className="zone-stale-notice" role="status" data-testid="zone-stale-notice">
          {t(staleCount === 1 ? "zones.staleNotice_one" : "zones.staleNotice_other", { count: staleCount, months: STALE_PRICE_MONTHS })}
        </p>
      )}

      <form data-write-only className="card admin-form" onSubmit={handleAdd} style={{ maxWidth: 480, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("admin.newZone")}</h2>
        <div className="form-field">
          <label htmlFor="zone-new-city">{t("zones.city")}</label>
          <select id="zone-new-city" value={newCity} onChange={(e) => setNewCity(e.target.value)}>
            <option value="">{t("zones.noCity")}</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="zone-new-name">{t("zones.name")}</label>
            <input id="zone-new-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={newCity ? t("zones.neighborhood") : "Matamoros"} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="zone-new-price">{t("zones.builtPricePerM2")}</label>
            <MoneyInput id="zone-new-price" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="zone-new-land-price">{t("zones.landPricePerM2")}</label>
            <input
              id="zone-new-land-price"
              type="number"
              min="0"
              value={newLandPrice}
              onChange={(e) => setNewLandPrice(e.target.value)}
            />
          </div>
        </div>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={adding || !newName.trim()}>
            {adding ? <span className="spinner" /> : null}
            {t("zones.add")}
          </button>
        </div>
      </form>

      {zones.length > 0 && (
        <div className="admin-zones-toolbar">
          <input
            type="search"
            className="field-control admin-zones-toolbar__search"
            placeholder={t("zones.search")}
            value={zoneSearch}
            onChange={(e) => {
              setZoneSearch(e.target.value);
              setPage(1);
            }}
            aria-label={t("zones.search")}
          />
          {availableCities.length > 0 && (
            <div className="admin-zones-toolbar__cities">
              <button
                type="button"
                className={`btn btn-sm ${cityFilter === "" ? "btn-primary" : "btn-outline"}`}
                onClick={() => {
                  setCityFilter("");
                  setPage(1);
                }}
              >
                {t("zones.allCities")}
              </button>
              {availableCities.map((city) => (
                <button
                  key={city}
                  type="button"
                  className={`btn btn-sm ${cityFilter === city ? "btn-primary" : "btn-outline"}`}
                  onClick={() => {
                    setCityFilter(city);
                    setPage(1);
                  }}
                >
                  {city}
                </button>
              ))}
            </div>
          )}
          <span className="form-hint">{t(visibleZones.length === 1 ? "zones.showingCount_one" : "zones.showingCount_other", { count: visibleZones.length })}</span>
        </div>
      )}

      {bulkTargets.length > 0 && (
        <div className="admin-zones-toolbar" data-write-only>
          <label htmlFor="zone-bulk">{t("zones.bulkLabel", { city: cityFilter })}</label>
          <input id="zone-bulk" type="number" step="0.5" min="-50" max="100" className="field-control" style={{ width: 100 }} value={bulkPct} onChange={(e) => setBulkPct(e.target.value)} />
          <button type="button" className="btn btn-outline btn-sm" onClick={applyBulk} disabled={bulkSaving || !Number(bulkPct) || Number(bulkPct) < -50 || Number(bulkPct) > 100}>
            {bulkSaving ? <span className="spinner" /> : null}
            {t("zones.bulkApply")}
          </button>
        </div>
      )}

      {pageZones.length > 0 && (
        <>
          {/* tabIndex: en pantallas angostas la tabla se desplaza y debe poder hacerse con teclado. */}
          <div className="admin-table-wrapper admin-table-wrapper--cards" tabIndex={0} role="region" aria-label={t("zones.tableLabel")}>
            <table className="admin-table admin-table--cards zones-table">
              <thead>
                <tr>
                  <th>{t("zones.name")}</th>
                  <th>{t("zones.builtPricePerM2")}</th>
                  <th>{t("zones.landPricePerM2")}</th>
                  <th>{t("zones.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pageZones.map((zone) => {
                  const inUse = propertyCountByZone(zone.name);
                  return (
                    <tr key={zone.id} className={isDirty(zone) ? "zones-table__row--dirty" : ""}>
                      <td data-label={t("zones.name")}>
                        <InlineRename value={zone.name} label={t("zones.name")} onSave={(name) => handleRenameZone(zone, name)} />
                        {cityOfZone(zone.name) && <span className="form-hint">{cityOfZone(zone.name)}</span>}
                      </td>
                      <td data-label={t("zones.builtPricePerM2")}>
                        <input
                          id={`zone-built-${zone.id}`}
                          className="field-control"
                          type="number"
                          min="0"
                          aria-label={`${t("zones.builtPricePerM2")} · ${zone.name}`}
                          value={drafts[zone.id]?.built ?? ""}
                          onChange={(e) => setDraft(zone.id, "built", e.target.value)}
                        />
                        <SuggestionHint zoneName={zone.name} kind="built" properties={properties} current={drafts[zone.id]?.built} onUse={(value) => setDraft(zone.id, "built", value)} />
                      </td>
                      <td data-label={t("zones.landPricePerM2")}>
                        <input
                          id={`zone-land-${zone.id}`}
                          className="field-control"
                          type="number"
                          min="0"
                          aria-label={`${t("zones.landPricePerM2")} · ${zone.name}`}
                          value={drafts[zone.id]?.land ?? ""}
                          onChange={(e) => setDraft(zone.id, "land", e.target.value)}
                        />
                        <SuggestionHint zoneName={zone.name} kind="land" properties={properties} current={drafts[zone.id]?.land} onUse={(value) => setDraft(zone.id, "land", value)} />
                      </td>
                      <td data-label={t("zones.status")}>
                        {zone.updated_at && (
                          <span className={`form-hint${isPriceStale(zone.updated_at) ? " zone-price-stale" : ""}`} data-testid="zone-price-date">
                            {t("zones.priceUpdated", { date: new Date(zone.updated_at).toLocaleDateString(i18n.language === "en" ? "en-US" : "es-MX", { day: "numeric", month: "short", year: "numeric" }) })}
                            {isPriceStale(zone.updated_at) && ` · ${t("zones.priceStale", { months: priceAgeMonths(zone.updated_at) })}`}
                          </span>
                        )}
                        <span className="form-hint">{t(inUse === 1 ? "zones.inUse_one" : "zones.inUse_other", { count: inUse })}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleDelete(zone)}
                          disabled={inUse > 0 || deletingId === zone.id}
                          title={inUse > 0 ? t("zones.cannotDelete") : undefined}
                        >
                          {t("common.delete")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <nav className="zones-table__pages" aria-label={t("zones.pages")}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1}>
                {t("zones.prevPage")}
              </button>
              <span className="form-hint">{t("zones.pageOf", { page: currentPage, total: pageCount })}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount}>
                {t("zones.nextPage")}
              </button>
            </nav>
          )}
          <div className="zones-table__save" data-write-only>
            <button type="button" className="btn btn-primary" onClick={handleSaveAll} disabled={savingAll || dirtyZones.length === 0} data-testid="zones-save-all">
              {savingAll ? <span className="spinner" /> : null}
              {savedAll ? "✓" : t("zones.saveAll", { count: dirtyZones.length })}
            </button>
          </div>
        </>
      )}

      <div className="admin-header mt-10">
        <h2 className="admin-header__section">{t("admin.propertyTypes")}</h2>
      </div>

      <form data-write-only className="card admin-form" onSubmit={handleAddType} style={{ maxWidth: 480, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("admin.newPropertyType")}</h2>
        <div className="form-field">
          <label htmlFor="type-new-name">{t("propertyTypesModule.name")}</label>
          <input id="type-new-name" value={newTypeLabel} onChange={(e) => setNewTypeLabel(e.target.value)} placeholder="Bodega" />
        </div>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={addingType || !newTypeLabel.trim()}>
            {addingType ? <span className="spinner" /> : null}
            {t("propertyTypesModule.add")}
          </button>
        </div>
      </form>

      <div className="admin-zones-grid">
        {propertyTypes.map((type) => {
          const inUse = propertyCountByType(type.key);
          const isActive = type.active !== false;
          return (
            <div key={type.id} className="card admin-zone-card">
              {type.image_url && <img src={type.image_url} alt="" className="admin-zone-card__thumb" />}
              <InlineRename
                value={propertyTypeLabel(t, type.key)}
                editValue={type.label}
                label={t("propertyTypesModule.name")}
                onSave={(label) => handleRenameType(type, label)}
              />
              <p className="form-hint">{t(inUse === 1 ? "propertyTypesModule.inUse_one" : "propertyTypesModule.inUse_other", { count: inUse })}</p>

              <label className="btn btn-outline btn-sm" style={{ marginBottom: "0.6rem", display: "inline-block" }}>
                {uploadingImageId === type.id ? <span className="spinner" /> : t("propertyTypesModule.changeImage")}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => handleTypeImageChange(type, e.target.files?.[0])}
                  disabled={uploadingImageId === type.id}
                />
              </label>

              <div className="admin-zone-card__row">
                <button
                  type="button"
                  className={`badge ${isActive ? "badge-available" : "badge-sold"}`}
                  onClick={() => handleToggleTypeActive(type)}
                  disabled={togglingTypeId === type.id}
                >
                  {isActive ? t("common.active") : t("propertyTypesModule.comingSoon")}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleDeleteType(type)}
                  disabled={inUse > 0 || deletingTypeId === type.id}
                  title={inUse > 0 ? t("propertyTypesModule.cannotDelete") : undefined}
                >
                  {t("common.delete")}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="admin-header mt-10">
        <h2 className="admin-header__section">{t("admin.amenities")}</h2>
      </div>

      <form data-write-only className="card admin-form" onSubmit={handleAddAmenity} style={{ maxWidth: 480, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("admin.newAmenity")}</h2>
        <div className="form-field">
          <label htmlFor="amenity-new-name">{t("properties.amenities")}</label>
          <input id="amenity-new-name" value={newAmenityLabel} onChange={(e) => setNewAmenityLabel(e.target.value)} placeholder="Alberca" />
        </div>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={addingAmenity || !newAmenityLabel.trim()}>
            {addingAmenity ? <span className="spinner" /> : null}
            {t("admin.newAmenity")}
          </button>
        </div>
      </form>

      <div className="admin-zones-grid">
        {amenities.map((amenity) => {
          const inUse = propertyCountByAmenity(amenity.key);
          return (
            <div key={amenity.id} className="card admin-zone-card">
              <InlineRename value={amenity.label} label={t("properties.amenities")} onSave={(label) => handleRenameAmenity(amenity, label)} />
              <EnglishLabelField value={amenity.label_en} onSave={(labelEn) => handleAmenityLabelEn(amenity, labelEn)} />
              <p className="form-hint">{t(inUse === 1 ? "propertyTypesModule.inUse_one" : "propertyTypesModule.inUse_other", { count: inUse })}</p>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => handleDeleteAmenity(amenity)}
                disabled={inUse > 0 || deletingAmenityId === amenity.id}
                title={inUse > 0 ? t("propertyTypesModule.cannotDelete") : undefined}
              >
                {t("common.delete")}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
