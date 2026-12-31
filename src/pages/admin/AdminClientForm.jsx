import ClientSummary from "../../components/ClientSummary";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { CLIENT_TYPES, FINANCIAMIENTO_TYPES } from "../../lib/format";
import { CLIENT_ADDRESS_FIELDS, CLIENT_EXPEDIENTE_KEYS, clientSheetData, clientSheetSections } from "../../lib/clientExpedienteFields";
import {
  clampStep,
  clientFormSteps,
  clientFormToRecord,
  draftableForm,
  furthestReachableStep,
  prefillNameParts,
  progressPercent,
  recordToClientForm,
  requiredFormKeys,
  stepsWithErrors,
  validateClientForm,
  validateClientQuick,
  validateClientStep,
} from "../../lib/clientFormSteps";
import { clearDraft, draftKey, isMeaningful, loadDraft, saveDraft } from "../../lib/formDraft";
import { downloadMultiPerfilamientoPdf } from "../../lib/perfilamientoPdf";
import InternalNotes from "../../components/InternalNotes";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError, notifyMissing } from "../../lib/loadError";
import { useUnsavedChanges } from "../../lib/useUnsavedChanges";
import DuplicateWarning from "../../components/DuplicateWarning";
import { tagCounts } from "../../lib/clientFollowup";
import SecretInput from "../../components/SecretInput";
import { NO_AUTOFILL_PROPS } from "../../lib/noAutofill";
import ReadOnlyScope from "../../components/ReadOnlyScope";
import { useAuth } from "../../context/useAuth.js";
import { useRecordName } from "../../lib/recordName";

