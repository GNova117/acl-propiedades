import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { useAuth } from "../../context/useAuth.js";
import { propertyTypeLabel } from "../../lib/format";
import { criteriaSummary } from "../../lib/prospectMatch";
import { MAX_INTEREST_ZONES, PROSPECT_CREDITS, PROSPECT_URGENCIES, hasProfile } from "../../lib/prospectProfile";
import ZoneSelect from "../../components/ZoneSelect";
import {
  FOLLOWUP_OPTIONS,
  PROSPECT_SOURCES,
  PROSPECT_STAGES,
  addDaysISO,
  emptyProspectForm,
  prospectToForm,
  toProspectFields,
  validateProspectForm,
} from "../../lib/prospects";
import InternalNotes from "../../components/InternalNotes";
import ProspectTimeline from "../../components/ProspectTimeline";
import ProspectProfile from "../../components/ProspectProfile";
import DuplicateWarning from "../../components/DuplicateWarning";
import PropertyCombobox from "../../components/PropertyCombobox";
import MergeDuplicatesCard from "../../components/MergeDuplicatesCard";
import { mutate as mutateCache } from "../../lib/dataCache";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import "./admin.css";
import "./AdminProspects.css";
import { notifyLoadError } from "../../lib/loadError";
import { useUnsavedChanges } from "../../lib/useUnsavedChanges";
import { useDraftedForm } from "../../lib/useDraftedForm";
import { useRecordName } from "../../lib/recordName";

// Alta y edición de un prospecto. El asesor con login vinculado siempre queda
// como responsable; el correo de oficina (sin asesor vinculado) elige quién lo lleva.
// Al abrir uno que ya existe se ve primero su ficha (resumen y acciones, ver
// ProspectProfile), luego su línea de tiempo (ProspectTimeline) y las notas; el formulario de edición
// queda plegado al final. Al dar de alta solo está el formulario.
const NONE = [];

import { LOST_REASONS } from "../../lib/lostReason";

