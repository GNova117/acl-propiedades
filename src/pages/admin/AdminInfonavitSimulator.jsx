import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { advisorWhatsappHref } from "../../lib/advisorPage";
import { notify } from "../../lib/toast";
import { formatMXN } from "../../lib/format";
import { UMA_2026, simularCreditoInfonavit, calcularSubcuentaViviendaPorEmpleos } from "../../lib/infonavitSimulator";
import "./AdminInfonavitSimulator.css";
import "./admin.css";

const EMPTY = { edad: 30, sexo: "hombre", salarioMensual: 12000, ssv: 0 };
const EMPTY_EMPLEO = { salarioDiario: "", aniosTrabajados: "" };

export default function AdminInfonavitSimulator() {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [empleos, setEmpleos] = useState([EMPTY_EMPLEO]);
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    db.getClients().then(setClients).catch(() => setClients([])); // sin permiso de clientes, solo se simula
  }, []);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const result = useMemo(() => simularCreditoInfonavit(form), [form]);
  const subcuenta = useMemo(() => calcularSubcuentaViviendaPorEmpleos(empleos), [empleos]);

  const changeEmpleo = (index, field) => (e) => {
    const value = e.target.value;
    setEmpleos((prev) => prev.map((empleo, i) => (i === index ? { ...empleo, [field]: value } : empleo)));
  };
  const addEmpleo = () => setEmpleos((prev) => [...prev, EMPTY_EMPLEO]);
  const removeEmpleo = (index) => setEmpleos((prev) => prev.filter((_, i) => i !== index));
  const usarSubcuentaEstimada = () => setForm((prev) => ({ ...prev, ssv: Math.round(subcuenta.total) }));

  // 1119: el resultado, en texto, para mandarlo al cliente o dejarlo en su ficha.
  const client = clients.find((c) => c.id === clientId);
  const summary = () =>
    t("infonavit.summary", {
      name: client ? ` · ${client.name}` : "",
      total: formatMXN(result.capacidadTotal),
      credit: formatMXN(result.montoCredito),
      ssv: formatMXN(result.saldoSsv),
      payment: formatMXN(result.pagoMensual),
      years: result.plazoAnios,
      rate: result.tasaAnual.toFixed(2),
    });
  const saveToClient = async () => {
    setSaving(true);
    try {
      await db.addInternalNote({ entityType: "client", entityId: client.id, body: summary() });
      notify(t("infonavit.saved"));
    } catch (err) {
      notify(err.message || t("infonavit.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("infonavit.title")}</h1>
          <p className="form-hint">{t("infonavit.subtitle")}</p>
        </div>
      </div>

      <div className="infonavit-layout">
        <div className="card infonavit-form">
          {clients.length > 0 && (
            <div className="form-field">
              <label htmlFor="inf-client">{t("infonavit.client")}</label>
              <select id="inf-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">{t("infonavit.noClient")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="inf-edad">{t("infonavit.age")}</label>
              <input id="inf-edad" type="number" min="18" max="99" value={form.edad} onChange={handleChange("edad")} />
            </div>
            <div className="form-field">
              <label htmlFor="inf-sexo">{t("infonavit.sex")}</label>
              <select id="inf-sexo" value={form.sexo} onChange={handleChange("sexo")}>
                <option value="hombre">{t("infonavit.sexMale")}</option>
                <option value="mujer">{t("infonavit.sexFemale")}</option>
              </select>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="inf-salario">{t("infonavit.monthlySalary")}</label>
            <input id="inf-salario" type="number" min="0" value={form.salarioMensual} onChange={handleChange("salarioMensual")} />
          </div>

          <div className="form-field">
            <label htmlFor="inf-ssv">{t("infonavit.ssv")}</label>
            <input id="inf-ssv" type="number" min="0" value={form.ssv} onChange={handleChange("ssv")} />
          </div>

          <div className="infonavit-params">
            <h2>{t("infonavit.parametersTitle")}</h2>
            <dl>
              <div>
                <dt>{t("infonavit.umaMonthly")}</dt>
                <dd>{formatMXN(UMA_2026.mensual)}</dd>
              </div>
              <div>
                <dt>{t("infonavit.salaryInUma")}</dt>
                <dd>{result.salarioEnUma.toFixed(2)} UMA</dd>
              </div>
              <div>
                <dt>{t("infonavit.assignedRate")}</dt>
                <dd>{result.tasaAnual.toFixed(2)}%</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="card infonavit-form">
          <h3>{t("creditSim.ssvCalc.title")}</h3>
          <p className="form-hint mt-n2">{t("creditSim.ssvCalc.subtitle")}</p>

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
                    className="field-control"
                    aria-label={t("creditSim.ssvCalc.dailySalary")}
                    value={empleo.salarioDiario}
                    onChange={changeEmpleo(index, "salarioDiario")}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    inputMode="decimal"
                    className="field-control"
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

          <button type="button" className="btn btn-outline btn-sm" onClick={addEmpleo} style={{ marginTop: "0.25rem", alignSelf: "flex-start" }}>
            {t("creditSim.ssvCalc.addJob")}
          </button>

          <div className="infonavit-ssv-total">
            <span>{t("creditSim.ssvCalc.estimatedTotal")}</span>
            <strong>{formatMXN(subcuenta.total)}</strong>
            <button type="button" className="btn btn-primary btn-sm" onClick={usarSubcuentaEstimada}>
              {t("creditSim.ssvCalc.useInSimulator")}
            </button>
          </div>
          <p className="form-hint mb-0">
            {t("creditSim.ssvCalc.disclaimer")}
          </p>
        </div>

        <div className="card infonavit-hero">
          <span className="infonavit-hero__label">{t("infonavit.totalCapacity")}</span>
          <span className="infonavit-hero__value">{formatMXN(result.capacidadTotal)}</span>
          <div className="infonavit-hero__breakdown">
            <span>{t("infonavit.creditAmount")}: <strong>{formatMXN(result.montoCredito)}</strong></span>
            <span>{t("infonavit.ssvBalance")}: <strong>{formatMXN(result.saldoSsv)}</strong></span>
          </div>
          <div className="infonavit-hero__payment">
            {t("infonavit.monthlyPayment")}: <strong>{formatMXN(result.pagoMensual)}</strong>
          </div>
          <div className="infonavit-hero__payment">
            {t("infonavit.term")}: <strong>{t("infonavit.termYears", { years: result.plazoAnios })}</strong>
          </div>
          <div className="infonavit-hero__actions">
            <a className="btn btn-outline btn-sm" href={advisorWhatsappHref({ phone: client?.phone }, summary()) || `https://wa.me/?text=${encodeURIComponent(summary())}`} target="_blank" rel="noopener noreferrer">
              {t("infonavit.send")}
            </a>
            <button type="button" className="btn btn-outline btn-sm" onClick={saveToClient} disabled={!client || saving} data-write-only>
              {t("infonavit.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
