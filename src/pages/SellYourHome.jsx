import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { db } from "../lib/dataStore";
import { formatArea, formatMXN, propertyTypeLabel } from "../lib/format";
import { sellEstimate } from "../lib/sellEstimate";
import { isValidPhone, sendLead } from "../lib/lead";
import { readSellPrefill } from "../lib/sellPrefill";
import "./PublicForms.css";
import { trackConversion } from "../lib/conversions";
import MoneyInput from "../components/MoneyDigitsInput";
import ValuationVisit from "../components/ValuationVisit";
import { focusFirstError } from "../lib/focusFirstError";
import { saveContact, withRemembered } from "../lib/rememberedContact";
import { zoneDisplayName } from "../lib/zones";

const INITIAL = { name: "", phone: "", type: "casa", zoneId: "", colony: "", address: "", landArea: "", builtArea: "", expectedPrice: "", comments: "", empresa: "" };

// "¿Cuánto vale tu casa?": el dueño deja los datos de su propiedad y la
// solicitud llega a Mensajes (canal "estimacion") con los datos estructurados
// en `details`; desde ahí el equipo abre la Estimación de valor ya llenada.
export default function SellYourHome() {
  const { t } = useTranslation();
  const [zones, setZones] = useState([]);
  const [types, setTypes] = useState([]);
  // 364: viene de la calculadora de valor con tipo, zona y superficies ya puestos (?tipo=…&zona=…&terreno=…&construccion=…).
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState(() => withRemembered({ ...INITIAL, ...readSellPrefill(searchParams) }));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");

  useEffect(() => {
    db.getZones().then(setZones).catch(() => setZones([]));
    db.getPropertyTypes().then(setTypes).catch(() => setTypes([]));
  }, []);

  // 728: un solo control para la colonia. Si lo escrito es una zona con tabulador, se calcula el estimado.
  const zoneByName = (value) => zones.find((z) => zoneDisplayName(z).toLowerCase() === value.trim().toLowerCase() || String(z.name).toLowerCase() === value.trim().toLowerCase());
  const changeColony = (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, colony: value, zoneId: zoneByName(value)?.id || "" }));
  };
  // Lo que llega de la calculadora trae la zona: se escribe su nombre cuando cargan las zonas.
  useEffect(() => {
    setForm((prev) => {
      const zone = prev.zoneId && !prev.colony && zones.find((z) => z.id === prev.zoneId);
      return zone ? { ...prev, colony: zoneDisplayName(zone) } : prev;
    });
  }, [zones]);
  const [sentContact, setSentContact] = useState(null);

  const change = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  const isLand = form.type === "terreno";
  // Estimado al instante con el tabulador de la zona (ver lib/sellEstimate.js); se queda a la vista tras enviar.
  const estimate = useMemo(
    () => sellEstimate({ zone: zones.find((z) => z.id === form.zoneId), type: form.type, landArea: form.landArea, builtArea: form.builtArea }),
    [zones, form.zoneId, form.type, form.landArea, form.builtArea]
  );
  const [sentEstimate, setSentEstimate] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = t("contact.required");
    if (!form.phone.trim()) next.phone = t("contact.required");
    else if (!isValidPhone(form.phone)) next.phone = t("contactRequest.invalidPhone");
    if (!form.colony.trim()) next.colony = t("contact.required");
    // El terreno ya no es obligatorio (muchos dueños no saben los m²): el asesor lo confirma en la visita.
    setErrors(next);
    if (Object.keys(next).length > 0) return focusFirstError(e.target);

    setStatus("sending");
    const zone = zones.find((z) => z.id === form.zoneId);
    const details = {
      tipo: form.type,
      zona: zone?.name || "",
      direccion: [form.address.trim(), form.colony.trim()].filter(Boolean).join(", "),
      terreno_m2: Number(form.landArea) || 0,
      construccion_m2: isLand ? 0 : Number(form.builtArea) || 0,
      precio_esperado: Number(form.expectedPrice) || 0,
      ...(estimate ? { estimado_bajo: estimate.low, estimado_alto: estimate.high } : {}),
    };
    const message = [
      "Solicitud de estimación de valor — quiere vender o conocer el valor de su propiedad.",
      `Tipo: ${propertyTypeLabel(t, form.type)}${zone ? ` · Zona: ${zone.name}` : ""}`,
      `Dirección / colonia: ${details.direccion}`,
      // 732: lo que se dejó vacío no se escribe.
      [
        details.terreno_m2 ? `Terreno: ${formatArea(details.terreno_m2)}` : null,
        details.construccion_m2 ? `Construcción: ${formatArea(details.construccion_m2)}` : null,
      ]
        .filter(Boolean)
        .join(" · ") || null,
      details.precio_esperado ? `Precio que espera: $${details.precio_esperado.toLocaleString("es-MX")}` : null,
      estimate ? `Estimado orientativo que vio en el sitio: ${formatMXN(estimate.low)} a ${formatMXN(estimate.high)}` : null,
      form.comments.trim() ? `Comentarios: ${form.comments.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const outcome = await sendLead({
      rateKey: "acl_estimacion_last_submit",
      honeypot: form.empresa,
      name: form.name,
      phone: form.phone,
      message,
      channel: "estimacion",
      details,
    });
    setStatus(outcome);
    if (outcome === "success") {
      trackConversion("lead_form", { form: "vende_tu_casa" });
      setSentEstimate(estimate);
      saveContact(form);
      setSentContact({ name: form.name, phone: form.phone, address: details.direccion });
      setForm(withRemembered(INITIAL));
    }
  };

  return (
    <>
      <Seo title={t("sellHome.seoTitle")} description={t("sellHome.seoDescription")} />
      <div className="container public-form-page">
        <div className="section-heading m-section">
          <h1 style={{ fontSize: "2rem" }}>{t("sellHome.title")}</h1>
          <p>{t("sellHome.subtitle")}</p>
          <p className="form-hint">
            <Link to="/contacto?motivo=rentar_mia">{t("sellHome.rentInstead")}</Link>
          </p>
        </div>

        <div className="card public-form-card">
          {status === "success" ? (
            <>
              <h2 className="mt-0">{t("sellHome.successTitle")}</h2>
              <p className="form-hint text-success">
                {t("sellHome.success")}
              </p>
              {sentEstimate && (
                <p className="sell-estimate__after">{t("sellEstimate.afterSend", { low: formatMXN(sentEstimate.low), high: formatMXN(sentEstimate.high) })}</p>
              )}
              {sentContact && <ValuationVisit contact={sentContact} />}
              <button type="button" className="btn btn-outline" onClick={() => { setStatus("idle"); setSentEstimate(null); setSentContact(null); }}>
                {t("sellHome.another")}
              </button>
            </>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <div aria-hidden="true" className="hp-field">
                <label htmlFor="sh-empresa">Empresa</label>
                <input id="sh-empresa" name="empresa" value={form.empresa} onChange={change} tabIndex={-1} autoComplete="off" />
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="sh-name">{t("contact.name")} *</label>
                  <input id="sh-name" name="name" autoComplete="name" value={form.name} onChange={change} aria-invalid={Boolean(errors.name)} />
                  {errors.name && <span className="form-error">{errors.name}</span>}
                </div>
                <div className="form-field">
                  <label htmlFor="sh-phone">{t("contact.phone")} *</label>
                  <input
                    id="sh-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={t("contactRequest.phonePlaceholder")}
                    value={form.phone}
                    onChange={change}
                    aria-invalid={Boolean(errors.phone)}
                  />
                  {errors.phone && <span className="form-error">{errors.phone}</span>}
                </div>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="sh-type">{t("sellHome.type")}</label>
                  <select id="sh-type" name="type" value={form.type} onChange={change}>
                    {(types.length ? types.filter((pt) => pt.active !== false) : [{ id: "casa", key: "casa" }]).map((pt) => (
                      <option key={pt.id} value={pt.key}>
                        {propertyTypeLabel(t, pt.key)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="sh-zone">{t("sellHome.colony")} *</label>
                  <input id="sh-zone" name="colony" list="sh-zones" autoComplete="off" value={form.colony} onChange={changeColony} placeholder={t("sellHome.colonyPlaceholder")} aria-invalid={Boolean(errors.colony)} />
                  <datalist id="sh-zones">
                    {zones.map((zone) => (
                      <option key={zone.id} value={zoneDisplayName(zone)} />
                    ))}
                  </datalist>
                  {errors.colony && <span className="form-error">{errors.colony}</span>}
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="sh-address">{t("sellHome.street")}</label>
                <input id="sh-address" name="address" autoComplete="street-address" value={form.address} onChange={change} placeholder={t("sellHome.streetPlaceholder")} />
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="sh-land">{t("sellHome.landArea")}</label>
                  <input id="sh-land" name="landArea" type="number" min="0" step="any" inputMode="decimal" value={form.landArea} onChange={change} aria-invalid={Boolean(errors.landArea)} />
                  {errors.landArea && <span className="form-error">{errors.landArea}</span>}
                </div>
                {!isLand && (
                  <div className="form-field">
                    <label htmlFor="sh-built">{t("sellHome.builtArea")}</label>
                    <input id="sh-built" name="builtArea" type="number" min="0" step="any" inputMode="decimal" value={form.builtArea} onChange={change} />
                  </div>
                )}
              </div>

              <div className="sell-estimate" role="status" aria-live="polite">
                {estimate ? (
                  <>
                    <strong>{t("sellEstimate.title")}</strong>
                    <span className="sell-estimate__range">{t("sellEstimate.range", { low: formatMXN(estimate.low), high: formatMXN(estimate.high) })}</span>
                    <span className="form-hint">{t("sellEstimate.note")}</span>
                  </>
                ) : (
                  <span className="form-hint">{t("sellEstimate.hint")}</span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="sh-price">{t("sellHome.expectedPrice")}</label>
                <MoneyInput id="sh-price" name="expectedPrice" value={form.expectedPrice} onChange={(value) => setForm((prev) => ({ ...prev, expectedPrice: value }))} />
                <span className="form-hint">{t("sellHome.expectedPriceHint")}</span>
              </div>

              <div className="form-field">
                <label htmlFor="sh-comments">{t("sellHome.comments")}</label>
                <textarea id="sh-comments" name="comments" rows={3} value={form.comments} onChange={change} />
              </div>

              {status === "error" && <p className="form-error" role="alert">{t("contact.error")}</p>}
              {status === "rateLimited" && <p className="form-error" role="alert">{t("contact.rateLimited")}</p>}

              <button type="submit" className="btn btn-primary btn-block" disabled={status === "sending"}>
                {status === "sending" ? <span className="spinner" /> : null}
                {status === "sending" ? t("contact.sending") : t("sellHome.submit")}
              </button>
              <p className="form-hint mt-3 mb-0">
                {t("contact.privacyNotice")} <Link to="/aviso-de-privacidad">{t("contact.privacyLinkLabel")}</Link>.
              </p>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
