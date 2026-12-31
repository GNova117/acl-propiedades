import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN } from "../../lib/format";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError, tryAction } from "../../lib/loadError";
import { DEFAULT_RISE_THRESHOLD_PCT, latestPriceChanges, priceRises } from "../../lib/materialPrices";
import { mergeDrafts } from "../../lib/mergeDrafts";
import { deletePrompt } from "../../lib/deletePrompt";
import MoneyInput from "../../components/MoneyInput";

const THRESHOLD_KEY = "acl_material_rise_pct";
const readThreshold = () => {
  try {
    const n = Number(localStorage.getItem(THRESHOLD_KEY));
    return n > 0 && n <= 1000 ? n : DEFAULT_RISE_THRESHOLD_PCT;
  } catch {
    return DEFAULT_RISE_THRESHOLD_PCT;
  }
};

export default function AdminMaterialsCatalog() {
  const { t } = useTranslation();
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]); // 452: cambios de precio
  const [threshold, setThreshold] = useState(readThreshold);
  const [loading, setLoading] = useState(true);
  const [laborItems, setLaborItems] = useState([]);
  const [laborDrafts, setLaborDrafts] = useState({});
  const laborBase = useRef({}); // lo último que se leyó, para saber qué está sin guardar
  const [savingLaborId, setSavingLaborId] = useState(null);
  const [savedLaborId, setSavedLaborId] = useState(null);
  const [deletingLaborId, setDeletingLaborId] = useState(null);
  const [newLaborConcepto, setNewLaborConcepto] = useState("");
  const [newLaborUnidad, setNewLaborUnidad] = useState("");
  const [newLaborPrecio, setNewLaborPrecio] = useState("");
  const [addingLabor, setAddingLabor] = useState(false);

  const load = () => {
    setLoading(true);
    db.getMaterialsCatalog().then((data) => {
      setItems(data);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
    Promise.resolve(db.getMaterialPriceHistory()).then(setHistory).catch(() => setHistory([]));
    db.getLaborCatalog().then((data) => {
      setLaborItems(data);
      const fresh = Object.fromEntries(data.map((item) => [item.id, item.precio_unitario ?? ""]));
      const base = laborBase.current;
      laborBase.current = fresh;
      setLaborDrafts((prev) => mergeDrafts(prev, base, fresh));
    }).catch(notifyLoadError);
  };

  useEffect(load, []);
  // 1095: el porcentaje es de toda la oficina; lo guardado en el navegador queda de respaldo.
  useEffect(() => {
    db.getSiteSetting("material_rise_threshold")
      .then((value) => value?.pct > 0 && setThreshold(Number(value.pct)))
      .catch(() => {});
  }, []);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const categories = [...new Set(items.map((m) => m.category).filter(Boolean))].sort();
  const plain = (v) => String(v || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const visible = items.filter((m) => (!category || m.category === category) && plain(m.name).includes(plain(search.trim())));

  // 452: el último cambio de precio de cada material y las alzas que pasan del umbral.
  const changes = useMemo(() => latestPriceChanges(history), [history]);
  const rises = useMemo(() => priceRises(history, threshold), [history, threshold]);
  const nameOf = (materialId) => items.find((m) => m.id === materialId)?.name || "";
  const changeThreshold = (value) => {
    const n = Math.min(1000, Math.max(0, Number(value) || 0));
    setThreshold(n || DEFAULT_RISE_THRESHOLD_PCT);
    try {
      localStorage.setItem(THRESHOLD_KEY, String(n || DEFAULT_RISE_THRESHOLD_PCT));
    } catch {
      /* sin almacenamiento: vale para esta visita */
    }
    Promise.resolve(db.saveSiteSetting("material_rise_threshold", { pct: n || DEFAULT_RISE_THRESHOLD_PCT })).catch(() => {
      /* sin permiso o sin SQL 0176: queda en este navegador */
    });
  };

  const handleDelete = async (id) => {
    if (!await confirmDialog(deletePrompt(t, items.find((row) => row.id === id)?.name))) return;
    await tryAction(() => db.deleteMaterialCatalogItem(id));
    load();
  };

  const handleAddLabor = async (e) => {
    e.preventDefault();
    if (!newLaborConcepto.trim()) return;
    setAddingLabor(true);
    try {
      await db.addLaborCatalogItem({ concepto: newLaborConcepto, unidad: newLaborUnidad, precio_unitario: newLaborPrecio });
      setNewLaborConcepto("");
      setNewLaborUnidad("");
      setNewLaborPrecio("");
      load();
    } catch (err) {
      notify(err.message || "Error al agregar el concepto de mano de obra");
    } finally {
      setAddingLabor(false);
    }
  };

  const handleSaveLaborPrice = async (item) => {
    setSavingLaborId(item.id);
    try {
      await db.updateLaborPrice(item.id, laborDrafts[item.id]);
      laborBase.current = { ...laborBase.current, [item.id]: laborDrafts[item.id] };
      setSavedLaborId(item.id);
      setTimeout(() => setSavedLaborId(null), 1500);
      load();
    } finally {
      setSavingLaborId(null);
    }
  };

  const handleDeleteLabor = async (id) => {
    if (!await confirmDialog(deletePrompt(t, laborItems.find((row) => row.id === id)?.name))) return;
    setDeletingLaborId(id);
    try {
      await db.deleteLaborCatalogItem(id);
      load();
    } finally {
      setDeletingLaborId(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("materialsCatalog.title")}</h1>
        <Link to="/admin/materiales/nuevo" className="btn btn-primary">
          {t("admin.newMaterialCatalogItem")}
        </Link>
      </div>

      <p className="form-hint mb-5">
        {t("materialsCatalog.subtitle")}
      </p>

      <section className="card material-rises" data-testid="material-rises" aria-labelledby="material-rises-title">
        <div className="material-rises__head">
          <h2 id="material-rises-title">{t("materialsCatalog.rises.title")}</h2>
          <div className="form-field material-rises__threshold">
            <label htmlFor="rise-threshold">{t("materialsCatalog.rises.threshold")}</label>
            <input id="rise-threshold" type="number" min="1" max="1000" step="1" value={threshold} onChange={(e) => changeThreshold(e.target.value)} />
          </div>
        </div>
        {rises.length === 0 ? (
          <p className="form-hint">{t("materialsCatalog.rises.none", { pct: threshold })}</p>
        ) : (
          <ul className="material-rises__list">
            {rises.map((rise) => (
              <li key={rise.materialId}>
                <strong>{nameOf(rise.materialId) || t("materialsCatalog.rises.deleted")}</strong>{" "}
                <span className="badge badge-sold">{t("materialsCatalog.rises.pct", { pct: rise.pct })}</span>{" "}
                <span className="form-hint">{formatMXN(rise.from)} → {formatMXN(rise.to)} · {new Date(rise.at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="form-hint">{t("materialsCatalog.rises.hint")}</p>
      </section>

      <div className="agenda-filters">
        <div className="form-field">
          <label htmlFor="mat-search">{t("common.search")}</label>
          <input id="mat-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="mat-category">{t("remodelCalculator.category")}</label>
          <select id="mat-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t("materialsCatalog.allCategories")}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("materialsCatalog.name")}</th>
              <th>{t("remodelCalculator.category")}</th>
              <th>{t("remodelCalculator.unit")}</th>
              <th>{t("remodelCalculator.unitPriceInternal")}</th>
              <th>{t("remodelCalculator.unitPriceExternal")}</th>
              <th>{t("common.status")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7}><LoadingState variant="rows" /></td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={7}>{t("materialsCatalog.noResults")}</td>
              </tr>
            ) : (
              visible.map((item) => (
                <tr key={item.id}>
                  <td style={{ whiteSpace: "normal" }}>
                    {item.name}
                    {item.consumption_rate != null && item.consumption_basis && (
                      <span className="form-hint d-block m-0">
                        {t("materialsCatalog.consumptionRate")}: {item.consumption_rate} / {t(`materialsCatalog.consumptionBasisOptions.${item.consumption_basis}`)}
                      </span>
                    )}
                  </td>
                  <td>{item.category}</td>
                  <td>{item.unit}</td>
                  <td>
                    {item.unit_price_internal != null ? formatMXN(item.unit_price_internal) : "—"}
                    {changes.get(item.id) && (
                      <span className={`badge ${changes.get(item.id).pct > 0 ? "badge-sold" : "badge-available"} material-change`} data-testid="material-change" title={t("materialsCatalog.rises.was", { from: formatMXN(changes.get(item.id).from) })}>
                        {changes.get(item.id).pct > 0 ? "▲" : "▼"} {Math.abs(changes.get(item.id).pct)} %
                      </span>
                    )}
                  </td>
                  <td>{item.unit_price_external != null ? formatMXN(item.unit_price_external) : "—"}</td>
                  <td>
                    <span className={`badge ${item.active !== false ? "badge-available" : "badge-sold"}`}>
                      {item.active !== false ? t("common.active") : t("common.inactive")}
                    </span>
                  </td>
                  <td className="admin-table__actions">
                    <Link to={`/admin/materiales/${item.id}`} className="btn btn-outline btn-sm">
                      {t("common.edit")}
                    </Link>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(item.id)}>
                      {t("common.delete")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-header mt-10">
        <h2 className="admin-header__section">{t("laborCatalog.title")}</h2>
      </div>
      <p className="form-hint mb-5">{t("laborCatalog.subtitle")}</p>

      <form className="card admin-form" onSubmit={handleAddLabor} style={{ maxWidth: 640, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("laborCatalog.new")}</h2>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="labor-new-concepto">{t("laborCatalog.concepto")}</label>
            <input id="labor-new-concepto" value={newLaborConcepto} onChange={(e) => setNewLaborConcepto(e.target.value)} placeholder="Instalación de piso laminado" />
          </div>
          <div className="form-field">
            <label htmlFor="labor-new-unidad">{t("laborCatalog.unidad")}</label>
            <input id="labor-new-unidad" value={newLaborUnidad} onChange={(e) => setNewLaborUnidad(e.target.value)} placeholder="m², ml, pieza..." />
          </div>
          <div className="form-field">
            <label htmlFor="labor-new-precio">{t("laborCatalog.precioUnitario")}</label>
            <MoneyInput id="labor-new-precio" value={newLaborPrecio} onChange={(e) => setNewLaborPrecio(e.target.value)} />
          </div>
        </div>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={addingLabor || !newLaborConcepto.trim()}>
            {addingLabor ? <span className="spinner" /> : null}
            {t("laborCatalog.add")}
          </button>
        </div>
      </form>

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("laborCatalog.concepto")}</th>
              <th>{t("laborCatalog.unidad")}</th>
              <th>{t("laborCatalog.precioUnitario")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {laborItems.length === 0 ? (
              <tr>
                <td colSpan={4}>{t("laborCatalog.noResults")}</td>
              </tr>
            ) : (
              laborItems.map((item) => (
                <tr key={item.id}>
                  <td>{item.concepto}</td>
                  <td>{item.unidad || "—"}</td>
                  <td>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      <input
                        type="number"
                        min="0"
                        value={laborDrafts[item.id] ?? ""}
                        onChange={(e) => setLaborDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        style={{ width: "110px" }}
                      />
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSaveLaborPrice(item)} disabled={savingLaborId === item.id}>
                        {savedLaborId === item.id ? "✓" : t("common.save")}
                      </button>
                    </div>
                  </td>
                  <td className="admin-table__actions">
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteLabor(item.id)} disabled={deletingLaborId === item.id}>
                      {t("common.delete")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
