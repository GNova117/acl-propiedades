import UnitPriceLog from "../../components/UnitPriceLog";
import { videoLink } from "../../lib/testimonialMedia";
import { DEVELOPMENT_LINKS } from "../../lib/developments";
import SalesSummary from "../../components/SalesSummary";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ImageUploader from "../../components/ImageUploader";
import SitePlanEditor from "./SitePlanEditor";
import PaymentPlansEditor from "./PaymentPlansEditor";
import DevelopmentHoldDialog from "./DevelopmentHoldDialog";
import { unitName } from "../../components/development/lotText";
import { holdState } from "../../lib/offers";
import { withPlanKey } from "../../lib/paymentPlans";
import { db } from "../../lib/dataStore";
import {
  DEVELOPMENT_CREDITS,
  DEVELOPMENT_KINDS,
  DEVELOPMENT_STAGES,
  UNIT_STATUSES,
  developmentKind,
  keepPlanPositions,
  parseUnitsCsv,
  unitsToCsv,
  validateDevelopment,
  modelKeyFromName,
  pendingAmenitySuggestions,
  appendAmenity,
} from "../../lib/developments";
import { formatArea, formatMXN } from "../../lib/format";
import "./admin.css";
import "./AdminDevelopmentForm.css";
import "./AdminProspects.css"; // las etiquetas de «vence en…» de los apartados
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";
import { useDraftedForm } from "../../lib/useDraftedForm";
import { useRecordName } from "../../lib/recordName";
import FileDrop from "../../components/FileDrop";

const EMPTY_MODEL = { name: "", area_m2: "", levels: "", bedrooms: "", bathrooms: "", parking: "", description: "", existingImages: [], imageFiles: [], existingPlan: "", planFile: null };

const EMPTY = {
  kind: "torre",
  name: "",
  tagline: "",
  description: "",
  zone: "",
  address: "",
  lat: "",
  lng: "",
  stage: "preventa",
  delivery_date: "",
  video_url: "",
  tour_url: "",
  brochure_url: "",
  developer_name: "",
  disclaimer: "",
  published: false,
  amenitiesText: "",
  maintenance_fee: "",
  accepted_credits: [],
  payment_plans: [],
  reservation_amount: "",
  reservation_days: "",
};

