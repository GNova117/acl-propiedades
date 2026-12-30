import { useState } from "react";
import { fillBlanks, useSharedContact } from "../lib/sharedContact";
import { saveContact, withRemembered } from "../lib/rememberedContact";
import { errorId, fieldErrorProps, focusFirstError } from "../lib/formErrors";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { OFFICE, OFFICE_WHATSAPP } from "../lib/office";
import "./ContactRequestCard.css";
import WhatsAppIcon from "./icons/WhatsAppIcon";
import { propertyPath } from "../lib/propertyUrl.js";
import { trackConversion } from "../lib/conversions";
import { lastSubmitAt, markSubmitted } from "../lib/rateLimitStore";
import { siteOrigin } from "../lib/site";

// Reemplaza a las tarjetas de asesor (nombre + teléfono + correo + botones
// de llamar/WhatsApp) que antes se mostraban en la ficha de cada
// propiedad: ahora el interesado deja su nombre y su teléfono y es el
// asesor quien le marca o le escribe. La solicitud llega como un
// contact_message más — mismo inbox en /admin/mensajes, mismo aviso
// automático por WhatsApp del trigger de Supabase — igual que la
// solicitud de visita, así que no hace falta tabla ni pantalla nuevas.
//
// contact_messages.email es NOT NULL y este formulario no pide correo, así
// que se manda cadena vacía; /admin/mensajes ya trata el correo vacío como
// "—" y no muestra el botón de correo en esos casos.
//
// 507: va en la barra lateral fija de la ficha (en escritorio la acompaña al bajar), debajo de «Agendar visita». Arriba,
// WhatsApp y Llamar directos, sin llenar nada (como la barra de celular); abajo, el formulario corto para que le marquen.
// Si la persona ya escribió nombre y teléfono antes de tocar WhatsApp, el contacto se registra igual en Mensajes.
const RATE_LIMIT_KEY = "acl_callback_last_submit";
const RATE_LIMIT_MS = 60_000;

// Mínimo de dígitos de un teléfono en México (10 sin lada de país). Solo
// se cuentan dígitos: la gente escribe 871-123-4567, (871) 123 4567, etc.
const MIN_PHONE_DIGITS = 10;

const propertyLabel = (property) => (property.code ? `${property.title.trim()} (${property.code})` : property.title.trim());
const propertyLink = (property) => (typeof window !== "undefined" ? `${siteOrigin()}${propertyPath(property)}` : "");

function buildRequestMessage(property) {
  return `Solicitud de contacto — ${propertyLabel(property)}.\nPide que le llamen o le escriban por WhatsApp.\n${propertyLink(property)}`;
}

// Lo que queda registrado en Mensajes cuando la persona pulsa el botón de
// WhatsApp de la ficha (canal "whatsapp"): así el asesor sabe de qué propiedad
// viene aunque el chat llegue después, y se puede pasar a Prospectos.
function buildWhatsappLogMessage(property) {
  return `Contacto por WhatsApp — ${propertyLabel(property)}.\nAbrió el chat de WhatsApp desde la ficha de la propiedad.\n${propertyLink(property)}`;
}

// 691: el mensaje sale en el idioma que la persona está viendo.
function buildWhatsappUrl(property, name, t) {
  const who = name.trim();
  const text = t(who ? "contactRequest.whatsappGreetingNamed" : "contactRequest.whatsappGreeting", { name: who, property: propertyLabel(property), link: propertyLink(property) });
  return `https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(text)}`;
}

