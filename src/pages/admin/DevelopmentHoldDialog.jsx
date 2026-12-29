import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN } from "../../lib/format";
import { holdState, validateHold } from "../../lib/offers";
import { reservationDueDate } from "../../lib/paymentPlans";
import { confirmDialog } from "../../lib/toast";
import "../../components/PropertyProspectsModal.css";
import "../../components/PropertyOffersModal.css";
import MoneyInput from "../../components/MoneyInput";

const dateLabel = (iso, lang) => new Date(`${iso}T00:00:00`).toLocaleDateString(lang?.startsWith("en") ? "en-US" : "es-MX", { day: "numeric", month: "short", year: "numeric" });
const errorText = (t, err) => {
  const match = /^hold:(\w+)$/.exec(String(err?.message || ""));
  return match ? t(`developments.admin.holds.errors.${match[1]}`, { defaultValue: t(`offers.errors.hold.${match[1]}`, { defaultValue: t("offers.errors.generic") }) }) : err?.message || t("offers.errors.generic");
};

// Apartado de una unidad de un desarrollo (desde la lista de unidades del formulario): quién la apartó, cuánto y hasta
// cuándo, y cerrarlo (se concretó → vendida; liberar → disponible). Si no hay uno vigente, el formulario para registrarlo,
// con el monto y la fecha límite del desarrollo ya puestos. Va en un portal porque el formulario del desarrollo lo envuelve
// (no se anidan formularios), y su envío no sube al del desarrollo. `onChanged()` avisa para recargar apartados y estatus.
export default function DevelopmentHoldDialog({ development, unit, title, holds, onClose, onChanged }) {
  const { t, i18n } = useTranslation();
  const today = new Date().toLocaleDateString("en-CA");
  const [form, setForm] = useState(() => ({
    buyerName: "",
    buyerPhone: "",
    amount: development.reservation_amount != null ? String(development.reservation_amount) : "",
    dueDate: reservationDueDate(development),
    note: "",
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const firstField = useRef(null);
  const active = holds.find((h) => h.status === "vigente") || null;
  const past = holds.filter((h) => h.status !== "vigente");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await onChanged();
    } catch (err) {
      setError(errorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const checked = validateHold(form, today);
    if (checked.error) {
      setError(t(`offers.errors.hold.${checked.error}`));
      return;
    }
    run(() => db.addDevelopmentHold(development.id, unit.number, form));
  };

  const close = async (status) => {
    if (status === "cancelado" && !await confirmDialog(t("developments.admin.holds.confirmRelease"))) return;
    run(() => db.setDevelopmentHoldStatus(active.id, status));
  };

  const chip = (hold) => {
    const { state, daysLeft } = holdState(hold, today);
    const text =
      state === "vencido"
        ? t("offers.hold.overdue", { count: Math.abs(daysLeft) })
        : state === "porVencer"
          ? daysLeft === 0
            ? t("offers.hold.dueToday")
            : t("offers.hold.dueSoon", { count: daysLeft })
          : t(`offers.hold.states.${state}`);
    return <span className={`prospect-chip${state === "vencido" ? " prospect-chip--overdue" : state === "porVencer" ? " prospect-chip--today" : ""}`}>{text}</span>;
  };

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const dialogTitle = t("developments.admin.holds.dialogTitle", { unit: title });

  return createPortal(
    <div className="match-modal" role="dialog" aria-modal="true" aria-label={dialogTitle}>
      <div className="match-modal__backdrop" onClick={onClose} aria-hidden="true" />
      <div className="match-modal__box card offers-modal">
        <div className="match-modal__head">
          <h2>{dialogTitle}</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
        <p className="form-hint">{t("developments.admin.holds.subtitle", { name: development.name, price: formatMXN(unit.price), status: t(`developments.legend.${unit.status}`) })}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {active ? (
          <div className="offers-modal__row offers-modal__row--hold">
            <div>
              <strong>{active.buyer_name}</strong> {chip(active)}
              <p className="form-hint">
                {t("offers.hold.summary", { amount: formatMXN(active.amount), date: dateLabel(active.due_date, i18n.language) })}
                {active.buyer_phone ? ` · ${active.buyer_phone}` : ""}
              </p>
              {active.note && <p className="form-hint">{active.note}</p>}
            </div>
            <div className="offers-modal__actions">
              <button ref={firstField} type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => close("concretado")}>
                {t("offers.hold.complete")}
              </button>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => close("cancelado")}>
                {t("developments.admin.holds.release")}
              </button>
            </div>
          </div>
        ) : unit.status === "vendida" ? (
          <p className="form-hint">{t("developments.admin.holds.sold")}</p>
        ) : (
          <form className="offers-modal__form" onSubmit={submit} noValidate>
            <p className="form-hint">{t("developments.admin.holds.hint")}</p>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="dev-hold-name">{t("offers.hold.buyer")}</label>
                <input ref={firstField} id="dev-hold-name" value={form.buyerName} maxLength={120} onChange={set("buyerName")} />
              </div>
              <div className="form-field">
                <label htmlFor="dev-hold-phone">{t("offers.hold.phone")}</label>
                <input id="dev-hold-phone" type="tel" value={form.buyerPhone} maxLength={30} onChange={set("buyerPhone")} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="dev-hold-amount">{t("offers.hold.amount")}</label>
                <MoneyInput id="dev-hold-amount" value={form.amount} onChange={set("amount")} />
              </div>
              <div className="form-field">
                <label htmlFor="dev-hold-due">{t("offers.hold.due")}</label>
                <input id="dev-hold-due" type="date" min={today} value={form.dueDate} onChange={set("dueDate")} />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="dev-hold-note">{t("offers.note")}</label>
              <input id="dev-hold-note" value={form.note} maxLength={300} onChange={set("note")} />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {t("offers.hold.save")}
            </button>
          </form>
        )}
        {past.length > 0 && (
          <>
            <h3>{t("developments.admin.holds.history")}</h3>
            <ul className="offers-modal__history">
              {past.map((h) => (
                <li key={h.id} className="form-hint">
                  {t("offers.hold.pastItem", { name: h.buyer_name, amount: formatMXN(h.amount), status: t(`offers.hold.states.${h.status}`) })}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
