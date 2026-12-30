import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { freeToolJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";
import { db } from "../lib/dataStore";
import { formatMXN } from "../lib/format";
import { COMPARE_DEFAULTS, compareCredits } from "../lib/creditCompare";
import { useUma } from "../lib/useUma";
import { isValidPhone, sendLead } from "../lib/lead";
import MoneyInput from "../components/MoneyDigitsInput";
import { focusFirstError } from "../lib/focusFirstError";
import { saveContact, withRemembered } from "../lib/rememberedContact";
import "./PublicForms.css";
import "./CreditCompare.css";
import { propertyPath } from "../lib/propertyUrl.js";
import NextStep from "../components/NextStep";

// Comparador de opciones de compra (Infonavit, banco y contado) para una casa
// concreta. Se llega desde la ficha de una propiedad (?propiedad=<id>, que trae
// el precio) o directo. Al final invita a dejar nombre y teléfono; llega a
// Mensajes (canal "comparador") con el resumen.
export default function CreditCompare() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyId = searchParams.get("propiedad");
  const [property, setProperty] = useState(null);
  // 738/747: los datos vienen (y se quedan) en la dirección: del simulador, de un enlace compartido o de recargar.
  const [form, setForm] = useState(() => {
    const from = (name, fallback) => searchParams.get(name) ?? fallback;
    return {
      price: from("precio", 1500000),
      salary: from("salario", 20000),
      age: from("edad", 35),
      sex: from("sexo", ""),
      ssv: from("ssv", 0),
      ...COMPARE_DEFAULTS,
    };
  });
  const [lead, setLead] = useState(() => withRemembered({ name: "", phone: "", empresa: "" }));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");
  const [referenceRate, setReferenceRate] = useState(null);

  // Tasa de referencia real del mercado (TIIE 28 días, Banxico) — solo
  // informativa, nunca reemplaza el campo de "tasa bancaria" que la persona
  // ya puede editar a mano. Si no está configurada o Banxico no responde,
  // simplemente no se muestra nada (mismo criterio que el resto del sitio:
  // dato real o ninguno).
  useEffect(() => {
    let active = true;
    fetch("/api/mortgage-rate")
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.available) setReferenceRate({ rate: data.rate, asOf: data.asOf });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!propertyId) return;
    db.getPropertyById(propertyId)
      .then((p) => {
        if (!p) return;
        setProperty(p);
        // Un precio que ya venga en el enlace (lo cambió la persona) manda sobre el de la propiedad.
        if (!searchParams.get("precio")) setForm((prev) => ({ ...prev, price: Number(p.price) || prev.price }));
      })
      .catch(() => {});
  // Solo al cambiar de propiedad: los parámetros se leen una vez.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);

  const uma = useUma();
  const result = useMemo(() => compareCredits(form, uma), [form, uma]);
  const change = (field) => (e) => {
    setTouched(true);
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };
  const setMoney = (field) => (value) => {
    setTouched(true);
    setForm((prev) => ({ ...prev, [field]: value }));
  };
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched) return;
    const next = new URLSearchParams();
    if (propertyId) next.set("propiedad", propertyId);
    for (const [name, value] of [["precio", form.price], ["salario", form.salary], ["edad", form.age], ["sexo", form.sex], ["ssv", form.ssv]]) {
      if (value !== "") next.set(name, String(value));
    }
    setSearchParams(next, { replace: true });
  }, [touched, form, propertyId, setSearchParams]);
  const changeLead = (e) => setLead((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  const by = Object.fromEntries(result.options.map((o) => [o.key, o]));
  const years = (n) => t("creditCompare.years", { count: n });

  const rows = (o) => {
    if (o.key === "contado") {
      return [
        [t("creditCompare.upfront"), formatMXN(o.cashNow), "upfront"],
        [t("creditCompare.payment"), t("creditCompare.noPayment")],
        [t("creditCompare.totalCost"), formatMXN(o.totalCost), "totalCost"],
      ];
    }
    const list = [
      [t("creditCompare.upfront"), formatMXN(o.cashNow), "upfront"],
    ];
    if (o.ssvUsed > 0) list.push([t("creditCompare.ssvUsed"), formatMXN(o.ssvUsed)]);
    list.push(
      [t("creditCompare.financed"), formatMXN(o.financed)],
      [t("creditCompare.payment"), `${formatMXN(o.payment)} ${t("creditCompare.perMonth")}`, "payment"],
      [t("creditCompare.term"), years(o.key === "banco" ? Number(form.bankYears) : o.years)],
      [t("creditCompare.interest"), formatMXN(o.interest)],
      [t("creditCompare.minIncome"), formatMXN(o.minIncome)],
      [t("creditCompare.totalCost"), formatMXN(o.totalCost), "totalCost"]
    );
    return list;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!lead.name.trim()) next.name = t("contact.required");
    if (!lead.phone.trim()) next.phone = t("contact.required");
    else if (!isValidPhone(lead.phone)) next.phone = t("contactRequest.invalidPhone");
    setErrors(next);
    if (Object.keys(next).length > 0) return focusFirstError(e.target);

    setStatus("sending");
    const message = [
      "Comparador de créditos — pide asesoría.",
      property ? `Propiedad: ${property.title}${property.code ? ` (${property.code})` : ""} — ${formatMXN(result.price)}.` : `Precio de referencia: ${formatMXN(result.price)}.`,
      `Contado: ${formatMXN(by.contado.cashNow)} al inicio.`,
      `Banco (${form.bankRate} %, ${form.bankYears} años, enganche ${form.bankDownPct} %): ${formatMXN(by.banco.cashNow)} al inicio, cuota ${formatMXN(by.banco.payment)}.`,
      by.infonavit.available
        ? `Infonavit (salario ${formatMXN(form.salary)}, edad ${form.age}): ${formatMXN(by.infonavit.cashNow)} al inicio, cuota ${formatMXN(by.infonavit.payment)}.`
        : by.infonavit.needsSex ? "Infonavit: falta elegir sexo." : "Infonavit: sin datos suficientes para calcular.",
    ].join("\n");
    const outcome = await sendLead({
      rateKey: "acl_comparador_last_submit",
      honeypot: lead.empresa,
      name: lead.name,
      phone: lead.phone,
      message,
      channel: "comparador",
      details: { price: result.price, salary: Number(form.salary), age: Number(form.age), property_id: property?.id || null },
    });
    setStatus(outcome);
    if (outcome === "success") {
      saveContact(lead);
      setLead({ name: "", phone: "", empresa: "" });
    }
  };

  const share = () => {
    const params = new URLSearchParams({ precio: form.price, salario: form.salary, edad: form.age, sexo: form.sex, ssv: form.ssv });
    if (propertyId) params.set("propiedad", propertyId);
    const lines = [
      t("creditCompare.shareIntro", { price: formatMXN(result.price) }),
      ...["infonavit", "banco", "contado"]
        .filter((key) => key !== "infonavit" || by.infonavit.available)
        .map((key) =>
          t(by[key].payment > 0 ? "creditCompare.shareLine" : "creditCompare.shareLineCash", {
            option: t(`creditCompare.options.${key}`),
            upfront: formatMXN(by[key].cashNow),
            payment: formatMXN(by[key].payment),
          }),
        ),
      `${siteOrigin()}/comparar-creditos?${params}`,
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank", "noopener");
  };

  const badge = (o, key) => {
    const flags = [];
    if (result.best.totalCost === o.key) flags.push("totalCost");
    if (result.best.payment === o.key) flags.push("payment");
    if (result.best.upfront === o.key) flags.push("upfront");
    return key && flags.includes(key);
  };

  return (
    <>
      <Seo
        title={t("creditCompare.seoTitle")}
        description={t("creditCompare.subtitle")}
        jsonLd={freeToolJsonLd({ name: t("creditCompare.seoTitle"), description: t("creditCompare.subtitle"), url: `${siteOrigin()}/comparar-creditos` })}
      />
      <div className="container public-form-page credit-compare">
        <div className="section-heading m-section">
          <h1 style={{ fontSize: "2rem" }}>{t("creditCompare.title")}</h1>
          <p>{t("creditCompare.subtitle")}</p>
        </div>

        <div className="card public-form-card">
          {property && (
            <p className="credit-compare__property">
              {t("creditCompare.forProperty")}{" "}
              <Link to={propertyPath(property)}>
                <strong>{property.title}</strong>
              </Link>
            </p>
          )}
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="cc-price">{t("creditCompare.price")}</label>
              <MoneyInput id="cc-price" value={form.price} onChange={setMoney("price")} />
            </div>
            <div className="form-field">
              <label htmlFor="cc-salary">{t("infonavit.monthlySalary")}</label>
              <MoneyInput id="cc-salary" value={form.salary} onChange={setMoney("salary")} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="cc-age">{t("infonavit.age")}</label>
              <input id="cc-age" type="number" min="18" max="99" inputMode="numeric" value={form.age} onChange={change("age")} />
            </div>
            <div className="form-field">
              <label htmlFor="cc-sex">{t("infonavit.sex")}</label>
              <select id="cc-sex" value={form.sex} onChange={change("sex")}>
                <option value="">{t("infonavit.sexChoose")}</option>
                <option value="hombre">{t("infonavit.sexMale")}</option>
                <option value="mujer">{t("infonavit.sexFemale")}</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="cc-ssv">{t("creditSim.ssvShort")}</label>
              <MoneyInput id="cc-ssv" value={form.ssv} onChange={setMoney("ssv")} />
            </div>
          </div>

          {referenceRate && (
            <p className="form-hint credit-compare__reference-rate">
              {t("creditCompare.referenceRate", { rate: referenceRate.rate, date: new Date(`${referenceRate.asOf}T00:00:00`).toLocaleDateString(i18n.language === "en" ? "en-US" : "es-MX") })}
            </p>
          )}

          <details className="credit-compare__advanced">
            <summary>{t("creditCompare.advanced")}</summary>
            <p className="form-hint">{t("creditCompare.advancedHint")}</p>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="cc-rate">{t("creditCompare.bankRate")}</label>
                <input id="cc-rate" type="number" min="0" step="0.1" value={form.bankRate} onChange={change("bankRate")} />
              </div>
              <div className="form-field">
                <label htmlFor="cc-down">{t("creditCompare.bankDown")}</label>
                <input id="cc-down" type="number" min="0" max="100" value={form.bankDownPct} onChange={change("bankDownPct")} />
              </div>
              <div className="form-field">
                <label htmlFor="cc-years">{t("creditCompare.bankYears")}</label>
                <input id="cc-years" type="number" min="1" max="30" value={form.bankYears} onChange={change("bankYears")} />
              </div>
              <div className="form-field">
                <label htmlFor="cc-closing">{t("creditCompare.closing")}</label>
                <input id="cc-closing" type="number" min="0" max="15" step="0.5" value={form.closingCostsPct} onChange={change("closingCostsPct")} />
              </div>
            </div>
          </details>
        </div>

        <div className="credit-compare__grid">
          {["infonavit", "banco", "contado"].map((key) => {
            const o = by[key];
            const unavailable = key === "infonavit" && !o.available;
            return (
              <article key={key} className={`card credit-option credit-option--${key}${unavailable ? " is-disabled" : ""}`}>
                <h2>{t(`creditCompare.options.${key}`)}</h2>
                <p className="form-hint mt-0">
                  {t(`creditCompare.optionsHint.${key}`)}
                </p>
                {unavailable ? (
                  <p className="form-hint">{t(o.needsSex ? "creditCompare.infonavitNeedsSex" : "creditCompare.infonavitUnavailable")}</p>
                ) : (
                  <>
                    {key === "infonavit" && o.coversAll && <p className="credit-compare__note">{t("creditCompare.coversAll")}</p>}
                    {key === "infonavit" && !o.coversAll && <p className="credit-compare__note credit-compare__note--warn">{t("creditCompare.needsDown", { amount: formatMXN(o.cashNow - result.closingCosts) })}</p>}
                    <dl className="credit-option__rows">
                      {rows(o).map(([label, value, flag]) => (
                        <div key={label} className={flag && badge(o, flag) ? "is-best" : ""}>
                          <dt>{label}</dt>
                          <dd>
                            {value}
                            {flag && badge(o, flag) && <span className="credit-option__badge">{t(`creditCompare.best.${flag}`)}</span>}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </article>
            );
          })}
        </div>

        <p className="form-hint">{t("creditCompare.disclaimer", { closing: form.closingCostsPct })} {t("creditSim.rateNote")}</p>
        {/* 746: la decisión casi siempre se toma entre dos. */}
        <div className="credit-compare__share">
          <button type="button" className="btn btn-outline" onClick={share}>
            {t("creditCompare.share")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => window.print()}>
            {t("creditCompare.print")}
          </button>
        </div>

        <div className="card public-form-card mt-6">
          <h2 className="mt-0">{t("creditCompare.leadTitle")}</h2>
          <p className="form-hint">{t("creditCompare.leadSubtitle")}</p>
          {status === "success" ? (
            <p className="form-hint text-success">
              {t("creditSim.leadSuccess")}
            </p>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <div aria-hidden="true" className="hp-field">
                <label htmlFor="cc-empresa">Empresa</label>
                <input id="cc-empresa" name="empresa" value={lead.empresa} onChange={changeLead} tabIndex={-1} autoComplete="off" />
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="cc-name">{t("contact.name")} <span aria-hidden="true">*</span></label>
                  <input id="cc-name" name="name" autoComplete="name" value={lead.name} onChange={changeLead} aria-invalid={Boolean(errors.name)} />
                  {errors.name && <span className="form-error">{errors.name}</span>}
                </div>
                <div className="form-field">
                  <label htmlFor="cc-phone">{t("contact.phone")} <span aria-hidden="true">*</span></label>
                  <input
                    id="cc-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={t("contactRequest.phonePlaceholder")}
                    value={lead.phone}
                    onChange={changeLead}
                    aria-invalid={Boolean(errors.phone)}
                  />
                  {errors.phone && <span className="form-error">{errors.phone}</span>}
                </div>
              </div>
              {status === "error" && <p className="form-error" role="alert">{t("contact.error")}</p>}
              {status === "rateLimited" && <p className="form-error" role="alert">{t("contact.rateLimited")}</p>}
              <button type="submit" className="btn btn-primary btn-block" disabled={status === "sending"}>
                {status === "sending" ? <span className="spinner" /> : null}
                {status === "sending" ? t("contact.sending") : t("creditSim.leadSubmit")}
              </button>
              <p className="form-hint mt-3 mb-0">
                {t("contact.privacyNotice")} <Link to="/aviso-de-privacidad">{t("contact.privacyLinkLabel")}</Link>.
              </p>
            </form>
          )}
        </div>
      </div>
      <NextStep from="comparador" />
    </>
  );
}
