import FilterSelect from "./FilterSelect";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { buildTemplateContent } from "../lib/documentTemplates";
import { buildContractPdf, downloadContractPdf } from "../lib/contractPdf";
import { notify } from "../lib/toast";
import { notifyLoadError } from "../lib/loadError";
import { selectableAdvisors } from "../lib/selectableAdvisors";

// Generación de documentos a partir de una plantilla personalizada (creada
// en /admin/plantillas-documentos, sin tocar código). A diferencia de
// ContractGenerator (los 3 tipos fijos con firma en pantalla), esta primera
// versión solo llena los marcadores y descarga el PDF: no incluye captura
// de firma todavía.
export default function TemplateDocGenerator() {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState([]);
  const [clients, setClients] = useState([]);
  const [properties, setProperties] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [templateId, setTemplateId] = useState("");
  const [clientId, setClientId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [advisorId, setAdvisorId] = useState("");
  const [customValues, setCustomValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [savedTo, setSavedTo] = useState("");

  useEffect(() => {
    db.getDocumentTemplates().then((data) => setTemplates(data.filter((tpl) => tpl.active))).catch(notifyLoadError);
    db.getClients().then(setClients).catch(() => setClients([]));
    db.getProperties({}).then(setProperties).catch(() => setProperties([]));
    db.getAdvisors().then(setAdvisors).catch(() => setAdvisors([]));
  }, []);

  const template = useMemo(() => templates.find((tpl) => tpl.id === templateId) || null, [templates, templateId]);
  const client = useMemo(() => clients.find((c) => c.id === clientId) || null, [clients, clientId]);
  const property = useMemo(() => properties.find((p) => p.id === propertyId) || null, [properties, propertyId]);
  const advisor = useMemo(() => advisors.find((a) => a.id === advisorId) || null, [advisors, advisorId]);
  const sortedClients = useMemo(() => clients.slice().sort((a, b) => a.name.localeCompare(b.name)), [clients]);
  const sortedProperties = useMemo(() => properties.slice().sort((a, b) => a.title.localeCompare(b.title)), [properties]);

  const changeTemplate = (nextId) => {
    setTemplateId(nextId);
    setCustomValues({});
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!template) return;
    setBusy(true);
    try {
      const content = buildTemplateContent(template, { client, property, advisor, customValues });
      await downloadContractPdf(content);
    } catch (err) {
      notify(err.message || t("documentTemplates.generateError"));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    setBusy(true);
    try {
      const bytes = await buildContractPdf(buildTemplateContent(template, { client, property, advisor, customValues }));
      await db.addClientDocument({ client_id: client.id, doc_type: "contrato", blob: new Blob([bytes], { type: "application/pdf" }), quality_metrics: {} });
      setSavedTo(client.id);
    } catch (err) {
      notify(err.message || t("documentTemplates.generateError"));
    } finally {
      setBusy(false);
    }
  };

  if (templates.length === 0) {
    return (
      <div className="card admin-zone-card">
        <p className="form-hint">{t("documentTemplates.noneActive")}</p>
        <Link to="/admin/plantillas-documentos" className="btn btn-outline btn-sm">
          {t("documentTemplates.manage")}
        </Link>
      </div>
    );
  }

  return (
    <form className="card admin-form" onSubmit={handleGenerate} noValidate style={{ maxWidth: 720 }}>
      <div className="form-field">
        <label htmlFor="tdg-template">{t("documentTemplates.fields.template")}</label>
        <select id="tdg-template" value={templateId} onChange={(e) => changeTemplate(e.target.value)}>
          <option value="">—</option>
          {templates.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.name}
            </option>
          ))}
        </select>
      </div>

      {template && (
        <>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="tdg-client">{t("contracts.client")}</label>
              <select id="tdg-client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">—</option>
                {sortedClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="tdg-property">{t("salesReports.table.property")}</label>
              <FilterSelect id="tdg-property" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">—</option>
                {sortedProperties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </FilterSelect>
            </div>
            <div className="form-field">
              <label htmlFor="tdg-advisor">{t("salesReports.table.advisor")}</label>
              <select id="tdg-advisor" value={advisorId} onChange={(e) => setAdvisorId(e.target.value)}>
                <option value="">—</option>
                {selectableAdvisors(advisors, advisorId).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(template.custom_fields || []).map((cf) => (
            <div className="form-field" key={cf.key}>
              <label htmlFor={`tdg-field-${cf.key}`}>{cf.label}</label>
              <input
                id={`tdg-field-${cf.key}`}
                type={cf.type === "number" ? "number" : cf.type === "date" ? "date" : "text"}
                value={customValues[cf.key] || ""}
                onChange={(e) => setCustomValues((prev) => ({ ...prev, [cf.key]: e.target.value }))}
              />
            </div>
          ))}

          <div className="admin-form__actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <span className="spinner" /> : null}
              {t("documentTemplates.generate")}
            </button>
            {client && (
              <button type="button" className="btn btn-outline" onClick={handleSave} disabled={busy}>
                {t("documentTemplates.saveToFile")}
              </button>
            )}
          </div>
          {client && savedTo === client.id && (
            <p className="form-hint" role="status">
              {t("documentTemplates.savedToFile")} <Link to={`/admin/clientes/${client.id}/documentos`}>{t("documentTemplates.openFile")}</Link>
            </p>
          )}
          <div hidden>
          </div>
        </>
      )}
    </form>
  );
}
