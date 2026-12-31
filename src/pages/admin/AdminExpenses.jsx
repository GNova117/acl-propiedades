import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN } from "../../lib/format";
import { MUNICIPALITIES, PROFILES, TEMPLATE_CONCEPTS, computeBreakdown, creditRefund, rateText, toConceptFields, toReportItems, validateConcept } from "../../lib/expenseBreakdown";
import "./admin.css";
import "./AdminSalesReports.css"; // pestañas
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import MoneyInput from "../../components/MoneyInput";

const emptyForm = (municipality, profile) => ({ municipality, profile, name: "", kind: "fixed", base: "price", value: "", sort_order: 0 });

// Desglose de gastos por municipio y perfil (comprador / vendedor). Uso interno:
// los rubros y tarifas los captura el equipo aquí mismo y la pantalla solo
// calcula con los rubros del municipio y perfil elegidos, así un comprador nunca
// ve rubros de vendedor ni de otra plaza, y no existe ningún dato de utilidad.
export default function AdminExpenses() {
  const { t } = useTranslation();
  const [concepts, setConcepts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [municipality, setMunicipality] = useState("Torreón");
  const [profile, setProfile] = useState(PROFILES[0]);
  // 1068: el precio y el crédito escritos se conservan al salir de la pantalla.
  const [price, setPrice] = useState(() => sessionStorage.getItem("acl:gastos:precio") || "");
  const [credit, setCredit] = useState(() => sessionStorage.getItem("acl:gastos:credito") || "");
  useEffect(() => {
    sessionStorage.setItem("acl:gastos:precio", price);
    sessionStorage.setItem("acl:gastos:credito", credit);
  }, [price, credit]);
  const [houseName, setHouseName] = useState(""); // solo para el encabezado del PDF/copiado: no se guarda
  const [properties, setProperties] = useState([]);
  const [form, setForm] = useState(null); // { id?, ...campos } mientras se agrega o edita
  const [formError, setFormError] = useState("");
  const [view, setView] = useState("calc"); // 1069: «Calcular» para el cliente aparte de las «Tarifas» de toda la oficina
  const editingRates = view === "rates";
  const [copied, setCopied] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null); // { text, error }
  const [emailTo, setEmailTo] = useState("");
  const [emailStatus, setEmailStatus] = useState("idle"); // idle | sending | sent | error

  const load = () =>
    db
      .getExpenseConcepts()
      .then((rows) => {
        setConcepts(rows);
        setLoadError("");
      })
      .catch((err) => setLoadError(err.message || "Error"))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
    db.getProperties({})
      .then(setProperties)
      .catch(() => {});
  }, []);

  const propertyLabel = (p) => [p.code, p.title].filter(Boolean).join(" · ");
  // 1067: al elegir una casa de la lista se llenan su precio y su municipio.
  const chooseHouse = (value) => {
    setHouseName(value);
    const found = properties.find((p) => propertyLabel(p) === value);
    if (!found) return;
    if (Number(found.price) > 0) setPrice(String(found.price));
    const town = MUNICIPALITIES.find((m) => String(found.zone || "").includes(m));
    if (town) setMunicipality(town);
  };

  const breakdown = useMemo(
    () => computeBreakdown(concepts, { municipality, profile, price: Number(price) || 0, credit: Number(credit) || 0 }),
    [concepts, municipality, profile, price, credit]
  );

  // Solo aplica al comprador con crédito: lo que sobra del crédito después de
  // pagar la casa, menos los gastos de la operación, es lo que se le devuelve.
  const refund = useMemo(
    () => (profile === "comprador" && Number(credit) > 0 ? creditRefund({ price: Number(price) || 0, credit: Number(credit) || 0, totalExpenses: breakdown.total }) : null),
    [profile, price, credit, breakdown.total]
  );

  const refundSummaryLines = () =>
    !refund
      ? []
      : [
          { label: t("expenses.refund.surplus"), value: formatMXN(refund.surplus) },
          refund.refund > 0
            ? { label: t("expenses.refund.refund"), value: formatMXN(refund.refund) }
            : refund.shortfall > 0
              ? { label: t("expenses.refund.shortfall"), value: formatMXN(refund.shortfall) }
              : null,
        ].filter(Boolean);

  const submit = async (event) => {
    event.preventDefault();
    const errors = validateConcept(form);
    if (errors.name) return setFormError(t("expenses.errName"));
    if (errors.value) return setFormError(t("expenses.errValue"));
    try {
      await db.saveExpenseConcept(toConceptFields(form), form.id || null);
      setForm(null);
      setFormError("");
      load();
    } catch (err) {
      setFormError(t("expenses.saveError", { error: err.message || "Error" }));
    }
  };

  const remove = async (id) => {
    if (!await confirmDialog(t("expenses.confirmDelete"))) return;
    try {
      await db.deleteExpenseConcept(id);
      load();
    } catch (err) {
      notify(t("expenses.saveError", { error: err.message || "Error" }));
    }
  };

  const loadTemplate = async () => {
    if (!await confirmDialog(t("expenses.confirmTemplate", { municipality }))) return;
    const have = new Set(concepts.filter((c) => c.municipality === municipality).map((c) => `${c.profile}|${c.name}`));
    const rows = TEMPLATE_CONCEPTS.filter((c) => !have.has(`${c.profile}|${c.name}`)).map((c, i) => ({ ...c, municipality, sort_order: i }));
    if (rows.length === 0) return;
    try {
      await db.addExpenseConcepts(rows);
      load();
    } catch (err) {
      notify(t("expenses.saveError", { error: err.message || "Error" }));
    }
  };

  const copyText = async () => {
    const lines = [
      houseName.trim() ? t("expenses.copyHeaderHouse", { house: houseName.trim(), profile: t(`expenses.${profile}`), municipality }) : t("expenses.copyHeader", { profile: t(`expenses.${profile}`), municipality }),
      ...breakdown.rows.map((r) => `• ${r.name}: ${formatMXN(r.amount)}`),
      `${t("expenses.total")}: ${formatMXN(breakdown.total)}`,
      ...refundSummaryLines().map((l) => `${l.label}: ${l.value}`),
      t("expenses.copyNote"),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify(lines.join("\n"));
    }
  };

  const buildPdfData = () => {
    const priceValue = Number(price) || 0;
    const creditValue = Number(credit) || 0;
    return {
      title: t("expenses.pdf.title"),
      profileLine: `${t(`expenses.${profile}`)} · ${municipality}`,
      detailLines: [
        houseName.trim() && `${t("expenses.house")}: ${houseName.trim()}`,
        priceValue > 0 && `${t("expenses.price")}: ${formatMXN(priceValue)}`,
        profile === "comprador" && creditValue > 0 && `${t("expenses.creditAmount")}: ${formatMXN(creditValue)}`,
      ].filter(Boolean),
      generatedLine: t("expenses.pdf.generated", { date: new Date().toLocaleDateString(dateLocale(), { dateStyle: "long" }) }),
      colConcept: t("expenses.concept"),
      colRate: t("expenses.rate"),
      colAmount: t("expenses.amount"),
      totalLabel: t("expenses.total"),
      total: formatMXN(breakdown.total),
      summaryLines: refundSummaryLines(),
      note: t("expenses.copyNote"),
      empty: t("expenses.empty"),
      rows: breakdown.rows.map((r) => ({ name: r.name, rate: rateText(r, t), amount: formatMXN(r.amount) })),
    };
  };

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { downloadExpenseBreakdownPdf } = await import("../../lib/expenseBreakdownPdf");
      await downloadExpenseBreakdownPdf(buildPdfData(), `desglose-gastos-${profile}-${municipality}`);
    } catch (err) {
      notify(err.message || t("expenses.pdf.error"));
    } finally {
      setPdfBusy(false);
    }
  };

  // Uint8Array -> base64, por bloques (btoa truena con arreglos grandes si se
  // les hace spread de un jalón en String.fromCharCode).
  const bytesToBase64 = (bytes) => {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  const sendPdfByEmail = async () => {
    if (!emailTo.trim()) return;
    setEmailStatus("sending");
    try {
      const { buildExpenseBreakdownPdf } = await import("../../lib/expenseBreakdownPdf");
      const bytes = await buildExpenseBreakdownPdf(buildPdfData());
      await db.sendEmail({
        to: emailTo.trim(),
        subject: t("expenses.pdf.emailSubject"),
        html: `<p>${t("expenses.pdf.emailBody")}</p>`,
        attachment: { filename: `desglose-gastos-${profile}-${municipality}.pdf`, contentBase64: bytesToBase64(bytes) },
      });
      setEmailStatus("sent");
    } catch (err) {
      notify(err.message || t("expenses.pdf.emailError"));
      setEmailStatus("error");
    }
  };

  // Congela el desglose de ESTA casa tal como está ahora mismo (rubros con su
  // tarifa y monto exactos). Si más adelante cambia la tarifa de un rubro en el
  // catálogo, este registro se queda como está: es la copia de lo que se le
  // mostró a esa casa ese día.
  const saveReport = async () => {
    const house = houseName.trim();
    if (!house) return setSaveMessage({ text: t("expenses.houseRequired"), error: true });
    if (breakdown.rows.length === 0) return;
    setSavingReport(true);
    setSaveMessage(null);
    try {
      const matched = properties.find((p) => propertyLabel(p) === house);
      await db.saveExpenseReport({
        property_id: matched?.id || null,
        house_name: house,
        municipality,
        profile,
        price: Number(price) || null,
        credit: Number(credit) || null,
        total: breakdown.total,
        items: toReportItems(breakdown.rows),
      });
      setSaveMessage({ text: t("expenses.history.saved"), error: false });
    } catch (err) {
      setSaveMessage({ text: t("expenses.saveError", { error: err.message || "Error" }), error: true });
    } finally {
      setSavingReport(false);
    }
  };

  // 1074: las tarifas anteriores del rubro que se está editando.
  const [rateHistory, setRateHistory] = useState([]);
  const editingConcept = form?.id;
  useEffect(() => {
    setRateHistory([]);
    if (editingConcept) db.getExpenseConceptHistory(editingConcept).then(setRateHistory).catch(() => {});
  }, [editingConcept]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("expenses.title")}</h1>
          <p className="form-hint">{t("expenses.subtitle")}</p>
        </div>
      </div>

      {loadError && <p className="form-error" role="alert">{t("expenses.loadError", { error: loadError })}</p>}

      <div className="card" style={{ padding: "1rem", marginBottom: "1.25rem", display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <div className="form-field">
          <label htmlFor="ex-muni">{t("expenses.municipality")}</label>
          <select id="ex-muni" value={municipality} onChange={(e) => setMunicipality(e.target.value)}>
            {MUNICIPALITIES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ex-profile">{t("expenses.profile")}</label>
          <select id="ex-profile" value={profile} onChange={(e) => setProfile(e.target.value)}>
            {PROFILES.map((p) => (
              <option key={p} value={p}>
                {t(`expenses.${p}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ex-price">{t("expenses.price")}</label>
          <MoneyInput id="ex-price" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        {profile === "comprador" && (
          <div className="form-field">
            <label htmlFor="ex-credit">{t("expenses.credit")}</label>
            <MoneyInput id="ex-credit" value={credit} onChange={(e) => setCredit(e.target.value)} />
          </div>
        )}
        <div className="form-field">
          <label htmlFor="ex-house">{t("expenses.house")}</label>
          <input id="ex-house" type="text" list="ex-house-options" value={houseName} onChange={(e) => chooseHouse(e.target.value)} placeholder={t("expenses.housePlaceholder")} />
          <datalist id="ex-house-options">
            {properties.map((p) => (
              <option key={p.id} value={propertyLabel(p)} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="sr-tabs expenses-tabs" role="tablist">
        {["calc", "rates"].map((key) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} className={`sr-tab ${view === key ? "sr-tab--active" : ""}`} onClick={() => { setView(key); setForm(null); setFormError(""); }}>
            {t(`expenses.tabs.${key}`)}
          </button>
        ))}
      </div>
      {editingRates && <p className="form-hint">{t("expenses.ratesHint")}</p>}

      {/* En el teléfono cada rubro es una tarjeta (admin-table--cards; acomodo en admin.css, .admin-table--expenses). */}
      <div className="card admin-table-wrapper admin-table-wrapper--cards mb-2">
        <table className="admin-table admin-table--cards admin-table--expenses">
          <thead>
            <tr>
              <th>{t("expenses.concept")}</th>
              <th>{t("expenses.rate")}</th>
              <th>{t("expenses.amount")}</th>
              {editingRates && <th>{t("common.actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={editingRates ? 4 : 3}><LoadingState variant="rows" /></td>
              </tr>
            ) : breakdown.rows.length === 0 ? (
              <tr>
                <td colSpan={editingRates ? 4 : 3}>{t("expenses.empty")}</td>
              </tr>
            ) : (
              breakdown.rows.map((r) => (
                <tr key={r.id} className="admin-row">
                  <td className="cell-name">{r.name}</td>
                  <td className="cell-rate">{rateText(r, t)}</td>
                  <td className="cell-amount">{formatMXN(r.amount)}</td>
                  {editingRates && (
                  <td className="admin-table__actions cell-actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm({ ...r, value: String(r.value), vigente_desde: r.vigente_desde || "" })}>
                      {t("common.edit")}
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(r.id)}>
                      {t("common.delete")}
                    </button>
                  </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
          {breakdown.rows.length > 0 && (
            <tfoot>
              <tr>
                <th colSpan={2}>{t("expenses.total")}</th>
                <th colSpan={editingRates ? 2 : 1}>{formatMXN(breakdown.total)}</th>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {refund && (
        <div className="card" style={{ padding: "1rem", marginBottom: "0.5rem" }}>
          <p style={{ margin: "0 0 0.35rem" }}>
            {t("expenses.refund.surplus")}: <strong>{formatMXN(refund.surplus)}</strong>
          </p>
          {refund.refund > 0 ? (
            <p className="m-0">
              {t("expenses.refund.refund")}: <strong>{formatMXN(refund.refund)}</strong>
            </p>
          ) : refund.shortfall > 0 ? (
            <p className="m-0">
              {t("expenses.refund.shortfall")}: <strong>{formatMXN(refund.shortfall)}</strong>
            </p>
          ) : (
            <p className="form-hint m-0">
              {t("expenses.refund.exact")}
            </p>
          )}
          <p className="form-hint" style={{ margin: "0.35rem 0 0" }}>
            {t("expenses.refund.hint")}
          </p>
        </div>
      )}
      <p className="form-hint">{t("expenses.note")}</p>

      {/* Por grupos: primero lo que se le manda al cliente (copiar, PDF y el correo junto a su botón), luego armar los
          rubros y al final el historial. Antes eran siete botones sueltos y el correo quedaba separado de «Enviar». */}
      {/* A la vista lo de siempre (cargar rubros si no hay, enviar y guardar); lo demás en «Más». */}
      <div className="expenses-actions">
        {breakdown.rows.length === 0 && (
          <div className="expenses-actions__group">
            <button type="button" className="btn btn-primary" onClick={loadTemplate} title={t("expenses.templateHint")}>
              {t("expenses.loadTemplate", { municipality })}
            </button>
          </div>
        )}
        {editingRates ? (
          <div className="expenses-actions__group" data-write-only>
            <button type="button" className="btn btn-outline" onClick={() => setForm(emptyForm(municipality, profile))}>
              {t("expenses.add")}
            </button>
            {breakdown.rows.length > 0 && (
              <button type="button" className="btn btn-outline" onClick={loadTemplate} title={t("expenses.templateHint")}>
                {t("expenses.loadTemplate", { municipality })}
              </button>
            )}
          </div>
        ) : (
          <>
        <div className="expenses-actions__group">
          <button type="button" className={`btn ${breakdown.rows.length === 0 ? "btn-outline" : "btn-primary"}`} onClick={copyText} disabled={breakdown.rows.length === 0}>
            {copied ? `✓ ${t("expenses.copied")}` : t("expenses.copy")}
          </button>
        </div>
        <div className="expenses-actions__group expenses-actions__email">
          <input
            type="email"
            className="field-control"
            value={emailTo}
            onChange={(e) => {
              setEmailTo(e.target.value);
              setEmailStatus("idle");
            }}
            placeholder={t("expenses.pdf.emailPlaceholder")}
            aria-label={t("expenses.pdf.emailPlaceholder")}
          />
          <button type="button" className="btn btn-outline" onClick={sendPdfByEmail} disabled={breakdown.rows.length === 0 || !emailTo.trim() || emailStatus === "sending"}>
            {emailStatus === "sending" ? <span className="spinner" /> : null}
            {emailStatus === "sent" ? `✓ ${t("expenses.pdf.emailSent")}` : t("expenses.pdf.emailSend")}
          </button>
        </div>
        <div className="expenses-actions__group">
          <button type="button" className="btn btn-outline" onClick={saveReport} disabled={breakdown.rows.length === 0 || savingReport} title={t("expenses.history.saveHint")}>
            {savingReport ? <span className="spinner" /> : null}
            {t("expenses.history.save")}
          </button>
        </div>
            <details className="expenses-more">
              <summary className="btn btn-outline">{t("common.more")}</summary>
              <div className="expenses-actions__group">
                <button type="button" className="btn btn-outline" onClick={downloadPdf} disabled={breakdown.rows.length === 0 || pdfBusy}>
                  {pdfBusy ? <span className="spinner" /> : null}
                  {t("expenses.pdf.download")}
                </button>
                <Link to="/admin/gastos/historial" className="btn btn-outline">
                  {t("expenses.history.view")}
                </Link>
              </div>
            </details>
          </>
        )}
      </div>

      {saveMessage && <p className={saveMessage.error ? "form-error" : "form-hint"}>{saveMessage.text}</p>}

      {form && (
        <form className="card" style={{ padding: "1rem", display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }} onSubmit={submit}>
          {form.id && (
            <p className="form-hint" style={{ gridColumn: "1 / -1", marginTop: 0 }}>
              {t("expenses.lockedHint")}
            </p>
          )}
          <div className="form-field">
            <label htmlFor="ex-name">{t("expenses.name")}</label>
            <input id="ex-name" type="text" value={form.name} onChange={set("name")} readOnly={Boolean(form.id)} tabIndex={form.id ? -1 : 0} />
          </div>
          <div className="form-field">
            <label htmlFor="ex-kind">{t("expenses.kind")}</label>
            <select id="ex-kind" value={form.kind} onChange={set("kind")} disabled={Boolean(form.id)}>
              <option value="fixed">{t("expenses.fixed")}</option>
              <option value="percent">{t("expenses.percent")}</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="ex-value">{t("expenses.value")}</label>
            <input id="ex-value" type="number" min="0" step="any" inputMode="decimal" value={form.value} onChange={set("value")} autoFocus={Boolean(form.id)} />
          </div>
          {form.kind === "percent" && (
            <div className="form-field">
              <label htmlFor="ex-base">{t("expenses.base")}</label>
              <select id="ex-base" value={form.base} onChange={set("base")} disabled={Boolean(form.id)}>
                <option value="price">{t("expenses.basePrice")}</option>
                <option value="credit">{t("expenses.baseCredit")}</option>
              </select>
            </div>
          )}
          <div className="form-field">
            <label htmlFor="ex-since">{t("expenses.since")}</label>
            <input id="ex-since" type="date" value={form.vigente_desde || ""} onChange={set("vigente_desde")} />
          </div>
          {rateHistory.length > 0 && (
            <div style={{ gridColumn: "1 / -1" }}>
              <strong>{t("expenses.rateHistory")}</strong>
              <ul className="form-hint">
                {rateHistory.map((h) => (
                  <li key={h.id}>
                    {t("expenses.rateWas", {
                      value: h.kind === "percent" ? `${h.value} %` : formatMXN(h.value),
                      until: new Date(h.changed_at).toLocaleDateString("es-MX"),
                      by: h.changed_by || "—",
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {formError && <p className="form-error" style={{ gridColumn: "1 / -1" }}>{formError}</p>}
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: "0.5rem" }}>
            <button type="submit" className="btn btn-primary">
              {t("expenses.save")}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => { setForm(null); setFormError(""); }}>
              {t("expenses.cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
