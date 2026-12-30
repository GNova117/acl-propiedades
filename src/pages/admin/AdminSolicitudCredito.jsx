import FilterSelect from "../../components/FilterSelect";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { emptyForm, validateSections, toPayload, toFormValues, formatFecha } from "../../lib/perfilamientoShared";
import { downloadSolicitudCreditoPdf } from "../../lib/solicitudCreditoPdf";
import { FieldGroup, ReadSection } from "../../components/PerfilamientoManager";
import {
  SOLICITUD_CREDITO_SECTIONS,
  solicitudCreditoNombre,
  clienteToDerechohabienteCredito,
  propiedadToViviendaCredito,
} from "../../lib/solicitudCredito";
import "./AdminClientProfiling.css";
import "./admin.css";
import { useRecordView } from "../../lib/useRecordView";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { tryAction } from "../../lib/loadError";
import LoadFailed from "../../components/LoadFailed";
import SolicitudSeguimiento from "../../components/SolicitudSeguimiento";

export default function AdminSolicitudCredito() {
  const { t } = useTranslation();
  const location = useLocation();

  const [list, setList] = useState([]);
  const [clients, setClients] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false); // 1106: no es lo mismo que «no hay ninguna»
  const [current, setCurrent] = useState(null);
  const [mode, setView] = useRecordView(current, (id) => openRecord(id));
  const [form, setForm] = useState(() => emptyForm(SOLICITUD_CREDITO_SECTIONS));
  const [clienteId, setClienteId] = useState("");
  const [propiedadId, setPropiedadId] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyPdfId, setBusyPdfId] = useState(null);
  const [revealedKeys] = useState(new Set());

  const load = () => {
    setLoading(true);
    setLoadFailed(false);
    db.getSolicitudesCredito()
      .then(setList)
      .catch((err) => {
        console.error("AdminSolicitudCredito: no se pudo cargar la lista", err);
        setList([]);
        setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(load, []);
  useEffect(() => {
    db.getClients().then(setClients).catch(() => setClients([]));
    db.getProperties().then(setProperties).catch(() => setProperties([]));
  }, []);

  // Llega aquí desde la ficha de un cliente INFONAVIT (botón "Solicitud de
  // crédito" en AdminClientForm) con el cliente ya elegido — abre
  // directamente una solicitud nueva con ese cliente preseleccionado, sin
  // que el asesor tenga que volver a buscarlo en el combo.
  useEffect(() => {
    const prefillId = location.state?.prefillClienteId;
    if (!prefillId || clients.length === 0) return;
    setCurrent(null);
    setForm(emptyForm(SOLICITUD_CREDITO_SECTIONS));
    setPropiedadId("");
    setErrors({});
    setView("nueva", { replace: true });
    handleClienteChange(prefillId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, location.state]);

  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]));
  const propertyById = Object.fromEntries(properties.map((p) => [p.id, p]));

  const handleChange = (key, rawValue) => {
    const field = SOLICITUD_CREDITO_SECTIONS.flatMap((s) => s.fields).find((f) => f.key === key);
    let value = rawValue;
    if (field?.uppercase) value = value.toUpperCase();
    if (field?.format === "telefono" || field?.format === "nss") {
      value = value.replace(/\D/g, "").slice(0, field.format === "nss" ? 11 : 10);
    }
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Solo rellena los campos que el formulario todavía tiene vacíos — nunca
  // pisa algo que el asesor ya haya escrito o corregido a mano.
  const fillEmpty = (patch) => {
    setForm((prev) => {
      const next = { ...prev };
      for (const [key, value] of Object.entries(patch)) {
        if (!next[key]) next[key] = value;
      }
      return next;
    });
  };

  // Al elegir el cliente derechohabiente se precarga la sección 5 con sus
  // datos generales y, si tiene un perfilamiento de comprador capturado,
  // con ese detalle (NSS, CURP, domicilio, teléfono, correo). Si el cliente
  // está segmentado como "infonavit" (ver clients.financiamiento), también
  // se preselecciona el producto de la sección 1 — sigue siendo editable.
  const handleClienteChange = async (id) => {
    setClienteId(id);
    const client = clientById[id];
    if (!client) return;
    if (client.financiamiento === "infonavit") fillEmpty({ producto: "Infonavit" });
    try {
      const perfiles = await db.getPerfilamientosComprador(id);
      const full = perfiles[0] ? await db.getPerfilamientoCompradorById(perfiles[0].id) : null;
      fillEmpty(clienteToDerechohabienteCredito(client, full));
    } catch {
      fillEmpty(clienteToDerechohabienteCredito(client, null));
    }
  };

  // Al elegir la propiedad se precarga la sección 3 con su dirección y zona.
  const handlePropiedadChange = (id) => {
    setPropiedadId(id);
    fillEmpty(propiedadToViviendaCredito(propertyById[id]));
  };

  const startNew = () => {
    setCurrent(null);
    setForm(emptyForm(SOLICITUD_CREDITO_SECTIONS));
    setClienteId("");
    setPropiedadId("");
    setErrors({});
    setView("nueva");
  };

  const openRecord = async (id) => {
    let full;
    try {
      full = await db.getSolicitudCreditoById(id);
      if (!full) throw new Error(t("solicitudCredito.notFound"));
    } catch (err) {
      notify(err.message || t("solicitudCredito.notFound"));
      return;
    }
    setCurrent(full);
    setClienteId(full.cliente_id || "");
    setPropiedadId(full.propiedad_id || "");
    setView(full.id, { replace: id === new URLSearchParams(window.location.search).get("vista") });
  };

  const startEdit = () => {
    setForm({ ...emptyForm(SOLICITUD_CREDITO_SECTIONS), ...toFormValues(current) });
    setErrors({});
    setView("editar");
  };

  const save = async ({ withPdf }) => {
    const nextErrors = validateSections(SOLICITUD_CREDITO_SECTIONS, form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const payload = { ...toPayload(SOLICITUD_CREDITO_SECTIONS, form), cliente_id: clienteId || null, propiedad_id: propiedadId || null };
      const saved = current ? await db.updateSolicitudCredito(current.id, payload) : await db.addSolicitudCredito(payload);
      const full = (await db.getSolicitudCreditoById(saved.id)) || saved;
      setCurrent(full);
      setView(full.id, { replace: true });
      load();
      if (withPdf) {
        await downloadSolicitudCreditoPdf(full, solicitudCreditoNombre(full));
      }
    } catch (err) {
      notify(err.message || t("solicitudCredito.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const downloadById = async (id) => {
    setBusyPdfId(id);
    try {
      const full = await db.getSolicitudCreditoById(id);
      if (!full) throw new Error(t("solicitudCredito.notFound"));
      await downloadSolicitudCreditoPdf(full, solicitudCreditoNombre(full));
    } catch (err) {
      notify(err.message || t("solicitudCredito.pdfError"));
    } finally {
      setBusyPdfId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!await confirmDialog(t("common.confirmDelete"))) return;
    if (!(await tryAction(() => db.deleteSolicitudCredito(id)))) return;
    if (current?.id === id) {
      setCurrent(null);
      setView("", { replace: true });
    }
    load();
  };

  if (loading) return <LoadingState />;

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("solicitudCredito.title")}</h1>
          <p className="form-hint">{t("solicitudCredito.subtitle")}</p>
        </div>
        {mode === "list" && (
          <div className="admin-header__actions">
            <button type="button" className="btn btn-primary" onClick={startNew}>
              {t("solicitudCredito.new")}
            </button>
          </div>
        )}
      </div>

      {mode === "list" && loadFailed && <LoadFailed onRetry={load} />}

      {mode === "list" && !loadFailed && (
        <>
          <div className="card admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("solicitudCredito.list.derechohabiente")}</th>
                  <th>{t("solicitudCredito.list.vivienda")}</th>
                  <th>{t("solicitudCredito.list.destino")}</th>
                  <th>{t("solicitudCredito.list.createdAt")}</th>
                  <th>{t("tracking.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={5}>{t("solicitudCredito.list.empty")}</td>
                  </tr>
                ) : (
                  list.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {solicitudCreditoNombre(item)}
                        {clientById[item.cliente_id] ? ` · ${clientById[item.cliente_id].name}` : ""}
                      </td>
                      <td>{item.viv_calle || propertyById[item.propiedad_id]?.title || "—"}</td>
                      <td>{item.destino_credito || "—"}</td>
                      <td>{formatFecha(item.fecha_creacion)}</td>
                      <td>{item.estatus ? t(`tracking.statuses.${item.estatus}`) : "—"}</td>
                      <td className="admin-table__actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openRecord(item.id)}>
                          {t("profiling.open")}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => downloadById(item.id)}
                          disabled={busyPdfId === item.id}
                        >
                          {busyPdfId === item.id ? <span className="spinner" /> : null}
                          {t("profiling.downloadPdf")}
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(item.id)}>
                          {t("common.delete")}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        </>
      )}

      {mode === "form" && (
        <form
          className="card admin-form profiling-form"
          onSubmit={(e) => {
            e.preventDefault();
            save({ withPdf: false });
          }}
          noValidate
        >
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="sc-cliente">{t("solicitudCredito.linkClient")}</label>
              <FilterSelect id="sc-cliente" value={clienteId} onChange={(e) => handleClienteChange(e.target.value)}>
                <option value="">{t("valuation.history.none")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
              <span className="form-hint">{t("solicitudCredito.linkClientHint")}</span>
            </div>
            <div className="form-field">
              <label htmlFor="sc-propiedad">{t("solicitudCredito.linkProperty")}</label>
              <FilterSelect id="sc-propiedad" value={propiedadId} onChange={(e) => handlePropiedadChange(e.target.value)}>
                <option value="">{t("valuation.history.none")}</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </FilterSelect>
            </div>
          </div>

          {SOLICITUD_CREDITO_SECTIONS.map((section) => (
            <div key={section.key}>
              <h2 className="profiling-section-title">{t(section.titleKey)}</h2>
              <FieldGroup fields={section.fields} form={form} errors={errors} revealedKeys={revealedKeys} onToggleReveal={() => {}} onChange={handleChange} />
            </div>
          ))}

          <div className="admin-form__actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : null}
              {t("common.save")}
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => save({ withPdf: true })}>
              {t("profiling.saveAndPdf")}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setErrors({});
                setView(current ? current.id : "");
              }}
            >
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}

      {mode === "read" && current && (
        <div className="card admin-form">
          <div className="form-row">
            <div>
              <span className="form-hint">{t("solicitudCredito.linkClient")}</span>
              <p>{clientById[current.cliente_id]?.name || "—"}</p>
            </div>
            <div>
              <span className="form-hint">{t("solicitudCredito.linkProperty")}</span>
              <p>{propertyById[current.propiedad_id]?.title || "—"}</p>
            </div>
          </div>

          {/* Sin la columna (SQL 0175 sin correr) no se ofrece. */}
          {"estatus" in current && (
            <SolicitudSeguimiento key={current.id} kind="credito" record={current} save={(id, values) => db.updateSolicitudCredito(id, values)} onSaved={(saved) => { setCurrent((c) => ({ ...c, ...saved })); load(); }} />
          )}

          {SOLICITUD_CREDITO_SECTIONS.map((section) => (
            <div key={section.key}>
              <h2 className="profiling-section-title">{t(section.titleKey)}</h2>
              <ReadSection fields={section.fields} record={current} revealedKeys={revealedKeys} onToggleReveal={() => {}} />
            </div>
          ))}

          <div className="admin-form__actions">
            <button type="button" className="btn btn-primary" onClick={startEdit}>
              {t("common.edit")}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => downloadById(current.id)} disabled={busyPdfId === current.id}>
              {busyPdfId === current.id ? <span className="spinner" /> : null}
              {t("profiling.downloadPdf")}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setView("")}>
              {t("profiling.backToList")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
