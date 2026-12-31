import FilterSelect from "../../components/FilterSelect";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import {
  emptyForm,
  validateSections,
  toPayload,
  toFormValues,
  formatFecha,
} from "../../lib/perfilamientoShared";
import { downloadSolicitudAvaluoOfficialPdf } from "../../lib/solicitudAvaluoOfficialPdf";
import { FieldGroup, ReadSection } from "../../components/PerfilamientoManager";
import {
  SOLICITUD_AVALUO_SECTIONS,
  solicitudAvaluoNombre,
  clienteToDerechohabiente,
  clienteToPropietario,
  propiedadToVivienda,
} from "../../lib/solicitudAvaluo";
import "./AdminClientProfiling.css";
import "./admin.css";
import { useRecordView } from "../../lib/useRecordView";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { tryAction } from "../../lib/loadError";
import LoadFailed from "../../components/LoadFailed";
import SolicitudSeguimiento from "../../components/SolicitudSeguimiento";

export default function AdminSolicitudAvaluo() {
  const { t } = useTranslation();
  const location = useLocation();

  const [list, setList] = useState([]);
  const [clients, setClients] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false); // 1106: no es lo mismo que «no hay ninguna»
  const [current, setCurrent] = useState(null);
  const [mode, setView] = useRecordView(current, (id) => openRecord(id));
  const [form, setForm] = useState(() => emptyForm(SOLICITUD_AVALUO_SECTIONS));
  const [clienteId, setClienteId] = useState("");
  const [propietarioClienteId, setPropietarioClienteId] = useState("");
  const [propiedadId, setPropiedadId] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyPdfId, setBusyPdfId] = useState(null);
  const [revealedKeys] = useState(new Set());

  const load = () => {
    setLoading(true);
    setLoadFailed(false);
    db.getSolicitudesAvaluo()
      .then(setList)
      .catch((err) => {
        console.error("AdminSolicitudAvaluo: no se pudo cargar la lista", err);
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
  // avalúo" en AdminClientForm) con el cliente ya elegido — abre
  // directamente una solicitud nueva con ese cliente preseleccionado como
  // derechohabiente, sin que el asesor tenga que volver a buscarlo.
  useEffect(() => {
    const prefillId = location.state?.prefillClienteId;
    if (!prefillId || clients.length === 0) return;
    setCurrent(null);
    setForm(emptyForm(SOLICITUD_AVALUO_SECTIONS));
    setPropietarioClienteId("");
    setPropiedadId("");
    setErrors({});
    setView("nueva", { replace: true });
    handleClienteChange(prefillId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, location.state]);

  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]));
  const propertyById = Object.fromEntries(properties.map((p) => [p.id, p]));

  const handleChange = (key, rawValue) => {
    const field = SOLICITUD_AVALUO_SECTIONS.flatMap((s) => s.fields).find((f) => f.key === key);
    let value = rawValue;
    if (field?.uppercase) value = value.toUpperCase();
    if (field?.format === "telefono" || field?.format === "nss") {
      value = value.replace(/\D/g, "").slice(0, field.format === "nss" ? 11 : 10);
    }
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Solo rellena los campos que el formulario todavía tiene vacíos — nunca
  // pisa algo que el asesor ya escribió o corrigió a mano.
  const fillEmpty = (patch) => {
    setForm((prev) => {
      const next = { ...prev };
      for (const [key, value] of Object.entries(patch)) {
        if (!next[key]) next[key] = value;
      }
      return next;
    });
  };

  // Al elegir el cliente derechohabiente se precarga la sección 1 con sus
  // datos generales y, si tiene un perfilamiento de comprador capturado, con
  // ese detalle (NSS, domicilio, teléfono) — ahorra volver a teclear lo que
  // ya se capturó en Clientes.
  const handleClienteChange = async (id) => {
    setClienteId(id);
    const client = clientById[id];
    if (!client) return;
    try {
      const perfiles = await db.getPerfilamientosComprador(id);
      const full = perfiles[0] ? await db.getPerfilamientoCompradorById(perfiles[0].id) : null;
      fillEmpty(clienteToDerechohabiente(client, full));
    } catch {
      fillEmpty(clienteToDerechohabiente(client, null));
    }
  };

  // Mismo autollenado, pero para la sección 2 (propietario actual de la
  // vivienda — normalmente el vendedor de la operación). No se guarda como
  // relación en la base de datos: es solo un atajo para traer los datos una
  // vez, de ahí en más los campos son los que se editan y se guardan.
  const handlePropietarioClienteChange = async (id) => {
    setPropietarioClienteId(id);
    const client = clientById[id];
    if (!client) return;
    try {
      const perfiles = await db.getPerfilamientosVendedor(id);
      const full = perfiles[0] ? await db.getPerfilamientoVendedorById(perfiles[0].id) : null;
      fillEmpty(clienteToPropietario(client, full));
    } catch {
      fillEmpty(clienteToPropietario(client, null));
    }
  };

  // Al elegir la propiedad se precarga la sección 3 con su dirección y zona.
  const handlePropiedadChange = (id) => {
    setPropiedadId(id);
    fillEmpty(propiedadToVivienda(propertyById[id]));
  };

  const startNew = () => {
    setCurrent(null);
    setForm(emptyForm(SOLICITUD_AVALUO_SECTIONS));
    setClienteId("");
    setPropietarioClienteId("");
    setPropiedadId("");
    setErrors({});
    setView("nueva");
  };

  const openRecord = async (id) => {
    let full;
    try {
      full = await db.getSolicitudAvaluoById(id);
      if (!full) throw new Error(t("solicitudAvaluo.notFound"));
    } catch (err) {
      notify(err.message || t("solicitudAvaluo.notFound"));
      return;
    }
    setCurrent(full);
    setClienteId(full.cliente_id || "");
    setPropietarioClienteId("");
    setPropiedadId(full.propiedad_id || "");
    setView(full.id, { replace: id === new URLSearchParams(window.location.search).get("vista") });
  };

  const startEdit = () => {
    setForm({ ...emptyForm(SOLICITUD_AVALUO_SECTIONS), ...toFormValues(current) });
    setErrors({});
    setView("editar");
  };

  const save = async ({ withPdf }) => {
    const nextErrors = validateSections(SOLICITUD_AVALUO_SECTIONS, form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const payload = { ...toPayload(SOLICITUD_AVALUO_SECTIONS, form), cliente_id: clienteId || null, propiedad_id: propiedadId || null };
      const saved = current ? await db.updateSolicitudAvaluo(current.id, payload) : await db.addSolicitudAvaluo(payload);
      const full = (await db.getSolicitudAvaluoById(saved.id)) || saved;
      setCurrent(full);
      setView(full.id, { replace: true });
      load();
      if (withPdf) {
        await downloadSolicitudAvaluoOfficialPdf(full, solicitudAvaluoNombre(full));
      }
    } catch (err) {
      notify(err.message || t("solicitudAvaluo.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const downloadById = async (id) => {
    setBusyPdfId(id);
    try {
      const full = await db.getSolicitudAvaluoById(id);
      if (!full) throw new Error(t("solicitudAvaluo.notFound"));
      await downloadSolicitudAvaluoOfficialPdf(full, solicitudAvaluoNombre(full));
    } catch (err) {
      notify(err.message || t("solicitudAvaluo.pdfError"));
    } finally {
      setBusyPdfId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!await confirmDialog(t("common.confirmDelete"))) return;
    if (!(await tryAction(() => db.deleteSolicitudAvaluo(id)))) return;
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
          <h1>{t("solicitudAvaluo.title")}</h1>
          <p className="form-hint">{t("solicitudAvaluo.subtitle")}</p>
        </div>
        {mode === "list" && (
          <div className="admin-header__actions">
            <button type="button" className="btn btn-primary" onClick={startNew}>
              {t("solicitudAvaluo.new")}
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
                  <th>{t("solicitudAvaluo.list.derechohabiente")}</th>
                  <th>{t("solicitudAvaluo.list.vivienda")}</th>
                  <th>{t("solicitudAvaluo.list.destino")}</th>
                  <th>{t("solicitudAvaluo.list.createdAt")}</th>
                  <th>{t("tracking.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={6}>{t("solicitudAvaluo.list.empty")}</td>
                  </tr>
                ) : (
                  list.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {solicitudAvaluoNombre(item)}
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
              <label htmlFor="sa-cliente">{t("solicitudAvaluo.linkClient")}</label>
              <FilterSelect id="sa-cliente" value={clienteId} onChange={(e) => handleClienteChange(e.target.value)}>
                <option value="">{t("valuation.history.none")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
              <span className="form-hint">{t("solicitudAvaluo.linkClientHint")}</span>
            </div>
            <div className="form-field">
              <label htmlFor="sa-propietario-cliente">{t("solicitudAvaluo.autofillOwner")}</label>
              <FilterSelect id="sa-propietario-cliente" value={propietarioClienteId} onChange={(e) => handlePropietarioClienteChange(e.target.value)}>
                <option value="">{t("valuation.history.none")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
              <span className="form-hint">{t("solicitudAvaluo.autofillOwnerHint")}</span>
            </div>
            <div className="form-field">
              <label htmlFor="sa-propiedad">{t("solicitudAvaluo.linkProperty")}</label>
              <FilterSelect id="sa-propiedad" value={propiedadId} onChange={(e) => handlePropiedadChange(e.target.value)}>
                <option value="">{t("valuation.history.none")}</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </FilterSelect>
            </div>
          </div>

          {SOLICITUD_AVALUO_SECTIONS.map((section) => (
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
              <span className="form-hint">{t("solicitudAvaluo.linkClient")}</span>
              <p>{clientById[current.cliente_id]?.name || "—"}</p>
            </div>
            <div>
              <span className="form-hint">{t("solicitudAvaluo.linkProperty")}</span>
              <p>{propertyById[current.propiedad_id]?.title || "—"}</p>
            </div>
          </div>

          {/* Sin la columna (SQL 0175 sin correr) no se ofrece. */}
          {"estatus" in current && (
            <SolicitudSeguimiento key={current.id} kind="avaluo" record={current} save={(id, values) => db.updateSolicitudAvaluo(id, values)} onSaved={(saved) => { setCurrent((c) => ({ ...c, ...saved })); load(); }} />
          )}

          {SOLICITUD_AVALUO_SECTIONS.map((section) => (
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
