import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import LoadingState from "./LoadingState";
import LoadFailed from "./LoadFailed";
import { db } from "../lib/dataStore";
import { OFFICE_DEFAULTS, formatPhoneDisplay } from "../lib/office";
import { describeOfficeDays, officeHoursSummary, weekdayName } from "../lib/officeHours";
import { MAX_OFFICE_SHIFTS, OFFICE_LIMITS, OFFICE_SETTING_KEY, clockToMinutes, normalizePhone, officeFormValues, validateOfficeSettings } from "../lib/officeSettings";
import { applySavedOffice } from "../lib/useOfficeSettings";
import { confirmDialog, notify } from "../lib/toast";

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // de lunes a domingo

const sameForm = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 456: datos del negocio que se muestran en todo el sitio (encabezado, pie, Contacto, Nosotros, botones de WhatsApp, ficha en PDF,
// datos para Google): teléfono, correo, dirección, Facebook y horario. Lo guardado se pone sobre los valores de fábrica; «Volver a los
// originales» borra lo guardado. (Los textos de los correos y de los avisos automáticos viven en las funciones de Supabase: no cambian.)
export default function OfficeSettingsForm() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.slice(0, 2) === "en" ? "en" : "es";
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false); // 1149: si no se pudo leer lo guardado, no se enseña lo de fábrica
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(OFFICE_SETTING_KEY, { strict: true }))
      .then((value) => {
        if (!active) return;
        const values = officeFormValues(value);
        setSaved(values);
        setForm(values);
        setReady(true);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt]);

  // 566: mientras llegan los datos, una silueta del tamaño del formulario; antes no se pintaba nada y al llegar empujaba hacia
  // abajo lo que seguía (desplazamiento de 0.24 en Ajustes del sitio).
  if (failed) {
    return (
      <div className="card admin-form site-settings">
        <LoadFailed
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="card admin-form site-settings site-settings--loading">
        <LoadingState />
      </div>
    );
  }

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };
  const toggleDay = (day) => set({ days: form.days.includes(day) ? form.days.filter((d) => d !== day) : [...form.days, day].sort((a, b) => a - b) });
  const setShift = (index, side, value) => set({ shifts: form.shifts.map((pair, i) => (i === index ? (side === 0 ? [value, pair[1]] : [pair[0], value]) : pair)) });
  const addShift = () => set({ shifts: [...form.shifts, ["16:00", "18:00"]] });
  const removeShift = (index) => set({ shifts: form.shifts.filter((_, i) => i !== index) });

  const setDayShift = (day, side, value) => {
    const pair = form.dayShifts[day] || ["", ""];
    const next = side === 0 ? [value, pair[1]] : [pair[0], value];
    const dayShifts = { ...form.dayShifts };
    if (!next[0] && !next[1]) delete dayShifts[day];
    else dayShifts[day] = next;
    set({ dayShifts });
  };
  const addClosed = (value) => value && set({ closed: [...new Set([...form.closed, value])].sort() });

  const dirty = !sameForm(form, saved);

  const persist = async (value) => {
    setSaving(true);
    try {
      await db.saveSiteSetting(OFFICE_SETTING_KEY, value);
      applySavedOffice(value);
      const values = officeFormValues(value);
      setSaved(values);
      setForm(values);
      setErrors({});
      return true;
    } catch (err) {
      notify(err.message || t("common.saveError"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const result = validateOfficeSettings(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    if (await persist(result.value)) notify(t("officeSettings.saved"));
  };

  const restore = async () => {
    if (!(await confirmDialog(t("officeSettings.restoreConfirm")))) return;
    if (await persist({})) notify(t("officeSettings.restored"));
  };

  // Vista de lo que se va a ver (con lo escrito, aunque no se haya guardado).
  const phoneDigits = normalizePhone(form.phone);
  const previewDays = form.days.length ? describeOfficeDays(form.days, locale, (from, to) => t("about.daysRange", { from, to })) : "";
  const previewShifts = form.shifts
    .map(([from, to]) => [clockToMinutes(from), clockToMinutes(to)])
    .filter(([from, to]) => from !== null && to !== null && from < to);
  const err = (field) => errors[field] && <span className="form-error" role="alert">{t(`officeSettings.errors.${errors[field]}`)}</span>;
  const usingDefaults = sameForm(saved, officeFormValues(null));

  return (
    <form className="card admin-form site-settings" onSubmit={submit} noValidate data-testid="office-settings">
      <fieldset className="site-settings__group">
        <legend>{t("officeSettings.title")}</legend>
        <p className="form-hint">{t("officeSettings.hint")}</p>

        <div className="form-field">
          <label htmlFor="office-phone">{t("officeSettings.phone")}</label>
          <input id="office-phone" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} aria-invalid={Boolean(errors.phone)} />
          <span className="form-hint">{phoneDigits ? t("officeSettings.phonePreview", { phone: formatPhoneDisplay(phoneDigits) }) : t("officeSettings.phoneHint")}</span>
          {err("phone")}
        </div>
        <div className="form-field">
          <label htmlFor="office-email">{t("officeSettings.email")}</label>
          <input id="office-email" type="email" maxLength={OFFICE_LIMITS.email} value={form.email} onChange={(e) => set({ email: e.target.value })} aria-invalid={Boolean(errors.email)} />
          {err("email")}
        </div>
        {/* 516: ya no se pide la dirección corta: el sitio entero (pie, Nosotros, Contacto, aviso de privacidad, términos y
            chatbot) muestra la completa. La corta que ya estaba guardada se conserva tal cual al guardar. */}
        <div className="form-field">
          <label htmlFor="office-street">{t("officeSettings.streetAddress")}</label>
          <input id="office-street" maxLength={OFFICE_LIMITS.streetAddress} value={form.streetAddress} onChange={(e) => set({ streetAddress: e.target.value })} aria-invalid={Boolean(errors.streetAddress)} />
          <span className="form-hint">{t("officeSettings.streetAddressHint", { city: `${OFFICE_DEFAULTS.city}, ${OFFICE_DEFAULTS.regionShort}` })}</span>
          {err("addressShort") || err("streetAddress")}
        </div>
        <div className="form-field">
          <label htmlFor="office-postal">{t("officeSettings.postalCode")}</label>
          <input id="office-postal" inputMode="numeric" maxLength={5} value={form.postalCode} onChange={(e) => set({ postalCode: e.target.value })} aria-invalid={Boolean(errors.postalCode)} />
          {err("postalCode")}
        </div>
        <div className="form-field">
          <label htmlFor="office-facebook">{t("officeSettings.facebook")}</label>
          <input id="office-facebook" type="url" inputMode="url" maxLength={OFFICE_LIMITS.facebook} value={form.facebook} onChange={(e) => set({ facebook: e.target.value })} aria-invalid={Boolean(errors.facebook)} />
          <span className="form-hint">{t("officeSettings.facebookHint")}</span>
          {err("facebook")}
        </div>
        {["instagram", "tiktok", "youtube"].map((network) => (
          <div key={network} className="form-field">
            <label htmlFor={`office-${network}`}>{t(`officeSettings.${network}`)}</label>
            <input id={`office-${network}`} type="url" inputMode="url" maxLength={OFFICE_LIMITS.facebook} value={form[network]} onChange={(e) => set({ [network]: e.target.value })} aria-invalid={Boolean(errors[network])} />
            {err(network)}
          </div>
        ))}
      </fieldset>

      <fieldset className="site-settings__group">
        <legend>{t("officeSettings.hoursTitle")}</legend>
        <p className="form-hint">{t("officeSettings.hoursHint")}</p>
        <div className="site-settings__add" role="group" aria-label={t("officeSettings.days")}>
          {WEEK.map((day) => (
            <label key={day} className="site-settings__option">
              <input type="checkbox" checked={form.days.includes(day)} onChange={() => toggleDay(day)} />
              <span>{weekdayName(day, locale).slice(0, 3)}</span>
            </label>
          ))}
        </div>
        {err("days")}
        <ul className="site-settings__cities" data-testid="office-shifts">
          {form.shifts.map(([from, to], index) => (
            <li key={index}>
              <input type="time" aria-label={t("officeSettings.from", { n: index + 1 })} value={from} onChange={(e) => setShift(index, 0, e.target.value)} />
              <span aria-hidden="true">–</span>
              <input type="time" aria-label={t("officeSettings.to", { n: index + 1 })} value={to} onChange={(e) => setShift(index, 1, e.target.value)} />
              <span className="site-settings__city-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => removeShift(index)} disabled={form.shifts.length <= 1} aria-label={t("officeSettings.removeShift", { n: index + 1 })}>✕</button>
              </span>
            </li>
          ))}
        </ul>
        {err("shifts")}
        <button type="button" className="btn btn-outline btn-sm" onClick={addShift} disabled={form.shifts.length >= MAX_OFFICE_SHIFTS}>{t("officeSettings.addShift")}</button>
        <details className="site-settings__extra">
          <summary>{t("officeSettings.perDay")}</summary>
          <p className="form-hint">{t("officeSettings.perDayHint")}</p>
          <ul className="site-settings__cities">
            {WEEK.filter((day) => form.days.includes(day)).map((day) => (
              <li key={day}>
                <span>{weekdayName(day, locale)}</span>
                <input type="time" aria-label={t("officeSettings.dayFrom", { day: weekdayName(day, locale) })} value={form.dayShifts[day]?.[0] || ""} onChange={(e) => setDayShift(day, 0, e.target.value)} />
                <input type="time" aria-label={t("officeSettings.dayTo", { day: weekdayName(day, locale) })} value={form.dayShifts[day]?.[1] || ""} onChange={(e) => setDayShift(day, 1, e.target.value)} />
              </li>
            ))}
          </ul>
          {err("dayShifts")}
        </details>
        <div className="form-field">
          <label htmlFor="office-closed">{t("officeSettings.closed")}</label>
          <input id="office-closed" type="date" value="" onChange={(e) => addClosed(e.target.value)} />
          <span className="form-hint">{t("officeSettings.closedHint")}</span>
          <ul className="site-settings__cities">
            {form.closed.map((day) => (
              <li key={day}>
                <span>{new Date(`${day}T12:00:00`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { day: "numeric", month: "long", year: "numeric" })}</span>
                <button type="button" className="btn btn-outline btn-sm" aria-label={t("officeSettings.removeClosed", { day })} onClick={() => set({ closed: form.closed.filter((d) => d !== day) })}>✕</button>
              </li>
            ))}
          </ul>
        </div>
        <p className="form-hint" data-testid="office-hours-preview">
          {previewDays && previewShifts.length
            ? t("about.hoursLine", officeHoursSummary(locale, (from, to) => t("about.daysRange", { from, to }), form.days, previewShifts)) // 555: como en el sitio
            : t("officeSettings.hoursEmpty")}
        </p>
      </fieldset>

      <p className="form-hint">{t("officeSettings.emailsHint")}</p>
      <div className="admin-form__actions">
        <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
          {saving ? <span className="spinner" /> : null}
          {t("common.save")}
        </button>
        <button type="button" className="btn btn-outline" onClick={restore} disabled={saving || usingDefaults}>{t("officeSettings.restore")}</button>
      </div>
    </form>
  );
}
