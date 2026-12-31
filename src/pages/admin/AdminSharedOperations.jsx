import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN } from "../../lib/format";
import { propertyPath } from "../../lib/propertyUrl";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import { SHARED_ROLES, SHARED_STATUSES, nextStatuses, ourAmount, partnerAmount, sharedOperationFields, summarizeShared, validateSharedOperation } from "../../lib/sharedOperations";
import { confirmDialog, notify } from "../../lib/toast";
import LoadingState from "../../components/LoadingState";
import "./admin.css";

const NONE = [];
const EMPTY = { property_id: "", property_label: "", partner_name: "", partner_contact: "", role: "traen_comprador", partner_pct: "50", commission_amount: "", status: "en_proceso", paid_on: "", note: "", venta_id: "" };

// «Operaciones compartidas» (466): ventas o rentas que se cierran a medias con otra inmobiliaria o un asesor externo — con quién,
// cómo se reparte la comisión, cuánto se le debe y si ya se le pagó. Mismo apartado que las ventas (Reportes; la base decide).
export default function AdminSharedOperations() {
  const { t } = useTranslation();
  const opsQ = useQuery(queries.sharedOperations);
  const propertiesQ = useQuery(queries.properties);
  const ventas = useQuery(queries.ventas).data ?? NONE;
  const commissions = useQuery(queries.commissions).data ?? NONE;
  const rows = opsQ.data ?? NONE;
  const properties = propertiesQ.data ?? NONE;
  const [statusFilter, setStatusFilter] = useState("");
  const [editingId, setEditingId] = useState(null); // null = cerrado, "new" = alta
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => summarizeShared(rows), [rows]);
  const visible = useMemo(() => rows.filter((r) => !statusFilter || r.status === statusFilter), [rows, statusFilter]);
  const propertyOf = (id) => properties.find((p) => p.id === id);
  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const today = new Date().toLocaleDateString("en-CA");

  const open = (op, patch = {}) => {
    setErrors({});
    setEditingId(op ? op.id : "new");
    setForm(op ? { ...EMPTY, ...Object.fromEntries(Object.entries(op).map(([k, v]) => [k, v ?? ""])), ...patch } : EMPTY);
  };
  const close = () => { setEditingId(null); setErrors({}); };
  const move = (op, status) => open(op, { status, paid_on: status === "pagada" ? today : "" });

  const save = async (e) => {
    e.preventDefault();
    const found = validateSharedOperation(form, today);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      if (editingId === "new") await db.addSharedOperation(form);
      else await db.updateSharedOperation(editingId, form);
      notify(t("sharedOps.saved"));
      close();
      await opsQ.reload();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (op) => {
    if (!(await confirmDialog(t("sharedOps.deleteConfirm", { name: op.partner_name })))) return;
    try {
      await db.deleteSharedOperation(op.id);
      await opsQ.reload();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    }
  };

  const err = (field) => errors[field] && <p className="form-error" role="alert">{t(`sharedOps.errors.${errors[field]}`)}</p>;
  const preview = sharedOperationFields(form);

  // 1145: la venta registrada de la propiedad elegida y la comisión ya capturada, para no teclearla dos veces.
  const propertyVentas = ventas.filter((v) => v.property_id === form.property_id);
  const capturedCommission = commissions.filter((c) => c.property_id === form.property_id).reduce((sum, c) => sum + Number(c.amount || 0), 0);

  const downloadPdf = async (op) => {
    const { downloadContractPdf } = await import("../../lib/contractPdf");
    const property = propertyOf(op.property_id);
    await downloadContractPdf({
      title: t("sharedOps.pdfTitle"),
      placeDate: new Date().toLocaleDateString("es-MX", { dateStyle: "long" }),
      data: [
        [t("sharedOps.pdfPartner"), op.partner_name],
        [t("sharedOps.pdfProperty"), property?.title || op.property_label || "-"],
        [t("sharedOps.pdfRole"), t(`sharedOps.roles.${op.role}`)],
        [t("sharedOps.pdfTotal"), op.commission_amount == null ? "-" : formatMXN(op.commission_amount)],
        [t("sharedOps.pdfTheirs", { pct: op.partner_pct }), partnerAmount(op) == null ? "-" : formatMXN(partnerAmount(op))],
        [t("sharedOps.pdfOurs"), ourAmount(op) == null ? "-" : formatMXN(ourAmount(op))],
        [t("sharedOps.status"), t(`sharedOps.statuses.${op.status}`)],
        ...(op.paid_on ? [[t("sharedOps.paidOn"), op.paid_on]] : []),
      ],
      paragraphs: op.note ? [op.note] : [],
      signatures: [
        { label: "ACL Propiedades", name: "" },
        { label: op.partner_name, name: "" },
      ],
      fileName: `${t("sharedOps.pdfTitle")}_${op.partner_name}`,
    });
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("sharedOps.title")}</h1>
        <div className="admin-header__actions">
          <button type="button" className="btn btn-primary" data-write-only onClick={() => open(null)}>{t("sharedOps.add")}</button>
        </div>
      </div>
      <p className="form-hint">{t("sharedOps.hint")}</p>

      <div className="admin-stats" data-testid="shared-summary">
        <div className="card admin-stat"><strong>{formatMXN(summary.owed)}</strong><span>{t("sharedOps.owed")}</span></div>
        <div className="card admin-stat"><strong>{formatMXN(summary.paid)}</strong><span>{t("sharedOps.paid")}</span></div>
        <div className="card admin-stat"><strong>{summary.inProgress}</strong><span>{t("sharedOps.inProgress")}</span></div>
      </div>

      {editingId && (
        <form className="card admin-form shared-ops__form" onSubmit={save} noValidate data-testid="shared-form">
          <h2>{editingId === "new" ? t("sharedOps.add") : t("sharedOps.edit")}</h2>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="so-property">{t("sharedOps.property")}</label>
              <select id="so-property" value={form.property_id} onChange={set("property_id")}>
                <option value="">{t("sharedOps.otherProperty")}</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
              {err("property")}
            </div>
            {!form.property_id && (
              <div className="form-field">
                <label htmlFor="so-label">{t("sharedOps.propertyLabel")}</label>
                <input id="so-label" value={form.property_label} onChange={set("property_label")} maxLength={160} />
              </div>
            )}
          </div>
          {propertyVentas.length > 0 && (
            <div className="form-field">
              <label htmlFor="so-venta">{t("sharedOps.sale")}</label>
              <select id="so-venta" value={form.venta_id} onChange={set("venta_id")}>
                <option value="">{t("sharedOps.noSale")}</option>
                {propertyVentas.map((v) => <option key={v.id} value={v.id}>{v.fecha_venta}</option>)}
              </select>
            </div>
          )}
          {capturedCommission > 0 && String(form.commission_amount) !== String(capturedCommission) && (
            <p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setForm((prev) => ({ ...prev, commission_amount: String(capturedCommission) }))}>
                {t("sharedOps.useCommission", { amount: formatMXN(capturedCommission) })}
              </button>
            </p>
          )}
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="so-partner">{t("sharedOps.partner")}</label>
              <input id="so-partner" value={form.partner_name} onChange={set("partner_name")} maxLength={120} />
              {err("partner_name")}
            </div>
            <div className="form-field">
              <label htmlFor="so-contact">{t("sharedOps.contact")}</label>
              <input id="so-contact" value={form.partner_contact} onChange={set("partner_contact")} maxLength={160} placeholder={t("sharedOps.contactPlaceholder")} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="so-role">{t("sharedOps.role")}</label>
              <select id="so-role" value={form.role} onChange={set("role")}>
                {SHARED_ROLES.map((r) => <option key={r} value={r}>{t(`sharedOps.roles.${r}`)}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="so-pct">{t("sharedOps.pct")}</label>
              <input id="so-pct" type="number" min="1" max="100" step="0.5" value={form.partner_pct} onChange={set("partner_pct")} />
              {err("partner_pct")}
            </div>
            <div className="form-field">
              <label htmlFor="so-amount">{t("sharedOps.amount")}</label>
              <input id="so-amount" type="number" min="0" value={form.commission_amount} onChange={set("commission_amount")} />
              {err("commission_amount")}
            </div>
          </div>
          {preview.commission_amount != null && (
            <p className="form-hint" data-testid="shared-split">
              {t("sharedOps.split", { theirs: formatMXN(partnerAmount(preview)), ours: formatMXN(ourAmount(preview)) })}
            </p>
          )}
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="so-status">{t("sharedOps.status")}</label>
              <select id="so-status" value={form.status} onChange={set("status")}>
                {SHARED_STATUSES.map((s) => <option key={s} value={s}>{t(`sharedOps.statuses.${s}`)}</option>)}
              </select>
            </div>
            {form.status === "pagada" && (
              <div className="form-field">
                <label htmlFor="so-paid">{t("sharedOps.paidOn")}</label>
                <input id="so-paid" type="date" max={today} value={form.paid_on} onChange={set("paid_on")} />
                {err("paid_on")}
              </div>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="so-note">{t("sharedOps.note")}</label>
            <input id="so-note" value={form.note} onChange={set("note")} maxLength={500} />
          </div>
          <div className="admin-form__actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>{t("common.save")}</button>
            <button type="button" className="btn btn-outline" onClick={close}>{t("common.cancel")}</button>
          </div>
        </form>
      )}

      <div className="agenda-filters">
        <div className="form-field">
          <label htmlFor="so-filter">{t("sharedOps.status")}</label>
          <select id="so-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t("sharedOps.all")}</option>
            {SHARED_STATUSES.map((s) => <option key={s} value={s}>{t(`sharedOps.statuses.${s}`)}</option>)}
          </select>
        </div>
      </div>

      {opsQ.loading ? (
        <LoadingState variant="lines" />
      ) : visible.length === 0 ? (
        <p className="card empty-state">{t("sharedOps.empty")}</p>
      ) : (
        <ul className="shared-ops__list">
          {visible.map((op) => {
            const property = propertyOf(op.property_id);
            const theirs = partnerAmount(op);
            return (
              <li key={op.id} className="card shared-ops__item" data-testid="shared-row">
                <div>
                  <strong>{op.partner_name}</strong>{" "}
                  <span className={`badge ${op.status === "pagada" ? "badge-available" : op.status === "cancelada" ? "badge-sold" : "badge-reserved"}`}>{t(`sharedOps.statuses.${op.status}`)}</span>
                  <p className="form-hint">
                    {property ? <Link to={propertyPath(property)}>{property.title}</Link> : op.property_label || "—"}
                    {" · "}{t(`sharedOps.roles.${op.role}`)}
                    {op.partner_contact ? ` · ${op.partner_contact}` : ""}
                  </p>
                  <p>
                    {op.partner_pct} %{theirs != null ? ` → ${formatMXN(theirs)}` : ` · ${t("sharedOps.noAmount")}`}
                    {op.status === "pagada" && op.paid_on ? ` · ${t("sharedOps.paidOnShort", { date: op.paid_on })}` : ""}
                  </p>
                  {op.note && <p className="form-hint">{op.note}</p>}
                </div>
                <div className="shared-ops__actions">
                  {nextStatuses(op.status).map((s) => (
                    <button key={s} type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => move(op, s)}>{t(`sharedOps.moveTo.${s}`)}</button>
                  ))}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => downloadPdf(op)}>
                    {t("sharedOps.pdfDownload")}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => open(op)}>{t("common.edit")}</button>
                  <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => remove(op)}>{t("common.delete")}</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
