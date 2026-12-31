import FilterSelect from "../../components/FilterSelect";
import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ClosedSales from "../../components/ClosedSales";
import MarketComparables from "../../components/MarketComparables";
import ValuationMap from "../../components/ValuationMap";
import { useAuth } from "../../context/useAuth.js";
import { db } from "../../lib/dataStore";
import { formatArea, formatMXN } from "../../lib/format";
import ZoneSelect from "../../components/ZoneSelect";
import { polygonAreaM2, polygonToLocalMeters } from "../../lib/geoArea";
import { ADJUSTMENT_KEYS, MAX_SPREAD_PCT, cleanAdjustments, estimateValue } from "../../lib/valuation";
import { downloadValuationPdf } from "../../lib/valuationPdf";
import { valuationPdfLabels, valuationRowToPdfData, valuationWhatsappUrl } from "../../lib/valuationShare";
import "./AdminValuation.css";
import "./admin.css";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";

const DEFAULT_SPREAD_PCT = 10;
const MAX_LEVELS = 10;
const round1 = (n) => Math.round(n * 10) / 10;

// Suma por tipo lo medido en el mapa. La construcción cuenta cada figura por
// sus niveles (planta baja + planta alta = 2 × la huella).
function measuredTotals(shapes) {
  const totals = { land: 0, built: 0 };
  for (const shape of shapes) {
    const area = polygonAreaM2(shape.points);
    totals[shape.kind] += shape.kind === "built" ? area * shape.levels : area;
  }
  return { land: round1(totals.land), built: round1(totals.built) };
}

// Huella digital de las figuras de un tipo, para saber si ese tipo cambió.
const shapesSignature = (shapes, kind) =>
  JSON.stringify(shapes.filter((s) => s.kind === kind).map((s) => [s.id, s.points, s.levels]));

const HISTORY_PAGE = 10;

