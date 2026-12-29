import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { freeToolJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";
import { formatMXN } from "../lib/format";
import { simularCreditoInfonavit, calcularSubcuentaViviendaPorEmpleos } from "../lib/infonavitSimulator";
import { useUma } from "../lib/useUma";
import { isValidPhone, sendLead } from "../lib/lead";
import "./PublicForms.css";
import NextStep from "../components/NextStep";

const EMPTY = { edad: 30, sexo: "hombre", salarioMensual: 12000, ssv: 0 };
const EMPTY_EMPLEO = { salarioDiario: "", aniosTrabajados: "" };

// Versión pública del simulador de crédito Infonavit. Al final invita a dejar
// nombre y teléfono; llega a Mensajes (canal "simulador") con el resultado, y de
// ahí el equipo lo pasa a Prospectos.
export default function CreditSimulator() {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [lead, setLead] = useState({ name: "", phone: "", empresa: "" });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");
  const [empleos, setEmpleos] = useState([EMPTY_EMPLEO]);

  const uma = useUma();
  const result = useMemo(() => simularCreditoInfonavit(form, uma), [form, uma]);
  const subcuenta = useMemo(() => calcularSubcuentaViviendaPorEmpleos(empleos), [empleos]);
  const change = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const changeLead = (e) => setLead((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  const canBuy = result.capacidadTotal > 0;

  const changeEmpleo = (index, field) => (e) => {
    const value = e.target.value;
    setEmpleos((prev) => prev.map((empleo, i) => (i === index ? { ...empleo, [field]: value } : empleo)));
  };
  const addEmpleo = () => setEmpleos((prev) => [...prev, EMPTY_EMPLEO]);
  const removeEmpleo = (index) => setEmpleos((prev) => prev.filter((_, i) => i !== index));
  const usarSubcuentaEstimada = () => setForm((prev) => ({ ...prev, ssv: Math.round(subcuenta.total) }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!lead.name.trim()) next.name = t("contact.required");
    if (!lead.phone.trim()) next.phone = t("contact.required");
    else if (!isValidPhone(lead.phone)) next.phone = t("contactRequest.invalidPhone");
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStatus("sending");
    const message = [
      "Simulador de crédito Infonavit — pide asesoría.",
      `Edad ${form.edad}, ${form.sexo}, salario mensual ${formatMXN(form.salarioMensual)}, ahorro SSV ${formatMXN(form.ssv)}.`,
      `Resultado: crédito ${formatMXN(result.montoCredito)} + SSV ${formatMXN(result.saldoSsv)} = capacidad ${formatMXN(result.capacidadTotal)}; cuota mensual ${formatMXN(result.pagoMensual)} a ${result.plazoAnios} años.`,
    ].join("\n");
    const outcome = await sendLead({
      rateKey: "acl_simulador_last_submit",
      honeypot: lead.empresa,
      name: lead.name,
      phone: lead.phone,
      message,
      channel: "simulador",
      details: { edad: Number(form.edad), sexo: form.sexo, salario: Number(form.salarioMensual), ssv: Number(form.ssv), capacidad: Math.round(result.capacidadTotal) },
    });
    setStatus(outcome);
    if (outcome === "success") setLead({ name: "", phone: "", empresa: "" });
  };

  return (
    <>
      <Seo
        title={t("creditSim.seoTitle")}
        description={t("creditSim.seoDescription")}
        jsonLd={freeToolJsonLd({ name: t("creditSim.seoTitle"), description: t("creditSim.seoDescription"), url: `${siteOrigin()}/simulador-credito` })}
      />
      <div className="container public-form-page">
        <div className="section-heading m-section">
          <h1 style={{ fontSize: "2rem" }}>{t("creditSim.title")}</h1>
          <p>{t("creditSim.subtitle")}</p>
        </div>

        <div className="card public-form-card">
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="cs-edad">{t("infonavit.age")}</label>
              <input id="cs-edad" type="number" min="18" max="99" inputMode="numeric" value={form.edad} onChange={change("edad")} />
            </div>
            <div className="form-field">
              <label htmlFor="cs-sexo">{t("infonavit.sex")}</label>
              <select id="cs-sexo" value={form.sexo} onChange={change("sexo")}>
                <option value="hombre">{t("infonavit.sexMale")}</option>
                <option value="mujer">{t("infonavit.sexFemale")}</option>
              </select>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="cs-salario">{t("infonavit.monthlySalary")}</label>
            <input id="cs-salario" type="number" min="0" inputMode="numeric" value={form.salarioMensual} onChange={change("salarioMensual")} />
          </div>
          <div className="form-field">
            <label htmlFor="cs-ssv">{t("creditSim.ssv")}</label>
            <input id="cs-ssv" type="number" min="0" inputMode="numeric" value={form.ssv} onChange={change("ssv")} />
            <span className="form-hint">{t("creditSim.ssvHint")}</span>
          </div>
        </div>

        <div className="card public-form-card mt-6">
          <h2 className="mt-0">{t("creditSim.ssvCalc.title")}</h2>
          <p className="form-hint">{t("creditSim.ssvCalc.subtitle")}</p>

          <div className="ssv-calc-table">
            <div className="ssv-calc-table__row ssv-calc-table__row--head">
              <span>{t("creditSim.ssvCalc.dailySalary")}</span>
              <span>{t("creditSim.ssvCalc.yearsWorked")}</span>
              <span>{t("creditSim.ssvCalc.subtotal")}</span>
              <span />
            </div>
            {empleos.map((empleo, index) => {
              const fila = subcuenta.detalle[index];
              return (
                <div className="ssv-calc-table__row" key={index}>
                  <input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    aria-label={t("creditSim.ssvCalc.dailySalary")}
                    value={empleo.salarioDiario}
                    onChange={changeEmpleo(index, "salarioDiario")}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    inputMode="decimal"
                    aria-label={t("creditSim.ssvCalc.yearsWorked")}
                    value={empleo.aniosTrabajados}
                    onChange={changeEmpleo(index, "aniosTrabajados")}
                  />
                  <span className="ssv-calc-table__subtotal">{formatMXN(fila ? fila.total : 0)}</span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => removeEmpleo(index)}
                    disabled={empleos.length === 1}
                    aria-label={t("creditSim.ssvCalc.removeJob")}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>

          <button type="button" className="btn btn-outline btn-sm mt-3" onClick={addEmpleo}>
            {t("creditSim.ssvCalc.addJob")}
          </button>

          <div className="public-form-result mt-6">
            <span className="public-form-result__label">{t("creditSim.ssvCalc.estimatedTotal")}</span>
            <span className="public-form-result__value">{formatMXN(subcuenta.total)}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={usarSubcuentaEstimada}>
              {t("creditSim.ssvCalc.useInSimulator")}
            </button>
            <p className="form-hint mb-0">
              {t("creditSim.ssvCalc.disclaimer")}
            </p>
          </div>
        </div>

        <div className="card public-form-card mt-6">
          <div className="public-form-result">
            <span className="public-form-result__label">{t("infonavit.totalCapacity")}</span>
            <span className="public-form-result__value">{formatMXN(result.capacidadTotal)}</span>
            <div className="public-form-result__rows">
              <span>
                {t("infonavit.creditAmount")}: <strong>{formatMXN(result.montoCredito)}</strong>
              </span>
              <span>
                {t("infonavit.ssvBalance")}: <strong>{formatMXN(result.saldoSsv)}</strong>
              </span>
              <span>
                {t("infonavit.monthlyPayment")}: <strong>{formatMXN(result.pagoMensual)}</strong>
              </span>
              <span>
                {t("creditSim.term")}: <strong>{t("creditSim.years", { count: result.plazoAnios })}</strong>
              </span>
            </div>
            {canBuy && (
              <Link to={`/propiedades?max=${Math.floor(result.capacidadTotal)}`} className="btn btn-outline btn-sm">
                {t("creditSim.seeProperties")}
              </Link>
            )}
            <Link to="/comparar-creditos" className="btn btn-outline btn-sm">
              {t("creditSim.compare")}
            </Link>
            <p className="form-hint mb-0">
              {t("creditSim.disclaimer", { uma: formatMXN(uma.mensual) })}
            </p>
          </div>
        </div>

        <div className="card public-form-card mt-6">
          <h2 className="mt-0">{t("creditSim.leadTitle")}</h2>
          <p className="form-hint">{t("creditSim.leadSubtitle")}</p>
          {status === "success" ? (
            <p className="form-hint text-success">
              {t("creditSim.leadSuccess")}
            </p>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <div aria-hidden="true" className="hp-field">
                <label htmlFor="cs-empresa">Empresa</label>
                <input id="cs-empresa" name="empresa" value={lead.empresa} onChange={changeLead} tabIndex={-1} autoComplete="off" />
              </div>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="cs-name">{t("contact.name")}</label>
                  <input id="cs-name" name="name" autoComplete="name" value={lead.name} onChange={changeLead} aria-invalid={Boolean(errors.name)} />
                  {errors.name && <span className="form-error">{errors.name}</span>}
                </div>
                <div className="form-field">
                  <label htmlFor="cs-phone">{t("contact.phone")}</label>
                  <input
                    id="cs-phone"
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
      <NextStep from="simulador" />
    </>
  );
}