export default function ContactRequestCard({ property }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => fillBlanks(withRemembered({ name: "", phone: "", empresa: "" })));
  const shareContact = useSharedContact(setForm); // 308: lo escrito aquí rellena los campos vacíos de los otros formularios de la ficha
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = t("contact.required");
    const digits = form.phone.replace(/\D/g, "");
    if (!form.phone.trim()) next.phone = t("contact.required");
    else if (digits.length < MIN_PHONE_DIGITS) next.phone = t("contactRequest.invalidPhone");
    setErrors(next);
    focusFirstError(next, ["name", "phone"], { name: "callback-name", phone: "callback-phone" }); // 261
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    // Campo trampa lleno: casi seguro es un bot. Éxito falso, sin escribir nada.
    if (form.empresa.trim()) {
      setStatus("success");
      setForm({ name: "", phone: "", empresa: "" });
      return;
    }

    const lastSubmit = lastSubmitAt(RATE_LIMIT_KEY);
    if (Date.now() - lastSubmit < RATE_LIMIT_MS) {
      setStatus("rateLimited");
      return;
    }

    setStatus("sending");
    try {
      await db.submitContactMessage({
        name: form.name.trim(),
        email: "",
        phone: form.phone.trim(),
        message: buildRequestMessage(property),
        // De aquí sale a quién le toca: /admin/mensajes muestra la
        // propiedad y su asesor, y el trigger de Supabase le manda el
        // aviso por WhatsApp al asesor asignado, no solo a la oficina.
        property_id: property.id,
        channel: "solicitud",
      });
      markSubmitted(RATE_LIMIT_KEY);
      saveContact(form);
      trackConversion("lead_form", { form: "info_propiedad", property_id: property.id, property_type: property.type });
      setStatus("success");
      setForm({ name: "", phone: "", empresa: "" });
    } catch {
      setStatus("error");
    }
  };

  // WhatsApp abre directo (el enlace hace todo; el clic ya se mide como contacto en Analytics). Si ya escribió nombre y un
  // teléfono completo, además se deja registrado en Mensajes, sin esperar ni mostrar errores: el chat ya se abrió.
  const handleWhatsapp = () => {
    const digits = form.phone.replace(/\D/g, "");
    if (!form.name.trim() || digits.length < MIN_PHONE_DIGITS || form.empresa.trim()) return;
    if (Date.now() - lastSubmitAt(RATE_LIMIT_KEY) < RATE_LIMIT_MS) return;
    markSubmitted(RATE_LIMIT_KEY);
    saveContact(form);
    db.submitContactMessage({
      name: form.name.trim(),
      email: "",
      phone: form.phone.trim(),
      message: buildWhatsappLogMessage(property),
      property_id: property.id,
      channel: "whatsapp",
    }).catch(() => {});
  };

  const directActions = (
    <div className="contact-request-card__direct">
      <a className="btn btn-primary" href={buildWhatsappUrl(property, form.name, t)} target="_blank" rel="noopener noreferrer" onClick={handleWhatsapp}>
        <WhatsAppIcon size={16} />
        {t("mobileBar.whatsapp")}
      </a>
      <a className="btn btn-outline" href={`tel:${OFFICE.phoneTel}`} aria-label={t("contactRequest.callLabel", { phone: OFFICE.phoneDisplay })}>
        {t("contactRequest.call")}
      </a>
    </div>
  );

  if (status === "success") {
    return (
      <div className="card contact-request-card">
        <h2 className="contact-request-card__title">{t("contactRequest.title")}</h2>
        <p className="form-hint text-success">{t("contactRequest.success")}</p>
        {directActions}
      </div>
    );
  }

  return (
    <div className="card contact-request-card">
      <h2 className="contact-request-card__title">{t("contactRequest.title")}</h2>
      {directActions}
      <p className="form-hint contact-request-card__or">{t("contactRequest.subtitle")}</p>

      <form onSubmit={handleSubmit} onBlur={() => shareContact(form)} noValidate>
        <div aria-hidden="true" className="hp-field">
          <label htmlFor="callback-empresa">Empresa</label>
          <input id="callback-empresa" name="empresa" value={form.empresa} onChange={handleChange} tabIndex={-1} autoComplete="off" />
        </div>

        {/* En la barra lateral los 2 campos van uno debajo del otro (no caben a la par en 320 px). */}
        <div className="contact-request-card__fields">
          <div className="form-field">
            <label htmlFor="callback-name">{t("contact.name")}</label>
            <input
              id="callback-name"
              name="name"
              autoComplete="name"
              value={form.name}
              onChange={handleChange}
              {...fieldErrorProps("callback-name", errors.name)}
            />
            {errors.name && <span id={errorId("callback-name")} className="form-error">{errors.name}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="callback-phone">{t("contact.phone")}</label>
            <input
              id="callback-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t("contactRequest.phonePlaceholder")}
              value={form.phone}
              onChange={handleChange}
              {...fieldErrorProps("callback-phone", errors.phone)}
            />
            {errors.phone && <span id={errorId("callback-phone")} className="form-error">{errors.phone}</span>}
          </div>
        </div>

        {status === "error" && <p className="form-error" role="alert">{t("contact.error")}</p>}
        {status === "rateLimited" && <p className="form-error" role="alert">{t("contact.rateLimited")}</p>}

        <button type="submit" className="btn btn-primary btn-block" disabled={status === "sending"}>
          {status === "sending" ? <span className="spinner" /> : null}
          {status === "sending" ? t("contact.sending") : t("contactRequest.submit")}
        </button>

        <p className="form-hint mt-3 mb-0">
          {t("contact.privacyNotice")} <Link to="/aviso-de-privacidad">{t("contact.privacyLinkLabel")}</Link>.
        </p>
      </form>
    </div>
  );
}
