import { useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { isValidPhone } from "../lib/clientFormSteps";

// 956: dar de alta al dueño sin salir de la propiedad, solo con nombre y teléfono (queda como cliente incompleto).
export default function QuickOwner({ onAdded }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!name.trim()) return setError(t("propertyOwner.quickName"));
    if (!isValidPhone(phone)) return setError(t("clients.errors.phone"));
    setBusy(true);
    setError("");
    try {
      onAdded(await db.addClient({ name: name.trim(), phone: phone.trim(), type: "vendedor" }));
      setOpen(false);
      setName("");
      setPhone("");
    } catch (err) {
      setError(err.message || t("common.saveError"));
    } finally {
      setBusy(false);
    }
  };
  // Enter aquí agrega al dueño; no guarda la propiedad entera.
  const onKeyDown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!busy) add();
  };

  if (!open) {
    return (
      <button type="button" className="btn btn-link btn-sm" onClick={() => setOpen(true)}>
        {t("propertyOwner.quickOpen")}
      </button>
    );
  }
  return (
    <div className="form-row">
      <div className="form-field">
        <label htmlFor="p-owner-name">{t("clients.name")}</label>
        <input id="p-owner-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} autoComplete="off" />
      </div>
      <div className="form-field">
        <label htmlFor="p-owner-phone">{t("clients.phone")}</label>
        <input id="p-owner-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={onKeyDown} autoComplete="off" />
      </div>
      <div className="form-field" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-outline btn-sm" onClick={add} disabled={busy}>
          {t("propertyOwner.quickAdd")}
        </button>
      </div>
      {error && <span className="form-error" role="alert">{error}</span>}
    </div>
  );
}