// Una llave técnica por modelo, única dentro del desarrollo ("modelo-b",
// "modelo-b-2"…). Una vez creada no cambia aunque se renombre el modelo, para
// que los departamentos ya cargados no queden apuntando a nada.
function uniqueModelKey(name, models) {
  const base = modelKeyFromName(name);
  const taken = new Set(models.map((m) => m.key));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";

export default function AdminDevelopmentForm() {
  const zonesQ = useQuery(queries.zones);
  const zones = zonesQ.data ?? [];
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  const [existing, setExisting] = useState(null);
  const [existingHero, setExistingHero] = useState("");
  const [heroFile, setHeroFile] = useState(null);
  const [existingLogo, setExistingLogo] = useState("");
  const [logoFile, setLogoFile] = useState(null);
  const [existingImages, setExistingImages] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);
  const [models, setModels] = useState([]);
  const [units, setUnits] = useState([]);
  const [csvText, setCsvText] = useState("");
  const [csvErrors, setCsvErrors] = useState([]);
  const [csvNotice, setCsvNotice] = useState("");
  const [raisePct, setRaisePct] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [heroPreview, setHeroPreview] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  // Plano de lotificación de una privada (imagen) — la posición de cada lote va en `units`.
  const [existingSitePlan, setExistingSitePlan] = useState("");
  const [sitePlanFile, setSitePlanFile] = useState(null);
  const [sitePlanPreview, setSitePlanPreview] = useState("");
  // Apartados de las unidades (solo al editar): se guardan en el momento, aparte del botón Guardar.
  const [holds, setHolds] = useState([]);
  const [holdUnit, setHoldUnit] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    db.getDevelopmentById(id).then((development) => {
      if (!development) {
        navigate("/admin/desarrollos");
        return;
      }
      setExisting(development);
      setForm({
        kind: developmentKind(development),
        name: development.name,
        tagline: development.tagline || "",
        description: development.description || "",
        zone: development.zone,
        address: development.address || "",
        lat: development.lat ?? "",
        lng: development.lng ?? "",
        stage: development.stage,
        delivery_date: development.delivery_date || "",
        video_url: development.video_url || "",
        tour_url: development.tour_url || "",
        brochure_url: development.brochure_url || "",
        developer_name: development.developer_name,
        disclaimer: development.disclaimer || "",
        published: development.published,
        amenitiesText: (development.amenities || []).join("\n"),
        maintenance_fee: development.maintenance_fee ?? "",
        accepted_credits: development.accepted_credits || [],
        payment_plans: (development.payment_plans || []).map(withPlanKey),
        reservation_amount: development.reservation_amount ?? "",
        reservation_days: development.reservation_days ?? "",
      });
      setExistingHero(development.hero_image || "");
      setExistingLogo(development.developer_logo || "");
      setExistingImages(development.images || []);
      setExistingSitePlan(development.site_plan || "");
      setModels(
        (development.models || []).map((m) => ({
          ...EMPTY_MODEL,
          ...m,
          area_m2: m.area_m2 ?? "",
          levels: m.levels ?? "",
          bedrooms: m.bedrooms ?? "",
          bathrooms: m.bathrooms ?? "",
          parking: m.parking ?? "",
          description: m.description || "",
          existingImages: m.images || [],
          existingPlan: m.plan_image || "",
        }))
      );
      setUnits(development.units || []);
      setLoading(false);
      db.getDevelopmentHolds(id).then(setHolds).catch(() => setHolds([]));
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  }, [id, isEdit, navigate]);

  useEffect(() => {
    if (heroFile) {
      const url = URL.createObjectURL(heroFile);
      setHeroPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setHeroPreview(existingHero);
    return undefined;
  }, [heroFile, existingHero]);

  useEffect(() => {
    if (logoFile) {
      const url = URL.createObjectURL(logoFile);
      setLogoPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setLogoPreview(existingLogo);
    return undefined;
  }, [logoFile, existingLogo]);

  useEffect(() => {
    if (sitePlanFile) {
      const url = URL.createObjectURL(sitePlanFile);
      setSitePlanPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setSitePlanPreview(existingSitePlan);
    return undefined;
  }, [sitePlanFile, existingSitePlan]);

  const handleChange = (field) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const privada = form.kind === "privada";
  const context = privada ? "privada" : undefined;
  const amenitySuggestions = pendingAmenitySuggestions(form.kind, form.amenitiesText);

  const toggleCredit = (credit) => (e) => {
    const { checked } = e.target;
    setForm((prev) => {
      const rest = prev.accepted_credits.filter((c) => c !== credit);
      return { ...prev, accepted_credits: checked ? [...rest, credit] : rest };
    });
  };

  const addAmenity = (amenity) => setForm((prev) => ({ ...prev, amenitiesText: appendAmenity(prev.amenitiesText, amenity) }));

  // Torre y privada llevan columnas distintas en la lista de unidades: al cambiar de tipo con unidades ya cargadas se
  // avisa y se vacía la lista, en vez de dejar departamentos sin manzana o lotes sin piso.
  const changeKind = async (e) => {
    const kind = e.target.value;
    if (kind === form.kind) return;
    if (units.length > 0 && !await confirmDialog(t("developments.admin.kindChangeWarning", { count: units.length }))) return;
    setUnits([]);
    setCsvErrors([]);
    setCsvNotice("");
    setForm((prev) => ({ ...prev, kind }));
  };

  const updateModel = (index, patch) => setModels((prev) => prev.map((m, i) => (i === index ? { ...m, ...patch } : m)));

  const addModel = () => {
    setModels((prev) => {
      const name = `Modelo ${String.fromCharCode(65 + prev.length)}`;
      return [...prev, { ...EMPTY_MODEL, name, key: uniqueModelKey(name, prev) }];
    });
  };

  // 974: mismo modelo (con sus fotos y plano ya guardados) para la segunda etapa.
  const duplicateModel = (index) =>
    setModels((prev) => {
      const name = t("developments.admin.copyName", { name: prev[index].name });
      return [...prev, { ...prev[index], name, key: uniqueModelKey(name, prev), imageFiles: [], planFile: null }];
    });

  const removeModel = async (index) => {
    const model = models[index];
    if (units.some((u) => u.model === model.key) && !await confirmDialog(t("developments.admin.model.unitsUsing", { count: units.filter((u) => u.model === model.key).length, context }))) return;
    setModels((prev) => prev.filter((_, i) => i !== index));
    setUnits((prev) => prev.filter((u) => u.model !== model.key));
  };

  const applyCsv = async () => {
    const { units: parsed, errors: parseErrors } = parseUnitsCsv(csvText, models, form.kind);
    setCsvErrors(parseErrors);
    if (parseErrors.length > 0 || parsed.length === 0) {
      setCsvNotice("");
      return;
    }
    if (units.length > 0 && !await confirmDialog(t("developments.admin.units.replaceWarning", { count: units.length, context }))) return;
    // Los lotes que ya estaban ubicados en el plano conservan su lugar.
    setUnits(keepPlanPositions(parsed, units));
    setCsvNotice(t("developments.admin.units.loaded", { count: parsed.length, context }));
  };

  const placeLot = (number, position) =>
    setUnits((prev) =>
      prev.map((u) => {
        if (u.number !== number) return u;
        const { plan_x: _x, plan_y: _y, ...rest } = u;
        return position ? { ...rest, ...position } : rest;
      })
    );

  const setUnitStatus = (number, status) => setUnits((prev) => prev.map((u) => (u.number === number ? { ...u, status } : u)));

  const setUnitPrice = (number, price) => setUnits((prev) => prev.map((u) => (u.number === number ? { ...u, price: price === "" ? null : Number(price) } : u)));
  // 970: subir (o bajar) por porcentaje todo lo disponible, redondeado a cientos; se confirma antes.
  const raisePrices = async () => {
    const pct = Number(raisePct);
    const targets = units.filter((u) => u.status === "disponible" && u.price > 0);
    if (!pct || !targets.length) return;
    const raised = (price) => Math.round((price * (1 + pct / 100)) / 100) * 100;
    if (!await confirmDialog(t("developments.admin.units.raiseConfirm", { count: targets.length, pct, from: formatMXN(targets[0].price), to: formatMXN(raised(targets[0].price)) }))) return;
    setUnits((prev) => prev.map((u) => (u.status === "disponible" && u.price > 0 ? { ...u, price: raised(u.price) } : u)));
    setRaisePct("");
  };

  const downloadCsv = () => {
    const blob = new Blob([unitsToCsv(units, models, form.kind)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${existing?.slug || "desarrollo"}-${privada ? "lotes" : "departamentos"}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const hasSections = privada && units.some((unit) => unit.section);

  const activeHolds = useMemo(() => new Map(holds.filter((h) => h.status === "vigente").map((h) => [h.unit_number, h])), [holds]);
  const today = new Date().toLocaleDateString("en-CA");
  const nameOf = (number) => unitName(t, { kind: form.kind, units }, number);
  const holdChipText = (hold) => {
    const { state, daysLeft } = holdState(hold, today);
    if (state === "vencido") return t("offers.hold.overdue", { count: Math.abs(daysLeft) });
    if (state === "porVencer") return daysLeft === 0 ? t("offers.hold.dueToday") : t("offers.hold.dueSoon", { count: daysLeft });
    return t("developments.admin.holds.until", { date: new Date(`${hold.due_date}T00:00:00`).toLocaleDateString(i18n.language?.startsWith("en") ? "en-US" : "es-MX", { day: "numeric", month: "short" }) });
  };

  // Después de apartar o cerrar un apartado: la lista de apartados y el estatus de esa unidad como quedó guardado (el
  // trigger o el modo demo lo movieron), sin tocar lo que se haya cambiado a mano en otras unidades y no se haya guardado.
  const closeHoldDialog = useCallback(() => setHoldUnit(null), []);
  const refreshHolds = async () => {
    const [list, fresh] = await Promise.all([db.getDevelopmentHolds(id), db.getDevelopmentById(id)]);
    setHolds(list);
    const saved = fresh?.units?.find((u) => u.number === holdUnit)?.status;
    if (saved) setUnits((prev) => prev.map((u) => (u.number === holdUnit ? { ...u, status: saved } : u)));
  };

  const unitsPerModel = useMemo(() => {
    const counts = new Map();
    for (const unit of units) counts.set(unit.model, (counts.get(unit.model) || 0) + 1);
    return counts;
  }, [units]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      amenities: form.amenitiesText.split("\n"),
      models,
      units,
      heroFile,
      existingHero,
      logoFile,
      existingLogo,
      existingImages,
      imageFiles,
      sitePlanFile,
      existingSitePlan,
    };
    const found = validateDevelopment(payload);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await db.saveDevelopment(payload, existing);
      draft.clear();
      navigate("/admin/desarrollos");
    } catch (err) {
      notify(err.message || t("developments.admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  useRecordName(isEdit ? form.name : "");
  const draft = useDraftedForm({ name: "desarrollo", id, form, setForm, ready: !loading });

  if (loading) return <LoadingState />;

  const fieldError = (name) => errors[name] && <span className="form-error">{t(`developments.admin.errors.${errors[name]}`, { context })}</span>;

  return (
    <div>
      {draft.banner}
      <div className="admin-header">
        <h1>{isEdit ? t("developments.admin.edit") : t("developments.admin.new")}</h1>
      </div>

      <form className="card admin-form dev-admin-form" onSubmit={handleSubmit} noValidate>
        {/* 972: índice para saltar a cada parte; «Guardar» se queda a la vista. */}
        <nav className="dev-admin-index" aria-label={t("developments.admin.index")}>
          {["basics", "photos", "models", "units", "payment", "publish"].map((key) => (
            <button key={key} type="button" className="btn btn-outline btn-sm" onClick={() => document.getElementById(`dev-sec-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {t(`developments.admin.indexItems.${key}`)}
            </button>
          ))}
        </nav>
        <h2 id="dev-sec-basics">{t("developments.admin.sections.basics")}</h2>
        <div className="dev-admin-grid">
          <div className="form-field dev-admin-grid__full">
            <label htmlFor="dev-kind">{t("developments.admin.kind")}</label>
            <select id="dev-kind" value={form.kind} onChange={changeKind}>
              {DEVELOPMENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`developments.admin.kindOptions.${kind}`)}
                </option>
              ))}
            </select>
            <p className="form-hint">{t("developments.admin.kindHint")}</p>
          </div>
          <div className="form-field dev-admin-grid__wide">
            <label htmlFor="dev-name">{t("developments.admin.fields.name")}</label>
            <input id="dev-name" value={form.name} onChange={handleChange("name")} />
            {fieldError("name")}
          </div>
          {/* 975: publicado, arriba junto al nombre y con su estado a la vista. */}
          <div className="form-field dev-admin-grid__full">
            <label>
              <input type="checkbox" checked={form.published} onChange={handleChange("published")} className="mr-2" />
              {t("developments.admin.fields.published")}
            </label>
            <p className="form-hint">{t("developments.admin.fields.publishedHint")}</p>
          </div>
          <div className="form-field dev-admin-grid__wide">
            <label htmlFor="dev-tagline">{t("developments.admin.fields.tagline")}</label>
            <input id="dev-tagline" value={form.tagline} onChange={handleChange("tagline")} />
          </div>
          <div className="form-field dev-admin-grid__wide">
            <label htmlFor="dev-developer">{t("developments.admin.fields.developer", { context })}</label>
            <input id="dev-developer" value={form.developer_name} onChange={handleChange("developer_name")} />
            <p className="form-hint">{t("developments.admin.fields.developerHint")}</p>
            {fieldError("developer_name")}
          </div>
          <div className="form-field">
            <label htmlFor="dev-zone">{t("developments.admin.fields.zone")}</label>
            <input id="dev-zone" list="dev-zone-options" value={form.zone} onChange={handleChange("zone")} />
            {/* 977: las mismas zonas que las propiedades, para que no quede fuera de su colonia por una letra. */}
            <datalist id="dev-zone-options">
              {zones.map((z) => (
                <option key={z.id} value={z.name} />
              ))}
            </datalist>
            {fieldError("zone")}
          </div>
          <div className="form-field">
            <label htmlFor="dev-stage">{t("developments.admin.fields.stage")}</label>
            <select id="dev-stage" value={form.stage} onChange={handleChange("stage")}>
              {DEVELOPMENT_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {t(`developments.stage.${stage}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="dev-delivery">{t("developments.admin.fields.deliveryDate")}</label>
            {/^(\d{4}-\d{2}(-\d{2})?)?$/.test(form.delivery_date) ? (
              <input id="dev-delivery" type="month" value={form.delivery_date.slice(0, 7)} onChange={handleChange("delivery_date")} />
            ) : (
              // Un texto ya escrito («Segundo semestre 2027») se respeta; al borrarlo se puede elegir mes y año.
              <input id="dev-delivery" value={form.delivery_date} onChange={handleChange("delivery_date")} />
            )}
          </div>
          <div className="form-field">
            <label htmlFor="dev-maintenance">{t("developments.admin.fields.maintenanceFee")}</label>
            <input id="dev-maintenance" type="number" min="0" step="any" inputMode="decimal" value={form.maintenance_fee} onChange={handleChange("maintenance_fee")} aria-describedby="dev-maintenance-hint" />
            <p className="form-hint" id="dev-maintenance-hint">{t("developments.admin.fields.maintenanceFeeHint")}</p>
            {fieldError("maintenance_fee")}
          </div>
          {DEVELOPMENT_LINKS.map((key) => (
            <div className="form-field" key={key}>
              <label htmlFor={`dev-${key}`}>{t(`developments.admin.fields.${key}`)}</label>
              <input id={`dev-${key}`} type="url" inputMode="url" placeholder="https://" value={form[key]} onChange={handleChange(key)} />
              {form[key].trim() && !videoLink(form[key]) && <span className="form-error">{t("developments.admin.fields.linkHttps")}</span>}
            </div>
          ))}
          <fieldset className="form-field dev-admin-grid__wide dev-admin-credits">
            <legend>{t("developments.admin.fields.credits")}</legend>
            <div className="dev-admin-credits__options">
              {DEVELOPMENT_CREDITS.map((credit) => (
                <label key={credit} className="dev-admin-credits__option">
                  <input type="checkbox" checked={form.accepted_credits.includes(credit)} onChange={toggleCredit(credit)} />
                  {t(`developments.credits.${credit}`)}
                </label>
              ))}
            </div>
            <p className="form-hint">{t("developments.admin.fields.creditsHint")}</p>
          </fieldset>
          <div className="form-field dev-admin-grid__wide">
            <label htmlFor="dev-address">{t("developments.admin.fields.address")}</label>
            <input id="dev-address" value={form.address} onChange={handleChange("address")} />
          </div>
          <div className="form-field">
            <label htmlFor="dev-lat">{t("developments.admin.fields.lat")}</label>
            <input id="dev-lat" type="number" step="any" value={form.lat} onChange={handleChange("lat")} />
          </div>
          <div className="form-field">
            <label htmlFor="dev-lng">{t("developments.admin.fields.lng")}</label>
            <input id="dev-lng" type="number" step="any" value={form.lng} onChange={handleChange("lng")} />
          </div>
          <div className="form-field dev-admin-grid__full">
            <label htmlFor="dev-description">{t("developments.admin.fields.description")}</label>
            <textarea id="dev-description" rows={5} value={form.description} onChange={handleChange("description")} />
          </div>
          <div className="form-field dev-admin-grid__full">
            <label htmlFor="dev-amenities">{t("developments.admin.fields.amenities")}</label>
            <textarea id="dev-amenities" rows={5} value={form.amenitiesText} onChange={handleChange("amenitiesText")} />
            {amenitySuggestions.length > 0 && (
              <div className="dev-admin-suggestions" role="group" aria-labelledby="dev-amenity-suggestions">
                <span id="dev-amenity-suggestions" className="form-hint">{t("developments.admin.fields.amenitySuggestions")}</span>
                {amenitySuggestions.map((amenity) => (
                  <button key={amenity} type="button" className="dev-admin-suggestion" onClick={() => addAmenity(amenity)}>
                    <span aria-hidden="true">+ </span>
                    {amenity}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <h2 id="dev-sec-photos">{t("developments.admin.sections.photos", { context })}</h2>
        <div className="form-field">
          <label htmlFor="dev-hero">{t("developments.admin.fields.hero")}</label>
          {heroPreview && <img src={heroPreview} alt="" className="dev-admin-preview" />}
          <FileDrop><input id="dev-hero" type="file" accept="image/*" onChange={(e) => setHeroFile(e.target.files?.[0] || null)} /></FileDrop>
          <p className="form-hint">{t("developments.admin.fields.heroHint")}</p>
        </div>
        <div className="form-field">
          <label htmlFor="dev-logo">{t("developments.admin.fields.logo")}</label>
          {logoPreview && <img src={logoPreview} alt="" className="dev-admin-preview dev-admin-preview--logo" />}
          <FileDrop><input id="dev-logo" type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} /></FileDrop>
          {existingLogo && !logoFile && (
            <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => setExistingLogo("")}>
              {t("common.delete")}
            </button>
          )}
        </div>
        <div className="form-field">
          <label>{t("developments.admin.fields.gallery", { context })}</label>
          <ImageUploader
            existingImages={existingImages}
            files={imageFiles}
            mainIndex={-1}
            showMain={false}
            onRemoveExisting={(index) => setExistingImages((prev) => prev.filter((_, i) => i !== index))}
            onAddFiles={(added) => setImageFiles((prev) => [...prev, ...added])}
            onRemoveNew={(index) => setImageFiles((prev) => prev.filter((_, i) => i !== index))}
            onSetMain={() => {}}
          />
        </div>

        <h2 id="dev-sec-models">{t("developments.admin.sections.models")}</h2>
        {errors.models && <span className="form-error">{t(`developments.admin.errors.${errors.models}`)}</span>}
        <div className="dev-admin-models">
          {models.map((model, index) => (
            <fieldset key={model.key} className="dev-admin-model">
              <legend>{model.name || model.key}</legend>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => duplicateModel(index)}>
                {t("developments.admin.duplicateModel")}
              </button>
              <div className="dev-admin-grid">
                <div className="form-field dev-admin-grid__wide">
                  <label htmlFor={`dev-model-${model.key}-name`}>{t("developments.admin.model.name")}</label>
                  <input id={`dev-model-${model.key}-name`} value={model.name} onChange={(e) => updateModel(index, { name: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor={`dev-model-${model.key}-area`}>{t("developments.admin.model.area", { context })}</label>
                  <input id={`dev-model-${model.key}-area`} type="number" min="0" step="any" value={model.area_m2} onChange={(e) => updateModel(index, { area_m2: e.target.value })} />
                </div>
                {privada && (
                  <div className="form-field">
                    <label htmlFor={`dev-model-${model.key}-levels`}>{t("developments.admin.model.levels")}</label>
                    <input id={`dev-model-${model.key}-levels`} type="number" min="1" max="4" value={model.levels} onChange={(e) => updateModel(index, { levels: e.target.value })} />
                  </div>
                )}
                <div className="form-field">
                  <label htmlFor={`dev-model-${model.key}-bedrooms`}>{t("developments.admin.model.bedrooms")}</label>
                  <input id={`dev-model-${model.key}-bedrooms`} type="number" min="0" value={model.bedrooms} onChange={(e) => updateModel(index, { bedrooms: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor={`dev-model-${model.key}-bathrooms`}>{t("developments.admin.model.bathrooms")}</label>
                  <input id={`dev-model-${model.key}-bathrooms`} type="number" min="0" step="0.5" value={model.bathrooms} onChange={(e) => updateModel(index, { bathrooms: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor={`dev-model-${model.key}-parking`}>{t("developments.admin.model.parking")}</label>
                  <input id={`dev-model-${model.key}-parking`} type="number" min="0" value={model.parking} onChange={(e) => updateModel(index, { parking: e.target.value })} />
                </div>
                <div className="form-field dev-admin-grid__full">
                  <label htmlFor={`dev-model-${model.key}-description`}>{t("developments.admin.model.description")}</label>
                  <input id={`dev-model-${model.key}-description`} value={model.description} onChange={(e) => updateModel(index, { description: e.target.value })} />
                </div>
              </div>
              <div className="form-field">
                <label>{t("developments.admin.model.photos")}</label>
                <ImageUploader
                  existingImages={model.existingImages}
                  files={model.imageFiles}
                  mainIndex={-1}
                  showMain={false}
                  onRemoveExisting={(i) => updateModel(index, { existingImages: model.existingImages.filter((_, j) => j !== i) })}
                  onAddFiles={(added) => updateModel(index, { imageFiles: [...model.imageFiles, ...added] })}
                  onRemoveNew={(i) => updateModel(index, { imageFiles: model.imageFiles.filter((_, j) => j !== i) })}
                  onSetMain={() => {}}
                />
              </div>
              <div className="form-field">
                <label htmlFor={`dev-model-${model.key}-plan`}>{t("developments.admin.model.plan")}</label>
                {model.existingPlan && !model.planFile && <img src={model.existingPlan} alt="" className="dev-admin-preview" />}
                <FileDrop><input id={`dev-model-${model.key}-plan`} type="file" accept="image/*" onChange={(e) => updateModel(index, { planFile: e.target.files?.[0] || null })} /></FileDrop>
              </div>
              <div className="dev-admin-model__foot">
                <span className="form-hint">{t("developments.admin.model.unitsUsing", { count: unitsPerModel.get(model.key) || 0, context })}</span>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => removeModel(index)}>
                  {t("developments.admin.model.remove")}
                </button>
              </div>
            </fieldset>
          ))}
        </div>
        <button type="button" className="btn btn-outline" onClick={addModel}>
          + {t("developments.admin.model.add")}
        </button>

        <h2 id="dev-sec-units">{t("developments.admin.sections.units", { context })}</h2>
        {errors.units && <span className="form-error">{t(`developments.admin.errors.${errors.units}`, { context })}</span>}
        <p className="form-hint">{t("developments.admin.units.hint", { context })}</p>
        <div className="form-field">
          <label htmlFor="dev-csv">{t("developments.admin.units.paste", { context })}</label>
          <textarea
            id="dev-csv"
            rows={7}
            className="dev-admin-csv"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={
              privada
                ? "manzana,lote,modelo,terreno,precio,estatus,orientacion,esquina\n1,1,Modelo Encino,126,2150000,disponible,Norte,si\n4,3,terreno,180,1150000,disponible,Sur,"
                : "numero,piso,modelo,precio,estatus,vista\n101,1,Modelo A,1750000,disponible,Norte"
            }
          />
        </div>
        <div className="dev-admin-csv-actions">
          {/* En una privada se pueden cargar lotes sin casa aunque todavía no haya modelos. */}
          <button type="button" className="btn btn-primary btn-sm" onClick={applyCsv} disabled={!csvText.trim() || (!privada && models.length === 0)}>
            {t("developments.admin.units.apply", { context })}
          </button>
          {units.length > 0 && (
            <button type="button" className="btn btn-outline btn-sm" onClick={downloadCsv}>
              {t("developments.admin.units.download")}
            </button>
          )}
          {csvNotice && <span className="dev-admin-ok">{csvNotice}</span>}
        </div>
        {csvErrors.length > 0 && (
          <div className="dev-admin-csv-errors" role="alert">
            <strong>{t("developments.admin.units.errorsTitle")}</strong>
            <ul>
              {csvErrors.slice(0, 12).map((error) => (
                <li key={`${error.line}-${error.message}`}>
                  {t("developments.admin.units.line", { line: error.line })}: {error.message}
                </li>
              ))}
              {csvErrors.length > 12 && <li>… +{csvErrors.length - 12}</li>}
            </ul>
          </div>
        )}

        {units.length > 0 && <SalesSummary units={units} models={models} />}
        {units.length > 0 && (
          <details className="dev-admin-units" open={units.length <= 12}>
            <summary>{t("developments.admin.units.table", { count: units.length, context })}</summary>
            <div className="dev-admin-csv-actions">
              <label htmlFor="dev-raise">{t("developments.admin.units.raise")}</label>
              <input id="dev-raise" type="number" step="0.5" className="dev-admin-price" value={raisePct} onChange={(e) => setRaisePct(e.target.value)} />
              <button type="button" className="btn btn-outline btn-sm" disabled={!Number(raisePct)} onClick={raisePrices}>
                {t("developments.admin.units.raiseApply")}
              </button>
            </div>
            <div className="dev-admin-units__scroll">
              <table className="dev-admin-table">
                <thead>
                  <tr>
                    {privada ? (
                      <>
                        {hasSections && <th>{t("developments.admin.units.section")}</th>}
                        <th>{t("developments.admin.units.block")}</th>
                        <th>{t("developments.admin.units.number", { context })}</th>
                        <th>{t("developments.admin.units.model")}</th>
                        <th>{t("developments.admin.units.land")}</th>
                      </>
                    ) : (
                      <>
                        <th>{t("developments.admin.units.number")}</th>
                        <th>{t("developments.admin.units.floor")}</th>
                        <th>{t("developments.admin.units.model")}</th>
                      </>
                    )}
                    <th>{t("developments.admin.units.price")}</th>
                    <th>{t("developments.admin.units.status")}</th>
                    {isEdit && <th>{t("developments.admin.holds.column")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {units.map((unit) => {
                    const hold = activeHolds.get(unit.number);
                    return (
                    <tr key={unit.number}>
                      {privada ? (
                        <>
                          {hasSections && <td>{unit.section || "—"}</td>}
                          <td>{unit.block || "—"}</td>
                          <td>{unit.lot}</td>
                          <td>{unit.model ? models.find((m) => m.key === unit.model)?.name || unit.model : t("developments.unit.landOnly")}</td>
                          <td>{unit.land_m2 != null ? formatArea(unit.land_m2) : "—"}</td>
                        </>
                      ) : (
                        <>
                          <td>{unit.number}</td>
                          <td>{unit.floor}</td>
                          <td>{models.find((m) => m.key === unit.model)?.name || unit.model}</td>
                        </>
                      )}
                      <td>
                        {/* 969: el precio se corrige en el renglón, sin volver a pegar la lista. */}
                        <input type="number" min="0" className="dev-admin-price" aria-label={`${t("developments.admin.units.price")} ${unit.number}`} value={unit.price ?? ""} onChange={(e) => setUnitPrice(unit.number, e.target.value)} />
                        <span className="form-hint d-block m-0">{formatMXN(unit.price)}</span>
                      </td>
                      <td>
                        <select
                          value={unit.status}
                          disabled={Boolean(hold)}
                          title={hold ? t("developments.admin.holds.statusLocked") : undefined}
                          onChange={(e) => setUnitStatus(unit.number, e.target.value)}
                          aria-label={privada ? `${t("developments.unit.lotTitle", { lot: unit.lot })}${unit.block ? `, ${t("developments.unit.block", { block: unit.block })}` : ""}` : `${unit.number}`}
                        >
                          {UNIT_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {t(`developments.legend.${status}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                      {isEdit && (
                        <td>
                          {hold ? (
                            <button type="button" className="dev-admin-hold" onClick={() => setHoldUnit(unit.number)}>
                              <span className="dev-admin-hold__name">{hold.buyer_name}</span>
                              <span className={`prospect-chip${holdState(hold, today).state === "vencido" ? " prospect-chip--overdue" : holdState(hold, today).state === "porVencer" ? " prospect-chip--today" : ""}`}>
                                {holdChipText(hold)}
                              </span>
                            </button>
                          ) : unit.status !== "vendida" ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              data-write-only
                              onClick={() => setHoldUnit(unit.number)}
                              aria-label={`${t("developments.admin.holds.add")}: ${nameOf(unit.number)}`}
                            >
                              {t("developments.admin.holds.add")}
                            </button>
                          ) : (
                            <span className="form-hint">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        )}

        {holdUnit != null && existing && units.some((u) => u.number === holdUnit) && (
          <DevelopmentHoldDialog
            development={{ ...existing, reservation_amount: form.reservation_amount === "" ? null : Number(form.reservation_amount), reservation_days: form.reservation_days === "" ? null : Number(form.reservation_days) }}
            unit={units.find((u) => u.number === holdUnit)}
            title={nameOf(holdUnit)}
            holds={holds.filter((h) => h.unit_number === holdUnit)}
            onClose={closeHoldDialog}
            onChanged={refreshHolds}
          />
        )}

        {privada && (
          <>
            <h2>{t("developments.admin.sections.sitePlan")}</h2>
            <p className="form-hint">{t("developments.admin.plan.hint")}</p>
            <div className="form-field">
              <label htmlFor="dev-site-plan">{t("developments.admin.plan.image")}</label>
              <FileDrop><input id="dev-site-plan" type="file" accept="image/*" onChange={(e) => setSitePlanFile(e.target.files?.[0] || null)} /></FileDrop>
              {sitePlanPreview && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm mt-2 dev-admin-plan-remove"
                  onClick={() => {
                    setSitePlanFile(null);
                    setExistingSitePlan("");
                  }}
                >
                  {t("developments.admin.plan.removeImage")}
                </button>
              )}
            </div>
            {sitePlanPreview &&
              (units.length > 0 ? (
                <SitePlanEditor image={sitePlanPreview} units={units} onPlace={placeLot} />
              ) : (
                <p className="form-hint">{t("developments.admin.plan.needUnits")}</p>
              ))}
          </>
        )}

        <h2 id="dev-sec-payment">{t("developments.admin.sections.payment")}</h2>
        <PaymentPlansEditor
          plans={form.payment_plans}
          reservationAmount={form.reservation_amount}
          reservationDays={form.reservation_days}
          onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          error={errors.payment_plans}
        />

        <h2 id="dev-sec-publish">{t("developments.admin.sections.publish")}</h2>
        <div className="form-field">
          <label htmlFor="dev-disclaimer">{t("developments.admin.fields.disclaimer")}</label>
          <textarea id="dev-disclaimer" rows={3} value={form.disclaimer} onChange={handleChange("disclaimer")} />
          <p className="form-hint">{t("developments.admin.fields.disclaimerHint")}</p>
        </div>
        <div className="admin-form__actions dev-admin-save">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner" /> : null}
            {t("common.save")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => navigate("/admin/desarrollos")}>
            {t("common.cancel")}
          </button>
        </div>
      </form>

      {isEdit && <UnitPriceLog developmentId={id} />}
    </div>
  );
}