// Un campo del expediente (mismos tipos que el perfilamiento, ver FieldInput en PerfilamientoManager.jsx, más la lista con
// texto libre del tipo de sociedad). Ninguno deja que el navegador rellene datos guardados: es el expediente de OTRA persona.
function ExpedienteFieldInput({ field, value, onChange, describedBy, required = false, invalid = false }) {
  const common = {
    id: `c-${field.key}`,
    value: value ?? "",
    onChange,
    "aria-required": required || undefined,
    "aria-invalid": invalid || undefined,
    "aria-describedby": describedBy,
    ...NO_AUTOFILL_PROPS,
  };
  if (field.type === "textarea") return <textarea {...common} rows={3} />;
  if (field.type === "select") {
    return (
      <select {...common}>
        <option value="">—</option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === "combo") {
    return (
      <>
        <input {...common} type="text" list={`c-${field.key}-options`} />
        <datalist id={`c-${field.key}-options`}>
          {field.options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </>
    );
  }
  const type = ["date", "email", "tel"].includes(field.type) ? field.type : "text";
  return <input {...common} type={type} inputMode={field.inputMode || (field.type === "tel" ? "tel" : undefined)} maxLength={field.maxLength} />;
}

const EMPTY = {
  name: "",
  type: "comprador",
  email: "",
  phone: "",
  notes: "",
  active: true,
  financiamiento: "",
  tags: "", // 435: etiquetas separadas por coma
  purchase_date: "", // 436: para el aniversario de compra
  ...Object.fromEntries(CLIENT_EXPEDIENTE_KEYS.map((key) => [key, ""])),
  razon_social_nombre: "",
  razon_social_tipo: "",
};

const ADDRESS_PART_KEYS = CLIENT_ADDRESS_FIELDS.filter((f) => f.key !== "dh_telefono_casa").map((f) => f.key);

// Para el borrador del navegador y para saber si cambió algo: nunca la contraseña del portal.
const sameForm = (a, b) => !isMeaningful(draftableForm(a), draftableForm(b));

export default function AdminClientForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { readOnly, hasSection } = useAuth();
  // Ver la contraseña guardada de un cliente es un permiso aparte del apartado Clientes (apartado «contrasenas_portal», ver
  // README); la base de datos es la que lo hace cumplir y deja registro de cada consulta.
  const canViewPasswords = hasSection("contrasenas_portal") && !readOnly;

  // "Crear cliente" desde un mensaje de contacto (/admin/mensajes) llega
  // aquí con state.prefill — nombre/teléfono/correo ya capturados por la
  // persona, no hace falta volver a teclearlos. Solo aplica al crear, no
  // al editar un cliente ya existente.
  const [form, setForm] = useState(() => (!isEdit && location.state?.prefill ? { ...EMPTY, ...location.state.prefill } : EMPTY));
  const [errors, setErrors] = useState({}); // { llave: código } (required, phone, email, rfc, curp, date, cp, nss, registroPatronal)
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [step, setStep] = useState(0);
  // Contraseña del portal: `saved` = la base ya tiene una (cifrada; no viaja a la pantalla si no se pide), `touched` = se
  // escribió algo en esta pantalla (solo entonces se manda al guardar), `revealed` = se ve en claro.
  const [password, setPassword] = useState({ saved: false, touched: false, revealed: false, busy: false });
  // Cerrar la pestaña con cambios sin guardar pide confirmar.
  const markSaved = useUnsavedChanges(form, { ready: !loading, enabled: !saving });
  useRecordName(isEdit ? form.name : "");

  // Borrador automático (igual que en propiedades, ver lib/formDraft.js): lo capturado se guarda en este navegador —sin la
  // contraseña del portal— y al volver se ofrece recuperarlo (nunca se aplica solo).
  const draftStorageKey = draftKey("cliente", isEdit ? id : "nuevo");
  const baselineRef = useRef(form);
  const [draft, setDraft] = useState(null);
  const [draftSavedAt, setDraftSavedAt] = useState(null);

  // 474: al capturar un cliente nuevo se avisa si esa persona ya existe (como prospecto o como cliente) por teléfono o correo, para no
  // capturarla dos veces. No bloquea; al guardar se ofrece ligar al prospecto con el cliente nuevo.
  const [duplicates, setDuplicates] = useState([]);
  useEffect(() => {
    if (isEdit || (!form.phone && !form.email)) {
      setDuplicates([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      Promise.resolve(db.findContactDuplicates({ phone: form.phone, email: form.email }))
        .then((found) => active && setDuplicates(Array.isArray(found) ? found : []))
        .catch(() => active && setDuplicates([]));
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isEdit, form.phone, form.email]);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Vínculo con otro cliente (expediente conjunto) — ej. una pareja que
  // junta su crédito INFONAVIT y aplica como 2 acreditados. `otherClients`
  // alimenta el selector; `link` es el vínculo ya guardado (si lo hay,
  // solo aplica editando un cliente existente); `linkTargetId`/`linkLabel`
  // son la selección pendiente de guardar (funciona también al crear un
  // cliente nuevo — el vínculo se crea justo después de guardarlo).
  const [otherClients, setOtherClients] = useState([]);
  const [link, setLink] = useState(null);
  const [linkTargetId, setLinkTargetId] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    db.getClientById(id).then((client) => {
      if (!client) {
        notifyMissing();
        navigate("/admin/clientes", { replace: true });
        return;
      }
      const loaded = recordToClientForm({
        ...EMPTY,
        ...Object.fromEntries(CLIENT_EXPEDIENTE_KEYS.map((key) => [key, client[key] || ""])),
        name: client.name,
        type: client.type,
        email: client.email || "",
        phone: client.phone || "",
        notes: client.notes || "",
        active: client.active !== false,
        financiamiento: client.financiamiento || "",
        tags: (client.tags || []).join(", "),
        purchase_date: client.purchase_date || "",
        contrasena_portal: "",
      });
      baselineRef.current = loaded;
      setForm(loaded);
      setPassword({ saved: Boolean(client.tiene_contrasena_portal), touched: false, revealed: false, busy: false });
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
    db.getClientLink(id).then(setLink).catch(notifyLoadError);
  }, [id, isEdit, navigate]);

  useEffect(() => {
    db.getClients().then((data) => setOtherClients(data.filter((c) => c.id !== id))).catch(notifyLoadError);
  }, [id]);

  // Al abrir el formulario: si quedó un borrador distinto de lo guardado, se ofrece recuperarlo.
  useEffect(() => {
    if (loading || readOnly) return;
    const saved = loadDraft(draftStorageKey);
    if (saved && saved.data?.form && !sameForm({ ...baselineRef.current, ...saved.data.form }, baselineRef.current)) setDraft(saved);
  }, [loading, readOnly, draftStorageKey]);

  // Autoguardado poco después de cada cambio (no mientras se decide qué hacer con un borrador anterior).
  useEffect(() => {
    if (loading || readOnly || draft || saving) return undefined;
    if (sameForm(form, baselineRef.current)) return undefined;
    const timer = setTimeout(() => {
      if (saveDraft(draftStorageKey, { form: draftableForm(form), step })) setDraftSavedAt(Date.now());
    }, 600);
    return () => clearTimeout(timer);
  }, [form, step, loading, readOnly, draft, saving, draftStorageKey]);

  const steps = clientFormSteps(form);
  const currentStep = clampStep(step, steps.length);
  const validationOptions = { passwordSaved: password.saved && !password.touched };
  // Hasta dónde se puede avanzar: no se pasa de un paso incompleto (la visita, que no captura nada, ve todos).
  const reachable = readOnly ? steps.length - 1 : Math.max(currentStep, furthestReachableStep(form, validationOptions));
  const errorSteps = stepsWithErrors(steps, errors);

  // Al llegar a «Datos personales» se precarga el nombre separado con el nombre completo (si aún no se capturó).
  const goToStep = (index) => {
    const next = clampStep(index, steps.length);
    if (steps[next]?.key === "personales") setForm((prev) => prefillNameParts(prev));
    setStep(next);
  };

  const focusField = (key) => setTimeout(() => document.getElementById(`c-${key}`)?.focus(), 0);

  const restoreDraft = () => {
    setForm({ ...baselineRef.current, ...draft.data.form, contrasena_portal: form.contrasena_portal });
    setStep(clampStep(draft.data.step, clientFormSteps({ ...baselineRef.current, ...draft.data.form }).length));
    setDraft(null);
  };

  const discardDraft = () => {
    clearDraft(draftStorageKey);
    setDraft(null);
  };

  const clearErrors = (keys) =>
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of keys) delete next[key];
      return next;
    });

  const handleChange = (field) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) clearErrors([field]);
  };

  // Los campos marcados `uppercase` (nombre separado, RFC, CURP, domicilio, registro patronal) se guardan en mayúsculas,
  // como los pide el formato oficial impreso.
  const handleExpedienteFieldChange = (field) => (e) => {
    const value = field.uppercase ? e.target.value.toUpperCase() : e.target.value;
    setForm((prev) => ({ ...prev, [field.key]: value }));
    if (field.sensitive) setPassword((prev) => ({ ...prev, touched: true }));
    if (errors[field.key]) clearErrors([field.key]);
  };

  // 👁: si ya hay algo escrito, solo se muestra; si la contraseña está guardada y no se ha pedido, se pide a la base (que
  // revisa el permiso y deja constancia de quién la vio).
  const togglePassword = async () => {
    if (password.revealed) {
      setPassword((prev) => ({ ...prev, revealed: false }));
      return;
    }
    if (form.contrasena_portal || !password.saved || password.touched) {
      setPassword((prev) => ({ ...prev, revealed: true }));
      return;
    }
    if (!canViewPasswords) {
      notify(t("clients.passwordNoPermission"));
      return;
    }
    setPassword((prev) => ({ ...prev, busy: true }));
    try {
      const value = await db.getClientPortalPassword(id);
      setForm((prev) => ({ ...prev, contrasena_portal: value || "" }));
      setPassword((prev) => ({ ...prev, busy: false, revealed: true, saved: Boolean(value) }));
    } catch (err) {
      setPassword((prev) => ({ ...prev, busy: false }));
      notify(err.message || t("clients.passwordLoadError"));
    }
  };

  // Lo que se guarda: la razón social completa, el domicilio armado, etc. (clientFormToRecord). La contraseña solo viaja si se
  // escribió en esta pantalla; si no, la base conserva la que ya tenía.
  const recordToSave = () => {
    const record = clientFormToRecord(form);
    if (!password.touched) delete record.contrasena_portal;
    return record;
  };

  // Ficha con lo que ya está en pantalla (la contraseña solo si se mostró). Si el cliente tiene un vinculado (expediente
  // conjunto, ej. crédito INFONAVIT conyugal), su ficha se agrega al mismo PDF.
  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const record = clientFormToRecord(form);
      const entries = [{ data: clientSheetData(record), sections: clientSheetSections(record), options: { title: "DATOS DEL CLIENTE" }, nombre: form.name }];
      if (link?.other_client) {
        entries.push({
          data: clientSheetData(link.other_client),
          sections: clientSheetSections(link.other_client),
          options: { title: "DATOS DEL CLIENTE" },
          nombre: link.other_client.name,
        });
      }
      await downloadMultiPerfilamientoPdf(entries, "Cliente");
    } catch (err) {
      notify(err.message || "Error al generar el PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  // «Siguiente»: revisa el paso y solo avanza si está completo.
  const handleNext = () => {
    const stepErrors = validateClientStep(form, currentStep, validationOptions);
    clearErrors(steps[currentStep].keys);
    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      focusField(Object.keys(stepErrors)[0]);
      return;
    }
    goToStep(currentStep + 1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    return save(validateClientForm(form, validationOptions));
  };

  const save = async (all) => {
    setErrors(all);
    const first = Object.keys(all)[0];
    if (first) {
      const firstStep = stepsWithErrors(steps, all)[0];
      if (firstStep != null) setStep(firstStep);
      focusField(first);
      return;
    }
    setSaving(true);
    try {
      const record = recordToSave();
      if (isEdit) {
        await db.updateClient(id, record);
      } else {
        const created = await db.addClient(record);
        // El cliente recién creado también puede vincularse de una vez si
        // ya se eligió con quién, sin necesidad de guardar y volver a
        // entrar a editarlo.
        if (linkTargetId) await db.linkClients(created.id, linkTargetId, linkLabel);
        // Si esa persona ya era un prospecto (suyo), se liga: el prospecto queda como «ya es cliente» y no se vuelve a contar aparte.
        const prospect = duplicates.find((d) => d.kind === "prospect" && d.id && d.mine);
        if (prospect && (await confirmDialog(t("contacts.linkProspectConfirm", { name: prospect.name, stage: t(`prospects.stages.${prospect.stage}`) })))) {
          try {
            await db.updateProspect(prospect.id, { client_id: created.id });
          } catch {
            /* el cliente ya se guardó; el ligado se puede hacer desde el prospecto */
          }
        }
      }
      markSaved();
      clearDraft(draftStorageKey);
      navigate("/admin/clientes");
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const handleLink = async () => {
    if (!linkTargetId) return;
    setLinkBusy(true);
    try {
      const targetAlreadyLinked = await db.getClientLink(linkTargetId);
      if (targetAlreadyLinked) {
        notify(t("clients.linkTargetAlreadyLinked", { name: targetAlreadyLinked.other_client?.name || targetAlreadyLinked.client_a_id }));
        return;
      }
      const created = await db.linkClients(id, linkTargetId, linkLabel);
      const other = otherClients.find((c) => c.id === linkTargetId);
      setLink({ ...created, other_client: other });
      setLinkTargetId("");
      setLinkLabel("");
    } catch (err) {
      notify(err.message || "Error al vincular");
    } finally {
      setLinkBusy(false);
    }
  };

  const handleUnlink = async () => {
    if (!link || !await confirmDialog(t("clients.confirmUnlink"))) return;
    setLinkBusy(true);
    try {
      await db.unlinkClients(link.id);
      setLink(null);
    } catch (err) {
      notify(err.message || "Error al quitar el vínculo");
    } finally {
      setLinkBusy(false);
    }
  };

  const requiredKeys = requiredFormKeys(form);
  const isRequired = (key) => requiredKeys.includes(key);
  const errorText = (code) => (code === "required" ? t("contact.required") : t(`clients.errors.${code}`));
  // Etiqueta con * (obligatorio) o «(opcional)», y mensaje de error (los mismos ids que usa focusField).
  const labelOf = (key, text, { optionalNote = false } = {}) => (
    <label htmlFor={`c-${key}`}>
      {text}
      {isRequired(key) ? <span aria-hidden="true"> *</span> : optionalNote && <span className="form-optional"> {t("clients.optional")}</span>}
    </label>
  );
  const errorOf = (key) => errors[key] && <span className="form-error" id={`c-${key}-error`}>{errorText(errors[key])}</span>;
  const a11yOf = (key) => ({ "aria-required": isRequired(key) || undefined, "aria-invalid": errors[key] ? true : undefined, "aria-describedby": errors[key] ? `c-${key}-error` : undefined });

  const passwordHint = () => {
    if (!password.saved || password.touched) return t("clients.passwordHintNone");
    return canViewPasswords ? t("clients.passwordHintSaved") : t("clients.passwordHintNoPermission");
  };

  // Un campo del expediente con su etiqueta, entrada, ayuda y error.
  const renderExpedienteField = (field) => {
    const describedBy = [field.hint && `c-${field.key}-hint`, field.sensitive && `c-${field.key}-hint`, errors[field.key] && `c-${field.key}-error`].filter(Boolean);
    const describedByText = [...new Set(describedBy)].join(" ") || undefined;
    return (
      <div className="form-field" key={field.key} style={field.full ? { gridColumn: "1 / -1" } : undefined}>
        {labelOf(field.key, field.label, { optionalNote: true })}
        {field.sensitive ? (
          <SecretInput
            id={`c-${field.key}`}
            value={form[field.key]}
            onChange={handleExpedienteFieldChange(field)}
            revealed={password.revealed}
            onToggle={togglePassword}
            busy={password.busy}
            toggleDisabled={!form[field.key] && !(password.saved && !password.touched)}
            placeholder={password.saved && !password.touched && !form[field.key] ? t("clients.passwordSavedPlaceholder") : undefined}
            aria-required={isRequired(field.key) || undefined}
            aria-invalid={errors[field.key] ? true : undefined}
            aria-describedby={describedByText}
          />
        ) : (
          <ExpedienteFieldInput
            field={field}
            value={form[field.key]}
            onChange={handleExpedienteFieldChange(field)}
            describedBy={describedByText}
            required={isRequired(field.key)}
            invalid={Boolean(errors[field.key])}
          />
        )}
        {(field.hint || field.sensitive) && (
          <span className="form-hint" id={`c-${field.key}-hint`}>
            {field.sensitive ? passwordHint() : field.hint}
          </span>
        )}
        {errorOf(field.key)}
      </div>
    );
  };

  const legacyAddress = baselineRef.current.domicilio && !ADDRESS_PART_KEYS.some((key) => String(baselineRef.current[key] || "").trim()) ? baselineRef.current.domicilio : "";

  const renderStepBody = (stepDef) => {
    if (stepDef.key === "basicos") {
      return (
        <>
          {!isEdit && <DuplicateWarning duplicates={duplicates} />}
          <div className="form-row">
            <div className="form-field">
              {labelOf("name", t("clients.name"))}
              <input id="c-name" value={form.name} onChange={handleChange("name")} {...NO_AUTOFILL_PROPS} {...a11yOf("name")} />
              {errorOf("name")}
            </div>
            <div className="form-field">
              <label htmlFor="c-type">{t("clients.type")}</label>
              <select id="c-type" value={form.type} onChange={handleChange("type")}>
                {CLIENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`clients.${type === "comprador" ? "buyer" : type === "vendedor" ? "seller" : "both"}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-field">
              {labelOf("phone", t("clients.phone"))}
              <input id="c-phone" type="tel" inputMode="tel" value={form.phone} onChange={handleChange("phone")} {...NO_AUTOFILL_PROPS} {...a11yOf("phone")} />
              {errorOf("phone")}
            </div>
            <div className="form-field">
              {labelOf("email", t("clients.email"))}
              <input id="c-email" type="email" value={form.email} onChange={handleChange("email")} {...NO_AUTOFILL_PROPS} {...a11yOf("email")} />
              {errorOf("email")}
            </div>
          </div>
          <div className="form-row">
            <div className="form-field">
              {labelOf("financiamiento", t("clients.financiamiento"))}
              <select id="c-financiamiento" value={form.financiamiento} onChange={handleChange("financiamiento")} {...a11yOf("financiamiento")}>
                <option value="">—</option>
                {FINANCIAMIENTO_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(`clients.financiamientoOptions.${value}`)}
                  </option>
                ))}
              </select>
              <span className="form-hint">{t("clients.financiamientoHint")}</span>
              {errorOf("financiamiento")}
            </div>
          </div>
        </>
      );
    }
    if (stepDef.key === "seguimiento") {
      return (
        <>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="c-tags">{t("clients.tags")}</label>
              <input id="c-tags" list="c-tags-list" value={form.tags} onChange={handleChange("tags")} placeholder={t("clients.tagsPlaceholder")} autoComplete="off" />
              <datalist id="c-tags-list">
                {tagCounts(otherClients).map(({ tag }) => (
                  <option key={tag} value={tag} />
                ))}
              </datalist>
              <span className="form-hint">{t("clients.tagsHint")}</span>
            </div>
            <div className="form-field">
              <label htmlFor="c-purchase-date">{t("clients.purchaseDate")}</label>
              <input id="c-purchase-date" type="date" value={form.purchase_date} onChange={handleChange("purchase_date")} />
              <span className="form-hint">{t("clients.purchaseDateHint")}</span>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="c-notes">{t("clients.notes")}</label>
            <textarea id="c-notes" rows={3} value={form.notes} onChange={handleChange("notes")} />
          </div>
          <div className="form-field">
            <label>
              <input type="checkbox" checked={form.active} onChange={handleChange("active")} className="mr-2" />
              {t("common.active")}
            </label>
          </div>
        </>
      );
    }
    return (
      <>
        {stepDef.key === "domicilio" && legacyAddress && (
          <p className="card admin-form__notice" role="note">
            {t("clients.legacyAddress", { address: legacyAddress })}
          </p>
        )}
        <div className="form-row">{stepDef.fields.map(renderExpedienteField)}</div>
      </>
    );
  };

  if (loading) return <LoadingState />;

  return (
    <div>
      <div className="admin-header">
        <h1>{isEdit ? t("admin.editClient") : t("admin.newClient")}</h1>
        {isEdit && (
          <div className="admin-header__actions">
            <button type="button" className="btn btn-outline" onClick={handleDownloadPdf} disabled={downloadingPdf}>
              {downloadingPdf ? <span className="spinner" /> : null}
              {t("clients.downloadPdf")}
            </button>
            <Link to={`/admin/clientes/${id}/perfilamiento`} className="btn btn-outline">
              {t("profiling.title")}
            </Link>
            <Link to={`/admin/clientes/${id}/documentos`} className="btn btn-outline">
              {t("clients.viewDocuments")}
            </Link>
            {form.financiamiento === "infonavit" && (
              <>
                <Link to="/admin/solicitud-avaluo" state={{ prefillClienteId: id }} className="btn btn-outline">
                  {t("solicitudAvaluo.navTitle")}
                </Link>
                <Link to="/admin/solicitud-credito" state={{ prefillClienteId: id }} className="btn btn-outline">
                  {t("solicitudCredito.navTitle")}
                </Link>
              </>
            )}
          </div>
        )}
      </div>

      {isEdit && <ClientSummary client={{ id, type: form.type }} />}

      {draft && (
        <div className="card admin-form__notice admin-form__draft" role="status">
          <span>{t("propertyForm.draftFound", { when: new Date(draft.savedAt).toLocaleString(i18n.language) })}</span>
          <span className="admin-form__draft-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={restoreDraft}>{t("propertyForm.draftRestore")}</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={discardDraft}>{t("propertyForm.draftDiscard")}</button>
          </span>
        </div>
      )}

      <form className="card admin-form" onSubmit={handleSubmit} noValidate autoComplete="off">
        <div className="form-steps">
          <div className="form-steps__summary">
            <strong>{t("propertyForm.stepLabel", { current: currentStep + 1, total: steps.length })}</strong>
            <span>{t(`clients.steps.${steps[currentStep].key}`)}</span>
            {draftSavedAt && <span className="form-steps__saved" role="status">{t("propertyForm.draftSaved")}</span>}
          </div>
          <div className="form-steps__bar" role="progressbar" aria-label={t("propertyForm.progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent(currentStep, steps.length)}>
            <div className="form-steps__fill" style={{ width: `${progressPercent(currentStep, steps.length)}%` }} />
          </div>
          <ol className="form-steps__list">
            {steps.map((stepDef, i) => {
              const locked = i > reachable;
              return (
                <li key={stepDef.key}>
                  <button
                    type="button"
                    className={`form-steps__tab${i === currentStep ? " is-current" : ""}${errorSteps.includes(i) ? " has-error" : ""}${locked ? " is-locked" : ""}`}
                    aria-current={i === currentStep ? "step" : undefined}
                    disabled={locked}
                    title={locked ? t("clients.stepLocked") : undefined}
                    onClick={() => goToStep(i)}
                  >
                    <span className="form-steps__number" aria-hidden="true">{i + 1}</span>
                    <span className="form-steps__name">{t(`clients.steps.${stepDef.key}`)}</span>
                    {errorSteps.includes(i) && <span className="visually-hidden">{t("propertyForm.stepHasErrors")}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Rol de visita: los campos van desactivados pero los pasos y «Anterior/Siguiente» (más abajo, fuera) siguen funcionando. */}
        <ReadOnlyScope>
          {steps.map((stepDef, i) => (
            <div className="admin-form__step" id={`c-step-${i}`} key={stepDef.key} role="group" aria-labelledby={`c-step-title-${i}`} hidden={i !== currentStep}>
              <div className="admin-form__step-head">
                <h2 className="admin-form__step-title" id={`c-step-title-${i}`}>{t(`clients.steps.${stepDef.key}`)}</h2>
                <p className="form-hint">{t(`clients.stepHints.${stepDef.key}`)}</p>
                {i === 0 && <p className="form-hint">{t("clients.requiredHint")}</p>}
              </div>
              {renderStepBody(stepDef)}
            </div>
          ))}
        </ReadOnlyScope>

        <div className="admin-form__actions">
          <button type="button" className="btn btn-outline" onClick={() => goToStep(currentStep - 1)} disabled={currentStep === 0}>
            {t("propertyForm.prev")}
          </button>
          <button type="button" className="btn btn-outline" onClick={readOnly ? () => goToStep(currentStep + 1) : handleNext} disabled={currentStep === steps.length - 1}>
            {t("propertyForm.next")}
          </button>
          {!readOnly && (
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : null}
              {t("common.save")}
            </button>
          )}
          {!readOnly && Object.values(validateClientForm(form, validationOptions)).includes("required") && (
            <button type="button" className="btn btn-outline" disabled={saving} onClick={() => save(validateClientQuick(form, validationOptions))}>
              {t("clients.saveIncomplete")}
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={() => navigate("/admin/clientes")}>
            {t("common.cancel")}
          </button>
        </div>
      </form>

      <ReadOnlyScope>
        <div className="card admin-form mt-5">
          <h2 className="admin-subheading mt-0">{t("clients.jointTitle")}</h2>
          <p className="form-hint">{t("clients.jointSubtitle")}</p>

          {link ? (
            <>
              <p>
                {t("clients.linkedWith")} <strong>{link.other_client?.name || "—"}</strong>
                {link.label ? ` · ${link.label}` : ""}
              </p>
              <div className="admin-form__actions">
                {isEdit && (
                  <Link to={`/admin/clientes/${id}/conjunto`} className="btn btn-primary btn-sm">
                    {t("clients.viewJoint")}
                  </Link>
                )}
                <button type="button" className="btn btn-danger btn-sm" onClick={handleUnlink} disabled={linkBusy}>
                  {t("clients.unlink")}
                </button>
              </div>
            </>
          ) : (
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="c-link-target">{t("clients.linkWith")}</label>
                <select id="c-link-target" value={linkTargetId} onChange={(e) => setLinkTargetId(e.target.value)}>
                  <option value="">—</option>
                  {otherClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="c-link-label">{t("clients.linkReason")}</label>
                <input
                  id="c-link-label"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder={t("clients.linkReasonPlaceholder")}
                />
              </div>
              {isEdit ? (
                <div className="form-field" style={{ justifyContent: "flex-end" }}>
                  <button type="button" className="btn btn-outline" onClick={handleLink} disabled={!linkTargetId || linkBusy}>
                    {t("clients.linkNow")}
                  </button>
                </div>
              ) : (
                linkTargetId && <p className="form-hint" style={{ alignSelf: "center" }}>{t("clients.linkOnSave")}</p>
              )}
            </div>
          )}
        </div>
      </ReadOnlyScope>

      {isEdit && (
        <ReadOnlyScope>
          <InternalNotes entityType="client" entityId={id} />
        </ReadOnlyScope>
      )}
    </div>
  );
}