export default function AdminValuation() {
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  const navigate = useNavigate();
  const [sendingToConstruccion, setSendingToConstruccion] = useState(null);
  const [zones, setZones] = useState([]);
  const prefill = useLocation().state?.prefill; // viene de Mensajes ("Estimar valor")
  const [zoneId, setZoneId] = useState("");
  const [shapes, setShapes] = useState([]);
  // Las superficies siempre son editables a mano; el mapa las rellena cuando se
  // dibuja. `fromMap` recuerda cuáles vienen del mapa para mostrar la etiqueta.
  const [areas, setAreas] = useState({ land: "", built: "" });
  const [fromMap, setFromMap] = useState({ land: false, built: false });
  const [spreadPct, setSpreadPct] = useState(String(DEFAULT_SPREAD_PCT));
  const [adjustments, setAdjustments] = useState({});
  const [downloading, setDownloading] = useState(false);
  const [reference, setReference] = useState("");
  const [history, setHistory] = useState([]);
  const [historySearch, setHistorySearch] = useState("");
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState(null);
  const [clients, setClients] = useState([]);
  const [properties, setProperties] = useState([]);
  const [clientId, setClientId] = useState("");
  const [propertyId, setPropertyId] = useState("");

  useEffect(() => {
    db.getZones().then((data) => {
      setZones(data);
      const wanted = prefill?.zoneName && data.find((z) => z.name === prefill.zoneName);
      if (wanted) setZoneId(wanted.id);
    }).catch(notifyLoadError);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a propósito: el efecto no debe repetirse por esto
  }, []);

  useEffect(() => {
    db.getClients().then(setClients).catch(() => setClients([]));
    db.getProperties().then(setProperties).catch(() => setProperties([]));
  }, []);

  useEffect(() => {
    db.getValuationEstimates().then(setHistory).catch(() => setHistory([]));
  }, []);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.reference) setReference(prefill.reference);
    if (prefill.landArea) setAreas((prev) => ({ ...prev, land: String(prefill.landArea) }));
    if (prefill.builtArea) setAreas((prev) => ({ ...prev, built: String(prefill.builtArea) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zone = zones.find((z) => z.id === zoneId);
  const landRate = Number(zone?.land_price_per_m2) || 0;
  const builtRate = Number(zone?.price_per_m2) || 0;

  // Solo se recalcula el tipo (terreno/construcción) cuyas figuras cambiaron:
  // si el asesor corrigió a mano el terreno (p. ej. con la escritura) y luego
  // dibuja la casa, el terreno no debe volver solo a la medida del mapa.
  const applyShapes = (nextShapes) => {
    const totals = measuredTotals(nextShapes);
    const nextAreas = {};
    const nextFromMap = {};
    for (const kind of ["land", "built"]) {
      const changed = shapesSignature(nextShapes, kind) !== shapesSignature(shapes, kind);
      const hasShapes = nextShapes.some((s) => s.kind === kind);
      if (!changed) continue;
      nextAreas[kind] = hasShapes ? String(totals[kind]) : fromMap[kind] ? "" : areas[kind];
      nextFromMap[kind] = hasShapes;
    }
    setShapes(nextShapes);
    setAreas((prev) => ({ ...prev, ...nextAreas }));
    setFromMap((prev) => ({ ...prev, ...nextFromMap }));
  };

  const setLevels = (shapeId, value) => {
    const levels = Math.min(MAX_LEVELS, Math.max(1, Math.floor(Number(value)) || 1));
    applyShapes(shapes.map((s) => (s.id === shapeId ? { ...s, levels } : s)));
  };

  const handleAreaChange = (kind) => (e) => {
    setAreas((prev) => ({ ...prev, [kind]: e.target.value }));
    setFromMap((prev) => ({ ...prev, [kind]: false }));
  };

  useEffect(() => {
    setSavedId(null);
  }, [areas, zoneId, spreadPct, adjustments, shapes, reference, clientId, propertyId]);

  const result = useMemo(
    () => estimateValue({ landArea: areas.land, builtArea: areas.built, landRate, builtRate, spreadPct, adjustments }),
    [areas, landRate, builtRate, spreadPct, adjustments]
  );

  const landArea = Number(areas.land) || 0;
  const builtArea = Number(areas.built) || 0;
  const hasArea = landArea > 0 || builtArea > 0;
  const tabulador = useMemo(
    () => (hasArea && zone ? { center: result.center, low: result.low, high: result.high, landValue: result.landValue } : null),
    [hasArea, zone, result]
  );
  const missing = [
    landArea > 0 && landRate === 0 ? t("valuation.landRate").toLowerCase() : null,
    builtArea > 0 && builtRate === 0 ? t("valuation.builtRate").toLowerCase() : null,
  ].filter(Boolean);

  const runPdf = async (data) => {
    setDownloading(true);
    try {
      await downloadValuationPdf(data, valuationPdfLabels(t));
    } catch (err) {
      notify(err.message || t("valuation.pdf.error"));
    } finally {
      setDownloading(false);
    }
  };

  const client = clients.find((c) => c.id === clientId);
  const clientById = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c])), [clients]);
  const propertyById = useMemo(() => Object.fromEntries(properties.map((p) => [p.id, p])), [properties]);

  const liveData = {
    zoneName: zone?.name,
    reference: reference.trim() || client?.name || "",
    landArea,
    builtArea,
    landRate,
    builtRate,
    spreadPct,
    result,
    shapes,
  };
  const handleDownload = () => runPdf(liveData);

  const openWhatsapp = (data, phone) =>
    window.open(valuationWhatsappUrl(data, phone, valuationPdfLabels(t)), "_blank", "noopener,noreferrer");

  // Al elegir una propiedad se preselecciona su zona (si existe como zona).
  const handlePropertyChange = (id) => {
    setPropertyId(id);
    const property = properties.find((p) => p.id === id);
    const match = property && zones.find((z) => z.name === property.zone);
    if (match) setZoneId(match.id);
  };

  // Punto de partida de un proyecto de Construcción: la figura ya la midió el
  // asesor aquí (sobre satelital), así que no tiene caso volver a trazarla a
  // mano en el editor — se manda como un solo cuarto ya cerrado.
  const handleUseInConstruccion = async (shape) => {
    setSendingToConstruccion(shape.id);
    try {
      const puntos = polygonToLocalMeters(shape.points);
      const kindLabel = t(shape.kind === "land" ? "valuation.kindLand" : "valuation.kindBuilt");
      const nombre = reference.trim() || client?.name || propertyById[propertyId]?.title || `${kindLabel} desde Valuación`;
      const id = await db.addConstruccionProyecto({
        nombre,
        cliente: client?.name || "",
        direccion: propertyById[propertyId]?.address || "",
      });
      const nivelId = crypto.randomUUID();
      await db.pushConstruccionProyecto({
        id,
        nombre,
        cliente: client?.name || null,
        direccion: propertyById[propertyId]?.address || null,
        niveles: [{ id: nivelId, nombre: "Planta baja" }],
        habitaciones: [
          {
            id: crypto.randomUUID(),
            nivelId,
            nombre: shape.kind === "built" ? "Contorno de Valuación" : "Terreno (Valuación)",
            tipo: shape.kind === "land" ? "exterior" : undefined,
            puntos,
            alturaM: 2.5,
            aberturas: [],
          },
        ],
        objetos: [],
      });
      navigate(`/admin/construccion/${id}`);
    } catch (err) {
      notify(err.message || "No se pudo crear el proyecto de Construcción.");
    } finally {
      setSendingToConstruccion(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const row = await db.addValuationEstimate({
        reference: reference.trim() || null,
        client_id: clientId || null,
        property_id: propertyId || null,
        zone_name: zone?.name || null,
        land_area: landArea,
        built_area: builtArea,
        land_rate: landRate,
        built_rate: builtRate,
        spread_pct: Number(spreadPct) || 0,
        adjustments: result.adjustmentPct || Object.keys(cleanAdjustments(adjustments)).length ? cleanAdjustments(adjustments) : null,
        land_value: result.landValue,
        built_value: result.builtValue,
        low: result.low,
        high: result.high,
        center: result.center,
        shapes,
      });
      setHistory((prev) => [row, ...prev]);
      setSavedId(row.id);
    } catch (err) {
      notify(err.message || t("valuation.history.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (!await confirmDialog(t("valuation.history.confirmDelete"))) return;
    try {
      await db.deleteValuationEstimate(row.id);
      setHistory((prev) => prev.filter((r) => r.id !== row.id));
    } catch (err) {
      notify(err.message || t("valuation.history.deleteError"));
    }
  };

  // Carga una valuación guardada en el formulario; al guardar queda como una nueva, la anterior no se toca.
  const openSaved = (row) => {
    const match = zones.find((z) => z.name === row.zone_name);
    setZoneId(match ? match.id : "");
    setShapes(Array.isArray(row.shapes) ? row.shapes : []);
    setAreas({ land: row.land_area ? String(row.land_area) : "", built: row.built_area ? String(row.built_area) : "" });
    setFromMap({ land: false, built: false });
    setSpreadPct(String(row.spread_pct ?? DEFAULT_SPREAD_PCT));
    setAdjustments(row.adjustments || {});
    setReference(row.reference || "");
    setClientId(row.client_id || "");
    setPropertyId(row.property_id || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const matchingHistory = history.filter((row) =>
    `${clientById[row.client_id]?.name || ""} ${row.reference || ""} ${row.zone_name || ""} ${propertyById[row.property_id]?.title || ""}`
      .toLowerCase()
      .includes(historySearch.trim().toLowerCase())
  );
  const shownHistory = matchingHistory.slice(0, historyLimit);

  const areaField = (kind, id, label) => (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="number" min="0" step="any" value={areas[kind]} onChange={handleAreaChange(kind)} />
      <span className="form-hint">{fromMap[kind] ? t("valuation.fromMap") : t("valuation.manual")}</span>
    </div>
  );

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("valuation.title")}</h1>
          <p className="form-hint">{t("valuation.subtitle")}</p>
        </div>
      </div>

      <div className="valuation-layout">
        <div className="valuation-layout__map">
          <div className="card valuation-card">
            <ValuationMap shapes={shapes} onShapesChange={applyShapes} />
          </div>

          <div className="card valuation-card">
            <h2 className="valuation-card__title">{t("valuation.figuresTitle")}</h2>
            {shapes.length === 0 ? (
              <p className="form-hint">{t("valuation.noFigures")}</p>
            ) : (
              <ul className="valuation-figures">
                {shapes.map((shape) => {
                  const footprint = polygonAreaM2(shape.points);
                  return (
                    <li key={shape.id} className="valuation-figures__item">
                      <span className={`valuation-figures__swatch valuation-figures__swatch--${shape.kind}`} aria-hidden="true" />
                      <span className="valuation-figures__name">
                        {t(shape.kind === "land" ? "valuation.kindLand" : "valuation.kindBuilt")}
                        <strong> {formatArea(Math.round(footprint))}</strong>
                      </span>
                      {shape.kind === "built" && (
                        <label className="valuation-figures__levels" title={t("valuation.levelsHint")}>
                          {t("valuation.levels")}
                          <input
                            type="number"
                            min="1"
                            max={MAX_LEVELS}
                            step="1"
                            value={shape.levels}
                            onChange={(e) => setLevels(shape.id, e.target.value)}
                          />
                        </label>
                      )}
                      {hasSection("construccion") && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={sendingToConstruccion === shape.id}
                          onClick={() => handleUseInConstruccion(shape)}
                          title="Crea un proyecto nuevo de Construcción con este contorno como primer cuarto"
                        >
                          {sendingToConstruccion === shape.id ? <span className="spinner" /> : null}
                          {t("valuation.useInConstruccion")}
                        </button>
                      )}
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => applyShapes(shapes.filter((s) => s.id !== shape.id))}>
                        {t("valuation.remove")}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="valuation-layout__side">
          <div className="card valuation-card">
            {zones.length === 0 ? (
              <p className="form-hint">{t("valuation.noZones")}</p>
            ) : (
              <>
                <div className="form-field">
                  <label htmlFor="val-zone">{t("valuation.zone")}</label>
                  <ZoneSelect id="val-zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)} zones={zones} valueKey="id" emptyLabel={t("valuation.chooseZone")} />
                </div>

                <dl className="valuation-rates" aria-label={t("valuation.zoneRates")}>
                  <div>
                    <dt>{t("valuation.landRate")}</dt>
                    <dd>
                      {formatMXN(landRate)} {t("valuation.perM2")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("valuation.builtRate")}</dt>
                    <dd>
                      {formatMXN(builtRate)} {t("valuation.perM2")}
                    </dd>
                  </div>
                </dl>
              </>
            )}

            <div className="form-row">
              {areaField("land", "val-land", t("valuation.landArea"))}
              {areaField("built", "val-built", t("valuation.builtArea"))}
            </div>

            <div className="form-row">
              <div className="form-field">
                <label htmlFor="val-client">{t("valuation.history.client")}</label>
                <FilterSelect id="val-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                  <option value="">{t("valuation.history.none")}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </FilterSelect>
              </div>
              <div className="form-field">
                <label htmlFor="val-property">{t("valuation.history.property")}</label>
                <FilterSelect id="val-property" value={propertyId} onChange={(e) => handlePropertyChange(e.target.value)}>
                  <option value="">{t("valuation.history.none")}</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </FilterSelect>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="val-reference">{t("valuation.history.reference")}</label>
              <input
                id="val-reference"
                type="text"
                maxLength={120}
                value={reference}
                placeholder={t("valuation.history.referencePlaceholder")}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="val-spread">{t("valuation.spread")}</label>
              <input
                id="val-spread"
                type="number"
                min="0"
                max={MAX_SPREAD_PCT}
                step="1"
                value={spreadPct}
                onChange={(e) => setSpreadPct(e.target.value)}
              />
            </div>

            <fieldset className="valuation-adjustments">
              <legend>{t("valuation.adjustments.title")}</legend>
              <div className="form-row">
                {ADJUSTMENT_KEYS.map((key) => (
                  <div className="form-field" key={key}>
                    <label htmlFor={`val-adj-${key}`}>{t(`valuation.adjustments.${key}`)}</label>
                    <input
                      id={`val-adj-${key}`}
                      type="number"
                      min={-MAX_SPREAD_PCT}
                      max={MAX_SPREAD_PCT}
                      step="1"
                      value={adjustments[key] ?? ""}
                      onChange={(e) => setAdjustments((prev) => ({ ...prev, [key]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
              <span className="form-hint">{t("valuation.adjustments.hint")}</span>
            </fieldset>
          </div>

          <div className="card valuation-result" aria-live="polite">
            <span className="valuation-result__label">{t("valuation.resultTitle")}</span>
            {hasArea && zone ? (
              <>
                <span className="valuation-result__range-label">{t("valuation.range")}</span>
                <span className="valuation-result__value">
                  {formatMXN(result.low)} – {formatMXN(result.high)}
                </span>
                <span className="valuation-result__center">
                  {t("valuation.center")}: <strong>{formatMXN(result.center)}</strong>
                </span>

                <dl className="valuation-result__breakdown" aria-label={t("valuation.breakdown")}>
                  {landArea > 0 && (
                    <div>
                      <dt>
                        {t("valuation.landRate")} · {formatArea(landArea)} × {formatMXN(landRate)}
                      </dt>
                      <dd>{formatMXN(result.landValue)}</dd>
                    </div>
                  )}
                  {builtArea > 0 && (
                    <div>
                      <dt>
                        {t("valuation.builtRate")} · {formatArea(builtArea)} × {formatMXN(builtRate)}
                      </dt>
                      <dd>{formatMXN(result.builtValue)}</dd>
                    </div>
                  )}
                  {result.adjustmentPct !== 0 && (
                    <div>
                      <dt>{t("valuation.adjustments.line", { pct: result.adjustmentPct > 0 ? `+${result.adjustmentPct}` : result.adjustmentPct })}</dt>
                      <dd>{formatMXN(result.adjustmentValue)}</dd>
                    </div>
                  )}
                </dl>

                {missing.length > 0 && (
                  <p className="valuation-result__warning" role="alert">
                    {t("valuation.missingRate", { what: missing.join(` ${t("valuation.and")} `) })}{" "}
                    {hasSection("zonas") && <Link to="/admin/zonas">{t("valuation.editRates")}</Link>}
                  </p>
                )}
              </>
            ) : (
              <p className="form-hint">{t("valuation.emptyResult")}</p>
            )}
            {hasArea && zone && (
              <div className="valuation-result__actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving || Boolean(savedId)}>
                  {saving ? <span className="spinner" /> : null}
                  {savedId ? t("valuation.history.saved") : t("valuation.history.save")}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleDownload} disabled={downloading}>
                  {downloading ? <span className="spinner" /> : null}
                  {t("valuation.pdf.download")}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => openWhatsapp(liveData, client?.phone)}>
                  {t("valuation.history.whatsapp")}
                </button>
              </div>
            )}
            <p className="valuation-result__disclaimer">{t("valuation.disclaimer")}</p>
          </div>
        </div>
      </div>

      <ClosedSales zoneName={zone?.name} builtArea={builtArea} />

      <MarketComparables
        zoneName={zone?.name}
        builtArea={builtArea}
        landArea={landArea}
        tabulador={tabulador}
      />

      <div className="card valuation-card valuation-history">
        <h2 className="valuation-card__title">{t("valuation.history.title")}</h2>
        {history.length > 0 && (
          <input type="search" className="field-control" value={historySearch} onChange={(e) => { setHistorySearch(e.target.value); setHistoryLimit(HISTORY_PAGE); }} placeholder={t("valuation.history.search")} aria-label={t("valuation.history.search")} />
        )}
        {history.length === 0 ? (
          <p className="form-hint">{t("valuation.history.empty")}</p>
        ) : (
          <ul className="valuation-history__list">
            {shownHistory.map((row) => (
              <li key={row.id} className="valuation-history__item">
                <div className="valuation-history__info">
                  <strong>{clientById[row.client_id]?.name || row.reference || t("valuation.history.noReference")}</strong>
                  <span className="form-hint">
                    {new Date(row.created_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" })}
                    {row.zone_name ? ` · ${row.zone_name}` : ""}
                    {propertyById[row.property_id] ? ` · ${propertyById[row.property_id].title}` : ""}
                    {clientById[row.client_id] && row.reference ? ` · ${row.reference}` : ""}
                    {row.created_by ? ` · ${row.created_by}` : ""}
                  </span>
                </div>
                <span className="valuation-history__range">
                  {formatMXN(row.low)} – {formatMXN(row.high)}
                </span>
                <div className="valuation-history__actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openSaved(row)}>
                    {t("valuation.history.open")}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={downloading} onClick={() => runPdf(valuationRowToPdfData(row))}>
                    {t("valuation.pdf.download")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openWhatsapp(valuationRowToPdfData(row), clientById[row.client_id]?.phone)}
                  >
                    {t("valuation.history.whatsapp")}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(row)}>
                    {t("valuation.remove")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {matchingHistory.length > shownHistory.length && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setHistoryLimit((n) => n + HISTORY_PAGE)}>
            {t("valuation.history.more", { count: matchingHistory.length - shownHistory.length })}
          </button>
        )}
      </div>
    </div>
  );
}
