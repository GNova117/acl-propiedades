import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN } from "../../lib/format";
import { computeMaterialsTotals } from "../../lib/materialsTotals";
import { sumExpenses } from "../../lib/propertyLog";
import { useAuth } from "../../context/useAuth.js";
import CommissionsCard from "../../components/CommissionsCard";
import { EMPTY_LIQUIDACION, computeLiquidacion, toLiquidacionPayload, toLiquidacionFormValues } from "../../lib/liquidacion";
import "./AdminPropertyLiquidacion.css";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { notify } from "../../lib/toast";
import { selectableAdvisors } from "../../lib/selectableAdvisors";
import MoneyInput from "../../components/MoneyInput";

export default function AdminPropertyLiquidacion() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { hasSection } = useAuth();

  const [property, setProperty] = useState(null);
  const [advisors, setAdvisors] = useState([]);
  const [remodelProject, setRemodelProject] = useState(null);
  const [gastosTotal, setGastosTotal] = useState(0); // suma de gastos de la bitácora, en vivo
  const [frozenPrice, setFrozenPrice] = useState(null);
  const [existing, setExisting] = useState(null); // registro guardado, null si aún no existe
  const [form, setForm] = useState(EMPTY_LIQUIDACION);
  const [history, setHistory] = useState([]); // 1083
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = () => {
    setLoading(true);
    setLoadError("");
    Promise.all([
      db.getPropertyById(id),
      db.getAdvisors(),
      db.getLiquidacionByProperty(id),
      db.getRemodelProjectByProperty(id),
      // Sin el apartado 'bitacora' RLS devuelve 0 filas; si la tabla aún no existe, falla —
      // en ambos casos la Utilidad sigue funcionando igual que antes, sin gastos.
      db.getExpenses(id).catch(() => []),
      db.getVentas().catch(() => []),
    ]).then(([propertyData, advisorsData, liquidacionData, remodelData, expensesData, ventas]) => {
      // 1080: si ya se vendió, el cálculo usa el precio de lista del día en que se registró la venta.
      const salePrice = ventas.find((v) => v.property_id === id)?.precio_lista ?? null;
      setFrozenPrice(salePrice);
      setProperty(propertyData);
      setAdvisors(advisorsData);
      setExisting(liquidacionData);
      const baseForm = toLiquidacionFormValues(liquidacionData);
      // El costo empieza vacío: sugerir el precio de venta dejaba la ganancia en cero.
      setForm(baseForm);
      setRemodelProject(remodelData);
      setGastosTotal(sumExpenses(expensesData.map((e) => ({ ...e, kind: "gasto" }))));
      setLoading(false);
    }).catch((err) => {
      setLoadError(err.message || "Error");
      setLoading(false);
    });
  };

  useEffect(load, [id]);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  // Precio de la propiedad: punto de partida real del cálculo (no una
  // simple referencia) — se sigue tomando en vivo de Propiedades, nunca se
  // captura a mano ni se guarda. De ahí se resta el costo de liquidación,
  // la devolución y la inversión para llegar al Subtotal.
  const propertyPrice = Number(frozenPrice ?? property?.price) || 0;

  // Inversión en remodelación sigue sin capturarse aquí: viene en vivo del
  // total de materiales del proyecto de remodelación vinculado.
  const inversionRemodelacion = useMemo(
    () => computeMaterialsTotals(remodelProject?.materials).grandTotalInternal,
    [remodelProject]
  );

  const breakdown = useMemo(
    () => computeLiquidacion({ ...form, precio_propiedad: propertyPrice, inversion_remodelacion: inversionRemodelacion, gastos_bitacora: gastosTotal }),
    [form, propertyPrice, inversionRemodelacion, gastosTotal]
  );

  const captador = advisors.find((a) => a.id === form.captador_id);
  const vendedor = advisors.find((a) => a.id === form.vendedor_id);

  const validate = () => {
    const next = {};
    if (!form.costo_total || Number(form.costo_total) <= 0) next.costo_total = t("contact.required");
    if (!form.captador_id) next.captador_id = t("contact.required");
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  useEffect(() => {
    db.getLiquidacionHistory(id).then(setHistory).catch(() => {});
  }, [id, existing]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setSaved(false);
    try {
      const payload = toLiquidacionPayload(form);
      const result = existing ? await db.updateLiquidacion(existing.id, payload) : await db.addLiquidacion(id, payload);
      setExisting(result);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (loadError)
    return (
      <div className="card empty-state">
        <p className="form-error" role="alert">{loadError}</p>
        <button type="button" className="btn btn-outline" onClick={load}>{t("common.retry")}</button>
      </div>
    );

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("liquidacion.title")}</h1>
          <p className="form-hint">{property?.title}</p>
          {existing?.usuario_actualizo && (
            <p className="form-hint">{t("liquidacion.lastChange", { who: existing.usuario_actualizo, when: new Date(existing.updated_at).toLocaleString("es-MX") })}</p>
          )}
        </div>
        <div className="admin-header__actions">
          <button type="button" className="btn btn-outline" onClick={() => window.print()}>
            {t("liquidacion.print")}
          </button>
          <Link to="/admin/propiedades" className="btn btn-outline">
            {t("common.close")}
          </Link>
        </div>
      </div>

      <div className="liquidacion-layout">
        <form className="card admin-form" onSubmit={handleSubmit} noValidate>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="liq-precio-propiedad">{t("liquidacionUi.price")}</label>
              <div id="liq-precio-propiedad" className="liquidacion-readonly">{formatMXN(propertyPrice)}</div>
              <span className="form-hint">
                {t(frozenPrice == null ? "liquidacion.autoFromProperty" : "liquidacion.frozenAtSale")}{" "}
                <Link to={`/admin/propiedades/${id}`}>{t("liquidacion.editInProperty")}</Link>
              </span>
            </div>
            <div className="form-field">
              <label htmlFor="liq-costo-total">{t("liquidacionUi.totalCost")}</label>
              <MoneyInput id="liq-costo-total" value={form.costo_total} onChange={handleChange("costo_total")} />
              {errors.costo_total && <span className="form-error">{errors.costo_total}</span>}
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="liq-devolucion">{t("liquidacionUi.refund")}</label>
              <MoneyInput id="liq-devolucion" value={form.devolucion_vendedor} onChange={handleChange("devolucion_vendedor")} />
            </div>
            <div className="form-field">
              <label htmlFor="liq-remodelacion">{t("liquidacionUi.investRemodel")}</label>
              <div id="liq-remodelacion" className="liquidacion-readonly">{formatMXN(inversionRemodelacion)}</div>
              <span className="form-hint">
                {remodelProject ? (
                  <>
                    {t("liquidacion.autoFromRemodel")}{" "}
                    <Link to={`/admin/remodelaciones/${remodelProject.id}`}>{t("liquidacion.editInRemodel")}</Link>
                  </>
                ) : (
                  t("liquidacion.noRemodelProject")
                )}
              </span>
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="liq-servicios">{t("liquidacionUi.investServices")}</label>
              <MoneyInput id="liq-servicios" value={form.inversion_servicios} onChange={handleChange("inversion_servicios")} />
            </div>
            <div className="form-field">
              <label htmlFor="liq-gastos">{t("liquidacion.expensesLabel")}</label>
              <div id="liq-gastos" className="liquidacion-readonly">{formatMXN(gastosTotal)}</div>
              <span className="form-hint">
                {t("liquidacion.autoFromLog")}{" "}
                {hasSection("bitacora") && <Link to={`/admin/propiedades/${id}/bitacora`}>{t("liquidacion.editInLog")}</Link>}
              </span>
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="liq-captador">{t("liquidacionUi.whoListed")}</label>
              <select id="liq-captador" value={form.captador_id} onChange={handleChange("captador_id")}>
                <option value="">—</option>
                {selectableAdvisors(advisors, form.captador_id).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {errors.captador_id && <span className="form-error">{errors.captador_id}</span>}
            </div>
            <div className="form-field">
              <label htmlFor="liq-vendedor">{t("liquidacionUi.whoSold")}</label>
              <select id="liq-vendedor" value={form.vendedor_id} onChange={handleChange("vendedor_id")}>
                <option value="">{t("liquidacion.sameAsCaptador")}</option>
                {selectableAdvisors(advisors, form.vendedor_id).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="liq-tasa-captacion">{t("liquidacionUi.listingPct")}</label>
              <input id="liq-tasa-captacion" type="number" min="0" max="100" value={form.tasa_comision_captacion} onChange={handleChange("tasa_comision_captacion")} />
            </div>
            <div className="form-field">
              <label htmlFor="liq-tasa-venta">{t("liquidacionUi.salePct")}</label>
              <input id="liq-tasa-venta" type="number" min="0" max="100" value={form.tasa_comision_venta} onChange={handleChange("tasa_comision_venta")} />
            </div>
            <div className="form-field">
              <label htmlFor="liq-tasa-gastos">% Gastos administrativos</label>
              <input id="liq-tasa-gastos" type="number" min="0" max="100" value={form.tasa_gastos_admin} onChange={handleChange("tasa_gastos_admin")} />
            </div>
          </div>

          {gastosTotal > 0 && (Number(form.inversion_servicios) > 0 || inversionRemodelacion > 0) && (
            <p className="form-hint" role="status">⚠ {t("liquidacion.doubleCountWarning")}</p>
          )}

          <div className="admin-form__actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : null}
              {saved ? "✓" : t("common.save")}
            </button>
          </div>
        </form>
        {history.length > 0 && (
          <details className="card admin-form">
            <summary>{t("liquidacion.changes")}</summary>
            <ul className="form-hint">
              {history.map((h) => (
                <li key={h.id}>
                  {new Date(h.changed_at).toLocaleString("es-MX")} · {h.changed_by || "—"} · {t("liquidacion.was")} {Object.entries(h.before || {}).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v ?? "—"}`).join(", ")}
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="card liquidacion-breakdown">
          <h2 className="profiling-section-title">{t("liquidacion.breakdownTitle")}</h2>
          <table className="liquidacion-breakdown__table">
            <tbody>
              <tr>
                <td>{t("liquidacionUi.price")}</td>
                <td>{formatMXN(propertyPrice)}</td>
              </tr>
              <tr>
                <td>{t("liquidacionUi.lessTotalCost")}</td>
                <td>−{formatMXN(form.costo_total || 0)}</td>
              </tr>
              <tr>
                <td>{t("liquidacionUi.lessRefund")}</td>
                <td>−{formatMXN(form.devolucion_vendedor || 0)}</td>
              </tr>
              <tr>
                <td>{t("liquidacionUi.lessInvest")}</td>
                <td>−{formatMXN(breakdown.inversion)}</td>
              </tr>
              {gastosTotal > 0 && (
                <tr>
                  <td>{t("liquidacion.expensesRow")}</td>
                  <td>−{formatMXN(gastosTotal)}</td>
                </tr>
              )}
              <tr className="liquidacion-breakdown__strong">
                <td>= Subtotal</td>
                <td>{formatMXN(breakdown.subtotal)}</td>
              </tr>
              <tr>
                <td>(−) Comisión de captación ({form.tasa_comision_captacion || 0}%)</td>
                <td>−{formatMXN(breakdown.comisionCaptacion)}</td>
              </tr>
              {!breakdown.mismaPersona && (
                <tr className="liquidacion-breakdown__sub">
                  <td>
                    → Comisión de venta ({form.tasa_comision_venta || 0}%){vendedor ? ` para ${vendedor.name}` : ""}
                  </td>
                  <td>−{formatMXN(breakdown.comisionVenta)}</td>
                </tr>
              )}
              <tr className="liquidacion-breakdown__sub">
                <td>
                  → Para {captador ? captador.name : "quien captó"}
                  {breakdown.mismaPersona ? " (captó y vendió, 100%)" : ""}
                </td>
                <td>{formatMXN(breakdown.montoCaptador)}</td>
              </tr>
              <tr className="liquidacion-breakdown__strong">
                <td>{t("liquidacionUi.officeProfit")}</td>
                <td>{formatMXN(breakdown.utilidadOficina)}</td>
              </tr>
              <tr>
                <td>(−) Gastos administrativos ({form.tasa_gastos_admin || 0}%)</td>
                <td>−{formatMXN(breakdown.gastosAdmin)}</td>
              </tr>
              <tr className="liquidacion-breakdown__total">
                <td>{t("liquidacionUi.netProfit")}</td>
                <td>{formatMXN(breakdown.utilidadNeta)}</td>
              </tr>
            </tbody>
          </table>
          <p className="form-hint">{t("liquidacion.disclaimer")}</p>
        </div>
      </div>

      {existing && <CommissionsCard propertyId={id} breakdown={breakdown} captadorId={form.captador_id} vendedorId={form.vendedor_id} advisors={advisors} />}
    </div>
  );
}