export default function AdminProspectForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { advisorId } = useAuth();
  const isEdit = Boolean(id);

  // Las listas salen del caché (ver dataCache.js): si ya se pidieron en otra pantalla, el formulario abre
  // al instante; si no, se llenan en cuanto llegan (no hace falta esperarlas para empezar a escribir).
  const properties = useQuery(queries.properties).data ?? NONE;
  const advisors = useQuery(queries.advisors).data ?? NONE;
  const zones = useQuery(queries.zones).data ?? NONE;
  const propertyTypes = useQuery(queries.propertyTypes).data ?? NONE;
  // ¿Ya tenía "qué busca" guardado? Solo entonces se manda null al vaciarlo.
  const hadCriteria = useRef(false);
  // ¿Ya tenía perfil de compra (crédito, monto, urgencia, zonas)? Solo entonces se manda vacío al limpiarlo (413).
  const hadProfile = useRef(false);
  const hadTags = useRef(false);
  const hadSecond = useRef(false);
  const [prospect, setProspect] = useState(null); // el prospecto guardado (solo al editar)
  // Sube cada vez que la ficha registra un contacto, cambia la etapa o se agrega una nota, para recargar la línea de tiempo.
  const [historyKey, setHistoryKey] = useState(0);
  const [form, setForm] = useState(() => emptyProspectForm({ advisor_id: advisorId || "" }));
  const [errors, setErrors] = useState({});
  // Solo al editar hay algo que esperar: el prospecto guardado.
  const [loading, setLoading] = useState(isEdit);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  // Cerrar la pestaña con cambios sin guardar pide confirmar.
  const markSaved = useUnsavedChanges(form, { ready: !loading, enabled: !saving });
  useRecordName(isEdit ? form.name : "");
  const draft = useDraftedForm({ name: "prospecto", id, form, setForm, ready: !loading });
  const [saveError, setSaveError] = useState("");
  // Coincidencias con un prospecto o cliente que ya existe (solo al dar de alta);
  // mientras haya, guardar pide confirmarlo con "Guardar de todos modos".
  const [duplicates, setDuplicates] = useState([]);
  // «Criterios de búsqueda» y «Perfil de compra» van plegados al dar de alta: arriba queda lo mínimo para no perder al
  // prospecto (nombre, teléfono, qué busca y cuándo darle seguimiento). Al editar uno que ya los tiene, se abren.
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    db.getProspectById(id)
      .then((saved) => {
        if (cancelled) return;
        if (saved) {
          hadCriteria.current = Object.keys(saved.search_criteria || {}).length > 0;
          hadProfile.current = hasProfile(saved);
          hadTags.current = Boolean(saved.tags?.length);
          hadSecond.current = Boolean(saved.second_search);
          setMoreOpen(hadCriteria.current || hadProfile.current);
          setProspect(saved);
          setForm(prospectToForm(saved));
        } else setNotFound(true);
      })
      .catch((err) => !cancelled && setSaveError(err.message || t("prospects.saveError")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const selectableAdvisors = useMemo(() => advisors.filter((a) => a.active !== false), [advisors]);
  const fixedAdvisor = advisors.find((a) => a.id === advisorId);
  // La zona guardada puede ya no estar en la lista (renombrada o borrada): se
  // conserva como opción para no perderla en silencio al guardar.
  const orphanZone = form.want_zone && !zones.some((z) => z.name === form.want_zone) ? form.want_zone : null;
  const extraSummary = criteriaSummary(form.want_extra, t);
  // Otras zonas de interés (413): las que aún no se eligieron, sin repetir la de «qué busca».
  const pickableZones = zones.filter((z) => z.name !== form.want_zone && !form.interest_zones.includes(z.name));
  const addInterestZone = (e) => {
    const name = e.target.value;
    if (!name) return;
    setForm((prev) => (prev.interest_zones.length >= MAX_INTEREST_ZONES || prev.interest_zones.includes(name) ? prev : { ...prev, interest_zones: [...prev.interest_zones, name] }));
  };
  const removeInterestZone = (name) => setForm((prev) => ({ ...prev, interest_zones: prev.interest_zones.filter((z) => z !== name) }));

  const setField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    if (key === "phone" || key === "email") setDuplicates([]);
  };
  // Cuántos datos hay en lo plegado, para verlo sin abrirlo.
  const moreFilled =
    ["want_type", "want_operation", "want_zone", "want_min_bedrooms", "want_min_price", "want_max_price", "credit_type", "preapproved_amount", "purchase_urgency"].filter((key) => String(form[key] ?? "").trim()).length +
    form.interest_zones.length;
  // Atajos del próximo seguimiento: un toque en vez de abrir el calendario.
  const followupShortcuts = [{ key: "today", iso: addDaysISO(0) }, ...FOLLOWUP_OPTIONS.slice(0, 3).map((option) => ({ key: option.key, iso: addDaysISO(option.days) }))];
  const errorText = (key) => (errors[key] ? <span className="form-error">{t(errors[key])}</span> : null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validateProspectForm(form);
    setErrors(found);
    if (found.want_max_price) setMoreOpen(true); // el error está en lo plegado: se abre para verlo
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    setSaveError("");
    try {
      const fields = toProspectFields({ ...form, advisor_id: advisorId || form.advisor_id }, { hadCriteria: hadCriteria.current, hadProfile: hadProfile.current, hadTags: hadTags.current, hadSecond: hadSecond.current });
      // 998: al guardar se queda en la persona, que es donde sigue el trabajo.
      let savedId = id;
      if (isEdit) await db.updateProspect(id, fields);
      else {
        if (duplicates.length === 0) {
          const found = await db.findContactDuplicates({ phone: fields.phone, email: fields.email });
          if (found.length > 0) {
            setDuplicates(found);
            setSaving(false);
            return;
          }
        }
        savedId = (await db.addProspect({ ...fields, last_contact_at: null }))?.id;
      }
      markSaved();
      draft.clear();
      navigate(savedId ? `/admin/prospectos/${savedId}` : "/admin/prospectos");
    } catch (err) {
      setSaveError(err.message || t("prospects.saveError"));
      setSaving(false);
    }
  };

  if (loading) return <p className="form-hint">…</p>;
  if (notFound) {
    return (
      <div>
        <p>{t("prospects.notFound")}</p>
        <Link to="/admin/prospectos" className="btn btn-outline">
          {t("common.close")}
        </Link>
      </div>
    );
  }

  const formCard = (
    <form className="card admin-form" onSubmit={handleSubmit} noValidate>
      <div className="form-field">
        <label htmlFor="pr-name">{t("prospects.form.name")}</label>
        <input id="pr-name" type="text" autoComplete="off" value={form.name} onChange={setField("name")} />
        {errorText("name")}
      </div>

      <div className="form-row">
        <div className="form-field">
          <label htmlFor="pr-phone">{t("prospects.form.phone")}</label>
          <input id="pr-phone" type="tel" value={form.phone} onChange={setField("phone")} />
          {errorText("phone")}
        </div>
        <div className="form-field">
          <label htmlFor="pr-email">{t("prospects.form.email")}</label>
          <input id="pr-email" type="email" value={form.email} onChange={setField("email")} />
          {errorText("email")}
        </div>
      </div>

      <div className="form-field">
        <label htmlFor="pr-looking">{t("prospects.form.lookingFor")}</label>
        <input id="pr-looking" type="text" value={form.looking_for} onChange={setField("looking_for")} placeholder={t("prospects.form.lookingForPlaceholder")} />
      </div>

      <div className="form-field">
        <label htmlFor="pr-tags">{t("prospects.form.tags")}</label>
        <input id="pr-tags" type="text" value={form.tags} onChange={setField("tags")} placeholder={t("prospects.form.tagsPlaceholder")} />
      </div>

      <div className="form-field">
        <label htmlFor="pr-property">{t("prospects.form.property")}</label>
        <PropertyCombobox
          id="pr-property"
          value={form.property_id}
          onChange={(next) => setForm((prev) => ({ ...prev, property_id: next }))}
          properties={properties}
          advisorId={advisorId || form.advisor_id || null}
          placeholder={t("visits.form.propertyPlaceholder")}
        />
      </div>

      <div className="form-field">
        <label htmlFor="pr-followup">{t("prospects.form.nextFollowup")}</label>
        <input id="pr-followup" type="date" value={form.next_followup_at} onChange={setField("next_followup_at")} />
        <div className="quick-chips__row prospect-form__followup" role="group" aria-label={t("prospects.form.followupShortcuts")}>
          {followupShortcuts.map(({ key, iso }) => (
            <button
              key={key}
              type="button"
              className={`quick-chip${form.next_followup_at === iso ? " is-active" : ""}`}
              aria-pressed={form.next_followup_at === iso}
              onClick={() => setForm((prev) => ({ ...prev, next_followup_at: prev.next_followup_at === iso ? "" : iso }))}
            >
              {key === "today" ? t("prospects.contactTodayShort") : t(`prospects.followupOptions.${key}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="form-row">
        <div className="form-field">
          <label htmlFor="pr-stage">{t("prospects.form.stage")}</label>
          <select id="pr-stage" value={form.stage} onChange={setField("stage")}>
            {PROSPECT_STAGES.map((s) => (
              <option key={s} value={s}>
                {t(`prospects.stages.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pr-source">{t("prospects.form.source")}</label>
          <select id="pr-source" value={form.source} onChange={setField("source")}>
            {PROSPECT_SOURCES.map((s) => (
              <option key={s} value={s}>
                {t(`prospects.sources.${s}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {advisorId ? (
        <div className="form-field">
          <label>{t("prospects.form.advisor")}</label>
          <p>{fixedAdvisor?.name || "—"}</p>
        </div>
      ) : (
        <div className="form-field">
          <label htmlFor="pr-advisor">{t("prospects.form.advisor")}</label>
          <select id="pr-advisor" value={form.advisor_id} onChange={setField("advisor_id")}>
            <option value="">{t("prospects.form.noAdvisor")}</option>
            {selectableAdvisors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <details className="prospect-form__more" open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
        <summary>
          {t("prospects.form.moreDetails")}
          {moreFilled > 0 && <span className="prospect-form__more-count">{t("prospects.form.moreDetailsFilled", { count: moreFilled })}</span>}
        </summary>
      <fieldset className="prospect-search">
        <legend>{t("prospects.form.searchTitle")}</legend>
        <p className="form-hint">{t("prospects.form.searchHint")}</p>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="pr-want-type">{t("properties.type")}</label>
            <select id="pr-want-type" value={form.want_type} onChange={setField("want_type")}>
              <option value="">{t("prospects.form.any")}</option>
              {propertyTypes.map((pt) => (
                <option key={pt.key} value={pt.key}>
                  {propertyTypeLabel(t, pt.key)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="pr-want-operation">{t("properties.operationType")}</label>
            <select id="pr-want-operation" value={form.want_operation} onChange={setField("want_operation")}>
              <option value="">{t("prospects.form.any")}</option>
              <option value="venta">{t("propertyOperation.venta")}</option>
              <option value="renta">{t("propertyOperation.renta")}</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="pr-want-zone">{t("properties.zone")}</label>
            <ZoneSelect
              id="pr-want-zone"
              value={form.want_zone}
              onChange={setField("want_zone")}
              zones={zones}
              emptyLabel={t("prospects.form.any")}
              extraOptions={orphanZone ? [{ value: orphanZone, label: orphanZone }] : []}
            />
          </div>
          <div className="form-field">
            <label htmlFor="pr-want-bedrooms">{t("properties.minBedrooms")}</label>
            <input id="pr-want-bedrooms" type="number" min="0" inputMode="numeric" value={form.want_min_bedrooms} onChange={setField("want_min_bedrooms")} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="pr-want-min-price">{t("properties.minPrice")}</label>
            <input id="pr-want-min-price" type="number" min="0" inputMode="numeric" value={form.want_min_price} onChange={setField("want_min_price")} />
          </div>
          <div className="form-field">
            <label htmlFor="pr-want-max-price">{t("properties.maxPrice")}</label>
            <input id="pr-want-max-price" type="number" min="0" inputMode="numeric" value={form.want_max_price} onChange={setField("want_max_price")} />
            {errorText("want_max_price")}
          </div>
        </div>
        {extraSummary && <p className="form-hint">{t("prospects.form.searchExtra", { text: extraSummary })}</p>}
        <div className="form-field">
          <label htmlFor="pr-more-zones">{t("prospects.profile.moreZones")}</label>
          <ZoneSelect
            id="pr-more-zones"
            value=""
            onChange={addInterestZone}
            zones={pickableZones}
            emptyLabel={t("prospects.profile.addZone")}
            disabled={form.interest_zones.length >= MAX_INTEREST_ZONES}
            clearOnPick
          />
          {form.interest_zones.length > 0 && (
            <ul className="interest-zones" aria-label={t("prospects.profile.moreZones")}>
              {form.interest_zones.map((name) => (
                <li key={name} className="interest-zones__item">
                  {name}
                  <button type="button" onClick={() => removeInterestZone(name)} aria-label={t("prospects.profile.removeZone", { name })}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <span className="form-hint">{t("prospects.profile.moreZonesHint", { max: MAX_INTEREST_ZONES })}</span>
        </div>
      
        <details className="prospect-search__second">
          <summary>{t("prospects.form.secondSearch")}</summary>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="pr-want2-type">{t("properties.type")}</label>
              <select id="pr-want2-type" value={form.want2_type} onChange={setField("want2_type")}>
                <option value="">{t("prospects.form.any")}</option>
                {propertyTypes.map((pt) => <option key={pt.key} value={pt.key}>{propertyTypeLabel(t, pt.key)}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="pr-want2-operation">{t("properties.operationType")}</label>
              <select id="pr-want2-operation" value={form.want2_operation} onChange={setField("want2_operation")}>
                <option value="">{t("prospects.form.any")}</option>
                <option value="venta">{t("propertyOperation.venta")}</option>
                <option value="renta">{t("propertyOperation.renta")}</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="pr-want2-zone">{t("properties.zone")}</label>
              <ZoneSelect id="pr-want2-zone" value={form.want2_zone} onChange={setField("want2_zone")} zones={zones} emptyLabel={t("prospects.form.any")} />
            </div>
            <div className="form-field">
              <label htmlFor="pr-want2-max">{t("prospects.form.secondMaxPrice")}</label>
              <input id="pr-want2-max" type="number" min="0" inputMode="numeric" value={form.want2_max_price} onChange={setField("want2_max_price")} />
            </div>
          </div>
        </details>
      </fieldset>

      <fieldset className="prospect-buying-profile">
        <legend>{t("prospects.profile.title")}</legend>
        <p className="form-hint">{t("prospects.profile.hint")}</p>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="pr-credit">{t("prospects.profile.credit")}</label>
            <select id="pr-credit" value={form.credit_type} onChange={setField("credit_type")}>
              <option value="">{t("prospects.profile.unknown")}</option>
              {PROSPECT_CREDITS.map((c) => (
                <option key={c} value={c}>
                  {t(`prospects.profile.credits.${c}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="pr-preapproved">{t("prospects.profile.preapproved")}</label>
            <input id="pr-preapproved" type="number" min="0" inputMode="numeric" value={form.preapproved_amount} onChange={setField("preapproved_amount")} />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="pr-urgency">{t("prospects.profile.urgency")}</label>
          <select id="pr-urgency" value={form.purchase_urgency} onChange={setField("purchase_urgency")}>
            <option value="">{t("prospects.profile.unknown")}</option>
            {PROSPECT_URGENCIES.map((u) => (
              <option key={u} value={u}>
                {t(`prospects.profile.urgencies.${u}`)}
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      </details>

      {form.stage === "perdido" && (
        <div className="form-field">
          <label htmlFor="pr-lost">{t("prospects.form.lostReason")}</label>
          <select id="pr-lost" value={form.lost_reason} onChange={setField("lost_reason")}>
            <option value="">{t("prospects.profile.unknown")}</option>
            {/* Lo escrito a mano antes de la lista se conserva. */}
            {form.lost_reason && !LOST_REASONS.includes(form.lost_reason) && <option value={form.lost_reason}>{form.lost_reason}</option>}
            {LOST_REASONS.map((reason) => (
              <option key={reason} value={reason}>{reason}</option>
            ))}
          </select>
        </div>
      )}

      <div className="form-field">
        <label htmlFor="pr-notes">{t("prospects.form.notes")}</label>
        <textarea id="pr-notes" rows={3} value={form.notes} onChange={setField("notes")} />
      </div>

      {saveError && <span className="form-error">{saveError}</span>}

      <DuplicateWarning duplicates={duplicates} />

      <div className="admin-form__actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? <span className="spinner" /> : null}
          {duplicates.length > 0 ? t("duplicates.saveAnyway") : t("common.save")}
        </button>
        <Link to="/admin/prospectos" className="btn btn-outline">
          {t("common.cancel")}
        </Link>
      </div>
    </form>
  );

  // Un prospecto que ya existe: primero su ficha, el formulario plegado al final.
  if (isEdit && prospect) {
    return (
      <div>
        <ProspectProfile
          prospect={prospect}
          properties={properties}
          advisors={advisors}
          onUpdated={(updated) => {
            setProspect(updated);
            // La etapa y el seguimiento del formulario siguen al cambio; lo demás que se esté editando no se toca.
            setForm((prev) => ({ ...prev, stage: updated.stage || prev.stage, next_followup_at: updated.next_followup_at || "" }));
            setHistoryKey((k) => k + 1);
          }}
        />

        <MergeDuplicatesCard
          prospect={prospect}
          onMerged={(removedId) => {
            // El otro ya no existe: sale de las listas en caché y se vuelve a leer este (datos y línea de tiempo).
            mutateCache("prospects", (list) => (Array.isArray(list) ? list.filter((p) => p.id !== removedId) : list));
            db.getProspectById(id).then((fresh) => fresh && setProspect(fresh)).catch(notifyLoadError);
            setHistoryKey((k) => k + 1);
          }}
        />

        <ProspectTimeline prospect={prospect} properties={properties} refreshKey={historyKey} />

        <InternalNotes entityType="prospect" entityId={id} onChange={() => setHistoryKey((k) => k + 1)} />

        <details className="prospect-edit">
          <summary>{t("prospects.profile.edit")}</summary>
          {formCard}
        </details>
      </div>
    );
  }

  return (
    <div>
      {draft.banner}
      <div className="admin-header">
        <h1>{isEdit ? t("prospects.form.editTitle") : t("prospects.form.newTitle")}</h1>
      </div>

      {formCard}
    </div>
  );
}
