import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { exportToCsv } from "../../lib/csvExport";
import { useAuth } from "../../context/useAuth.js";
import { FOLLOWUP_OPTIONS, PROSPECT_STAGES, firstStageWithProspects, followUpState, isForgotten, stageChangeFollowup, unattendedState, visitToProspectFields, PROSPECT_SOURCES, daysSince } from "../../lib/prospects";
import { normalizeOperation } from "../../lib/operationType";
import { askLostReason } from "../../lib/lostReason";
import { applyBulk, followupDate } from "../../lib/prospectBulk";
import { convertProspectToClient } from "../../lib/prospectActions";
import { matchingProperties } from "../../lib/prospectMatch";
import { prospectScore, sortByScore } from "../../lib/prospectScore";
import { contactCounts, sequenceState } from "../../lib/prospectSequence";
import { openedSelection } from "../../lib/selections";
import { useProspectContact } from "../../lib/useProspectContact";
import { peek } from "../../lib/dataCache";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import ProspectCard from "../../components/ProspectCard";
import ProspectProfile from "../../components/ProspectProfile";
import ProspectTimeline from "../../components/ProspectTimeline";
import { FollowChip, UnattendedChip } from "../../components/ProspectChips";
import { resolveSelected, splitOrder } from "../../lib/prospectBoard";
import ProspectImportModal from "../../components/ProspectImportModal";
import RowMore from "../../components/RowMore";
import { useMediaQuery } from "../../lib/useMediaQuery";
import "./admin.css";
import SavedViews from "../../components/SavedViews";
import "./AdminProspects.css";
import { confirmDialog, notify, undoableDelete } from "../../lib/toast";
import { buysSoon } from "../../lib/prospectProfile";

// Embudo de prospectos por etapas. RLS recorta del lado de Supabase: un asesor
// con login vinculado ve solo los suyos; un correo sin asesor vinculado ve todos
// y puede filtrar por asesor. En pantalla ancha cada etapa es una columna; en el
// teléfono se ve una etapa a la vez, con pestañas arriba (cada una con su
// contador). Cambiar de etapa es un selector en la tarjeta (sin arrastrar:
// funciona igual con el dedo en el celular).

// Lo que guarda una vista de Prospectos (lib/savedViews.js).
const PROSPECT_VIEW_SCHEMA = { query: "string", advisorFilter: "string", overdueOnly: "boolean", unattendedOnly: "boolean", forgottenOnly: "boolean", hotOnly: "boolean", soonOnly: "boolean", sequenceOnly: "boolean", sortBy: "string", sourceFilter: "string", operationFilter: "string", sinceDays: "string", showOld: "boolean" };
const OLD_CLOSED_DAYS = 90;
const NONE = [];

const normalize = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const NO_ADVISOR = "__none__"; // valor del filtro «Sin asesor»
const isOldClosed = (p) => (p.stage === "cerrado" || p.stage === "perdido") && (daysSince(p.updated_at || p.last_contact_at || p.created_at) ?? 0) > OLD_CLOSED_DAYS;
const SPLIT_KEY = "acl_prospects_split";
const readSplit = () => {
  try {
    return localStorage.getItem(SPLIT_KEY) === "1";
  } catch {
    return false;
  }
};

export default function AdminProspects() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { advisorId, hasSection } = useAuth();
  const seesAll = advisorId == null;
  const canImport = hasSection("visitas");

  // Las listas salen del caché (ver dataCache.js): si ya se pidieron en otra pantalla, esta se
  // pinta al instante y se actualiza al llegar lo nuevo.
  const prospectsQ = useQuery(queries.prospects);
  const advisorsQ = useQuery(queries.advisors);
  const propertiesQ = useQuery(queries.properties);
  const visitsQ = useQuery(queries.visits, { enabled: canImport });
  const historyQ = useQuery(queries.stageHistory);
  const selectionsQ = useQuery(queries.selections);
  const contactLogQ = useQuery(queries.contactLog);
  const prospects = prospectsQ.data ?? NONE;
  const advisors = advisorsQ.data ?? NONE;
  const properties = propertiesQ.data ?? NONE;
  const visits = visitsQ.data ?? NONE;
  const history = historyQ.data ?? NONE;
  const loading = prospectsQ.loading;
  // Sin señal la lista que ya estaba cargada sigue a la vista: el error de red solo se muestra si no hay nada que mostrar.
  const loadError = prospectsQ.data ? "" : [prospectsQ, advisorsQ, propertiesQ].find((q) => q.error)?.error.message || "";
  const setProspects = prospectsQ.mutate;
  const [busyId, setBusyId] = useState(null);
  const [importing, setImporting] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false); // «Pegar o importar lista»
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get("q") || "");
  // Equipo hoy (la oficina) llega aquí ya filtrado: ?asesor=<id>|ninguno&filtro=vencidos|sin-atender|olvidados&seleccionar=1.
  const [params, setParams] = useSearchParams();
  const filtro = params.get("filtro");
  const [advisorFilter, setAdvisorFilter] = useState(() => (params.get("asesor") === "ninguno" ? NO_ADVISOR : params.get("asesor") || ""));
  const [overdueOnly, setOverdueOnly] = useState(filtro === "vencidos");
  const [unattendedOnly, setUnattendedOnly] = useState(filtro === "sin-atender");
  const [forgottenOnly, setForgottenOnly] = useState(filtro === "olvidados");
  // Calificación (caliente/tibio/frío) y secuencia de seguimiento sugerida: ver lib/prospectScore.js y lib/prospectSequence.js.
  const [hotOnly, setHotOnly] = useState(filtro === "calientes");
  const [soonOnly, setSoonOnly] = useState(false); // 413: compra inmediata o en 1–3 meses
  const [sequenceOnly, setSequenceOnly] = useState(filtro === "secuencia");
  const [sortBy, setSortBy] = useState(() => (params.get("orden") === "temperature" ? "temperature" : "recent")); // recent | temperature
  // 990: fuente, compra o renta y fecha de alta. 992: los cerrados y perdidos viejos no llenan el tablero.
  const [sourceFilter, setSourceFilter] = useState(() => params.get("fuente") || "");
  const [operationFilter, setOperationFilter] = useState(() => params.get("operacion") || "");
  const [sinceDays, setSinceDays] = useState(() => params.get("alta") || "");
  const [showOld, setShowOld] = useState(() => params.get("antiguos") === "1");
  // En el teléfono los filtros se pliegan tras «Filtros (N)» para que el tablero quede en la primera pantalla; si se llegó
  // con filtros en la dirección (Equipo hoy, Mi día) abren desplegados, para que se vea por qué la lista viene filtrada.
  const [filtersOpen, setFiltersOpen] = useState(() => Boolean(params.get("asesor") || params.get("filtro")));
  // Arrastrar una tarjeta a otra columna cambia su etapa.
  // Vista dividida (solo en pantalla ancha; la preferencia se recuerda en este dispositivo): la lista compacta a la izquierda y la
  // ficha del elegido a la derecha, sin ir y volver (lib/prospectBoard.js).
  const wide = useMediaQuery("(min-width: 1100px)");
  const [splitPref, setSplitPref] = useState(readSplit);
  const [pickedId, setPickedId] = useState(null);
  const [splitKey, setSplitKey] = useState(0);
  const splitActive = splitPref && wide;
  const toggleSplit = () => {
    const next = !splitPref;
    setSplitPref(next);
    try {
      localStorage.setItem(SPLIT_KEY, next ? "1" : "0");
    } catch {
      /* sin almacenamiento: se recuerda solo mientras esta pantalla siga abierta */
    }
  };
  const [dragId, setDragId] = useState(null);
  const [dropStage, setDropStage] = useState(null);
  // Etapa visible en el teléfono (en pantalla ancha se ven todas). Abre en la primera
  // etapa abierta que tenga prospectos: con la lista ya en el caché, desde el primer pintado.
  const cachedProspects = peek(queries.prospects.key);
  const [activeStage, setActiveStage] = useState(() => firstStageWithProspects(cachedProspects || []));
  const stageChosen = useRef(Boolean(cachedProspects));
  useEffect(() => {
    if (!stageChosen.current && prospectsQ.data) {
      stageChosen.current = true;
      setActiveStage(firstStageWithProspects(prospectsQ.data));
    }
  }, [prospectsQ.data]);

  // Modo «Seleccionar»: casillas en las tarjetas y una barra para cambiar de etapa, poner el seguimiento o
  // (la oficina) reasignar a varios prospectos a la vez.
  const [selecting, setSelecting] = useState(() => params.get("seleccionar") === "1");
  const [selected, setSelected] = useState(() => new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState("");
  const [bulkStage, setBulkStage] = useState("");
  const [bulkAdvisor, setBulkAdvisor] = useState("");

  // El formulario "Registrar contacto" de una tarjeta: al guardar el contacto
  // el prospecto se actualiza aquí (último contacto, etapa y seguimiento).
  const contact = useProspectContact({
    onUpdated: (updated) => setProspects((prev) => prev.map((p) => (p.id === updated.id ? updated : p))),
  });

  const advisorName = (id) => advisors.find((a) => a.id === id)?.name || "";
  const propertyTitle = (id) => properties.find((p) => p.id === id)?.title || "";

  // Visitas marcadas como "posible cliente" que aún no son prospecto.
  const importable = useMemo(() => {
    const imported = new Set(prospects.map((p) => p.visit_id).filter(Boolean));
    return visits.filter((v) => v.potential_client && !imported.has(v.id));
  }, [visits, prospects]);

  // Propiedades disponibles que encajan con lo que busca cada prospecto abierto.
  const matchesByProspect = useMemo(() => new Map(prospects.map((p) => [p.id, matchingProperties(p, properties)])), [prospects, properties]);

  const scores = useMemo(() => {
    const now = new Date();
    return new Map(
      prospects.map((p) => [
        p.id,
        prospectScore(p, { now, matchCount: (matchesByProspect.get(p.id) || []).length, selectionOpenedAt: openedSelection(p, selectionsQ.data || [], now)?.last_opened_at || null }),
      ])
    );
  }, [prospects, matchesByProspect, selectionsQ.data]);
  const counts = useMemo(() => contactCounts(contactLogQ.data), [contactLogQ.data]);
  const sequences = useMemo(() => {
    const now = new Date();
    return new Map(prospects.map((p) => [p.id, sequenceState(p, { contactCount: counts.get(p.id) || 0, now })]));
  }, [prospects, counts]);

  const activeAdvisorIds = useMemo(() => new Set(advisors.filter((a) => a.active !== false).map((a) => a.id)), [advisors]);
  // 997: cuántos caen en cada filtro de un toque.
  const quickCounts = {
    overdue: prospects.filter((p) => followUpState(p) === "overdue").length,
    unattended: prospects.filter((p) => unattendedState(p)).length,
    forgotten: prospects.filter((p) => isForgotten(p)).length,
    hot: prospects.filter((p) => scores.get(p.id)?.level === "hot").length,
    soon: prospects.filter((p) => buysSoon(p)).length,
    sequence: prospects.filter((p) => sequences.get(p.id)?.state === "due").length,
  };

  const filtered = useMemo(() => {
    const q = normalize(query);
    return prospects.filter((p) => {
      // «Sin asesor» incluye a los de un asesor que ya no está activo (también necesitan dueño).
      if (advisorFilter === NO_ADVISOR ? p.advisor_id && activeAdvisorIds.has(p.advisor_id) : advisorFilter && p.advisor_id !== advisorFilter) return false;
      if (overdueOnly && followUpState(p) !== "overdue") return false;
      if (unattendedOnly && !unattendedState(p)) return false;
      if (forgottenOnly && !isForgotten(p)) return false;
      if (hotOnly && scores.get(p.id)?.level !== "hot") return false;
      if (soonOnly && !buysSoon(p)) return false;
      if (sequenceOnly && sequences.get(p.id)?.state !== "due") return false;
      if (sourceFilter && (p.source || "manual") !== sourceFilter) return false;
      if (operationFilter && normalizeOperation(p.search_criteria?.operation_type) !== operationFilter) return false;
      if (sinceDays && (daysSince(p.created_at) ?? Infinity) > Number(sinceDays)) return false;
      // Buscando por nombre o teléfono sí aparecen los antiguos.
      if (!q && !showOld && isOldClosed(p)) return false;
      if (!q) return true;
      return [p.name, p.phone, p.email, p.looking_for, ...(p.tags || []), propertyTitle(p.property_id)].some((v) => normalize(v).includes(q));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prospects, query, advisorFilter, overdueOnly, unattendedOnly, forgottenOnly, hotOnly, soonOnly, sequenceOnly, scores, sequences, activeAdvisorIds, properties, sourceFilter, operationFilter, sinceDays, showOld]);
  const oldCount = useMemo(() => prospects.filter(isOldClosed).length, [prospects]);

  // 991: los filtros quedan en la dirección, para no perderlos al abrir una persona y volver.
  useEffect(() => {
    const flag = overdueOnly ? "vencidos" : unattendedOnly ? "sin-atender" : forgottenOnly ? "olvidados" : hotOnly ? "calientes" : sequenceOnly ? "secuencia" : "";
    const values = { q: query, asesor: advisorFilter === NO_ADVISOR ? "ninguno" : advisorFilter, filtro: flag, orden: sortBy === "recent" ? "" : sortBy, fuente: sourceFilter, operacion: operationFilter, alta: sinceDays, antiguos: showOld ? "1" : "" };
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true }
    );
  }, [query, advisorFilter, overdueOnly, unattendedOnly, forgottenOnly, hotOnly, sequenceOnly, sortBy, sourceFilter, operationFilter, sinceDays, showOld, setParams]);

  // Si se llegó con filtros en la dirección (Equipo hoy), en el teléfono el tablero abre en la primera etapa que tenga algo de lo filtrado.
  // Espera también a lo que el filtro usa: «Sin asesor» necesita la lista de asesores (sin ella todos
  // pasan y abría en «Nuevo» aunque ahí no hubiera nadie sin asesor); «calientes», propiedades y
  // selecciones; «secuencia», la bitácora de contactos.
  const filtersFromUrl = useRef(Boolean(params.get("asesor") || params.get("filtro")));
  const settled = (q) => q.data != null || Boolean(q.error);
  const filterInputsReady =
    Boolean(prospectsQ.data) &&
    (advisorFilter !== NO_ADVISOR || settled(advisorsQ)) &&
    (!hotOnly || (settled(propertiesQ) && settled(selectionsQ))) &&
    (!sequenceOnly || settled(contactLogQ));
  useEffect(() => {
    if (filtersFromUrl.current && filterInputsReady) {
      filtersFromUrl.current = false;
      setActiveStage(firstStageWithProspects(filtered));
    }
  }, [filterInputsReady, filtered]);

  const handleExport = (ext = "csv") => {
    exportToCsv(`prospectos.${ext}`, filtered, [
      { label: t("prospects.form.name"), key: "name" },
      { label: t("prospects.form.phone"), key: "phone" },
      { label: t("clients.email"), key: "email" },
      { label: t("prospects.form.stage"), value: (p) => t(`prospects.stages.${p.stage}`) },
      { label: t("prospects.form.advisor"), value: (p) => advisorName(p.advisor_id) },
      { label: t("prospects.form.property"), value: (p) => propertyTitle(p.property_id) },
      { label: t("prospects.form.lookingFor"), key: "looking_for" },
      { label: t("prospects.form.tags"), value: (p) => (p.tags || []).join(", ") },
      { label: t("messages.date"), value: (p) => (p.created_at ? new Date(p.created_at).toLocaleDateString(dateLocale()) : "") },
    ]);
  };

  const patch = async (prospect, fields) => {
    setBusyId(prospect.id);
    try {
      const updated = await db.updateProspect(prospect.id, fields);
      setProspects((prev) => prev.map((p) => (p.id === prospect.id ? updated : p)));
    } catch (err) {
      notify(err.message || t("prospects.saveError"));
    } finally {
      setBusyId(null);
    }
  };

  // Posventa: marca el paso (30 días / 6 meses) como atendido.
  const markPostsaleDone = (prospect, step) => patch(prospect, { [step.column]: new Date().toISOString() });

  // En el teléfono la tarjeta se va a la pestaña de su nueva etapa: se sigue viendo.
  const changeStage = async (prospect, stage) => {
    const lostReason = stage === "perdido" && prospect.stage !== "perdido" ? await askLostReason(t) : undefined;
    if (lostReason === null) return undefined; // canceló: la etapa se queda como estaba
    setActiveStage(stage);
    const followup = stage === prospect.stage ? null : stageChangeFollowup(prospect, stage);
    if (followup) notify(t("prospects.followupSet", { date: followup }));
    return patch(prospect, { stage, ...(stage === "perdido" ? (lostReason ? { lost_reason: lostReason } : {}) : { lost_reason: null }), ...(followup ? { next_followup_at: followup } : {}) });
  };

  // Soltar una tarjeta en una columna: cambia su etapa (si es otra) igual que el selector de la tarjeta.
  const handleDrop = (stage) => {
    const dragged = prospects.find((p) => p.id === dragId);
    setDragId(null);
    setDropStage(null);
    if (dragged && dragged.stage !== stage) changeStage(dragged, stage);
  };

  // Eliminar con «Deshacer»: el prospecto sale de la pantalla al instante y se borra de verdad a los pocos segundos; con
  // «Deshacer» vuelve tal cual. (Si la persona sale de la página antes, se borra en ese momento: ver lib/toast.js.)
  const handleDelete = (prospect) => {
    setProspects((prev) => prev.filter((p) => p.id !== prospect.id));
    undoableDelete(t("prospects.deletedUndo", { name: prospect.name }), {
      undoLabel: t("toast.undo"),
      commit: () => db.deleteProspect(prospect.id),
      onUndo: () => setProspects((prev) => (prev.some((p) => p.id === prospect.id) ? prev : [prospect, ...prev])),
      onError: (err) => {
        setProspects((prev) => (prev.some((p) => p.id === prospect.id) ? prev : [prospect, ...prev]));
        notify(err?.message || t("prospects.deleteError"));
      },
    });
  };

  // Convierte al prospecto en cliente (comprador por omisión; el tipo se puede
  // cambiar en la ficha, a la que se llega enseguida para completar el resto de
  // los datos). Si ya hay un cliente con el mismo teléfono o correo se ofrece
  // vincularlo en vez de duplicarlo.
  const handleConvert = async (prospect) => {
    setBusyId(prospect.id);
    try {
      const clientId = await convertProspectToClient(db, prospect, async (existing) => await confirmDialog(t("prospects.convertExisting", { name: existing.name })));
      if (clientId) navigate(`/admin/clientes/${clientId}`);
    } catch (err) {
      notify(err.message || t("prospects.convertError"));
    } finally {
      setBusyId(null);
    }
  };

  // Los elegidos que siguen a la vista (un filtro nuevo no deja acciones sobre prospectos escondidos).
  const ordered = useMemo(() => (splitActive ? splitOrder(filtered) : NONE), [splitActive, filtered]);
  const selectedProspect = splitActive ? resolveSelected(ordered, pickedId) : null;
  const picked = useMemo(() => filtered.filter((p) => selected.has(p.id)), [filtered, selected]);

  const toggleOne = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Todos los de una etapa: los marca, o los desmarca si ya estaban todos marcados.
  const toggleColumn = (items) =>
    setSelected((prev) => {
      const next = new Set(prev);
      const all = items.every((p) => next.has(p.id));
      items.forEach((p) => (all ? next.delete(p.id) : next.add(p.id)));
      return next;
    });

  const toggleSelecting = () => {
    setSelecting((on) => !on);
    setSelected(new Set());
    setBulkOpen(false);
    setBulkMessage("");
  };

  // Aplica la acción a los elegidos, uno por uno (ver applyBulk), y avisa qué pasó.
  const runBulk = async (kind, value) => {
    if (picked.length === 0) return;
    const lostReason = kind === "stage" && value === "perdido" ? await askLostReason(t) : undefined;
    if (lostReason === null) return;
    setBulkBusy(true);
    setBulkMessage("");
    try {
      const { updated, skipped, failed } = await applyBulk(db, picked, kind, value, { lostReason });
      if (updated.length > 0) {
        const byId = new Map(updated.map((r) => [r.id, r]));
        setProspects((prev) => prev.map((p) => byId.get(p.id) ?? p));
        // En el teléfono las tarjetas se van a la pestaña de su nueva etapa: se sigue viendo.
        if (kind === "stage") setActiveStage(value);
      }
      const parts = [];
      if (updated.length > 0) parts.push(t("bulkActions.done", { count: updated.length }));
      else if (failed === 0) parts.push(t("prospects.bulk.nothing"));
      if (skipped > 0 && updated.length > 0) parts.push(t("prospects.bulk.skipped", { count: skipped }));
      if (failed > 0) parts.push(t("bulkActions.someFailed"));
      setBulkMessage(parts.join(" "));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const created = await db.addProspects(importable.map(visitToProspectFields));
      setProspects((prev) => [...created, ...prev]);
    } catch (err) {
      notify(err.message || t("prospects.importError"));
    } finally {
      setImporting(false);
    }
  };

  // 325: en teléfono, lo de menor uso (pegar/importar y exportar) va tras un «⋯» para que la lista quede a la vista.
  const narrow = useMediaQuery("(max-width: 640px)");
  const activeFilterCount = [advisorFilter, overdueOnly, unattendedOnly, forgottenOnly, hotOnly, soonOnly, sequenceOnly, sortBy !== "recent", sourceFilter, operationFilter, sinceDays, showOld].filter(Boolean).length;
  const secondary = (
    <>
    <button type="button" className="btn btn-outline" onClick={() => setPasteOpen(true)}>
      {t("prospectImport.open")}
    </button>
    {canImport && importable.length > 0 && (
      <button type="button" className="btn btn-outline" onClick={handleImport} disabled={importing}>
        {importing ? <span className="spinner" /> : null}
        {t("prospects.import", { count: importable.length })}
      </button>
    )}
    <button type="button" className="btn btn-outline" onClick={() => handleExport("csv")} disabled={filtered.length === 0} title={filtered.length === 0 ? t("common.exportCsvEmpty") : undefined}>
      {t("common.exportCsv")}
    </button>
    <button type="button" className="btn btn-outline" onClick={() => handleExport("xlsx")} disabled={filtered.length === 0} title={filtered.length === 0 ? t("common.exportCsvEmpty") : undefined}>
      {t("common.exportXlsx")}
    </button>
    </>
  );

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("prospects.title")}</h1>
          <p className="form-hint">{t("prospects.subtitle")}</p>
        </div>
        <div className="admin-header__actions">
          <Link to="/admin/prospectos/nuevo" className="btn btn-primary">
            {t("prospects.new")}
          </Link>
          {wide && (
            <button type="button" className={`btn btn-outline${splitActive ? " is-active" : ""}`} onClick={toggleSplit} aria-pressed={splitActive}>
              {splitActive ? t("prospects.split.off") : t("prospects.split.on")}
            </button>
          )}
          <button type="button" className={`btn btn-outline${selecting ? " is-active" : ""}`} onClick={toggleSelecting} aria-pressed={selecting} disabled={splitActive}>
            {selecting ? t("prospects.bulk.exit") : t("prospects.bulk.select")}
          </button>
          {narrow ? <RowMore label={`⋯ ${t("common.more")}`}>{secondary}</RowMore> : secondary}
        </div>
      </div>

      <SavedViews
        list="prospectos"
        schema={PROSPECT_VIEW_SCHEMA}
        defaults={{ sortBy: "recent" }}
        current={{ query, advisorFilter, overdueOnly, unattendedOnly, forgottenOnly, hotOnly, soonOnly, sequenceOnly, sortBy, sourceFilter, operationFilter, sinceDays, showOld }}
        onApply={(f) => {
          setQuery(f.query ?? "");
          setAdvisorFilter(seesAll ? f.advisorFilter ?? "" : "");
          setOverdueOnly(Boolean(f.overdueOnly));
          setUnattendedOnly(Boolean(f.unattendedOnly));
          setForgottenOnly(Boolean(f.forgottenOnly));
          setHotOnly(Boolean(f.hotOnly));
          setSoonOnly(Boolean(f.soonOnly));
          setSequenceOnly(Boolean(f.sequenceOnly));
          setSortBy(f.sortBy === "temperature" ? "temperature" : "recent");
          setSourceFilter(f.sourceFilter ?? "");
          setOperationFilter(f.operationFilter ?? "");
          setSinceDays(f.sinceDays ?? "");
          setShowOld(Boolean(f.showOld));
        }}
      />

      <div className={`prospect-filters${filtersOpen ? " is-open" : ""}`}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("prospects.searchPlaceholder")}
          aria-label={t("prospects.searchPlaceholder")}
        />
        <button type="button" className="btn btn-outline prospect-filters__toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((v) => !v)}>
          {t("properties.filters")}
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
        </button>
        <div className="prospect-filters__more">
        {seesAll && (
          <select value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)} aria-label={t("prospects.form.advisor")}>
            <option value="">{t("prospects.allAdvisors")}</option>
            <option value={NO_ADVISOR}>{t("prospects.noAdvisor")}</option>
            {advisors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        <label className="prospect-filters__check">
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
          {t("prospects.overdueOnly")} <span className="prospect-filters__count">{quickCounts.overdue}</span>
        </label>
        <label className="prospect-filters__check">
          <input type="checkbox" checked={unattendedOnly} onChange={(e) => setUnattendedOnly(e.target.checked)} />
          {t("prospects.unattendedOnly")} <span className="prospect-filters__count">{quickCounts.unattended}</span>
        </label>
        <label className="prospect-filters__check">
          <input type="checkbox" checked={forgottenOnly} onChange={(e) => setForgottenOnly(e.target.checked)} />
          {t("prospects.forgottenOnly")} <span className="prospect-filters__count">{quickCounts.forgotten}</span>
        </label>
        <label className="prospect-filters__check">
          <input type="checkbox" checked={hotOnly} onChange={(e) => setHotOnly(e.target.checked)} />
          {t("prospectScore.hotOnly")} <span className="prospect-filters__count">{quickCounts.hot}</span>
        </label>
        <label className="prospect-filters__check">
          <input type="checkbox" checked={soonOnly} onChange={(e) => setSoonOnly(e.target.checked)} />
          {t("prospects.profile.soonOnly")} <span className="prospect-filters__count">{quickCounts.soon}</span>
        </label>
        <label className="prospect-filters__check">
          <input type="checkbox" checked={sequenceOnly} onChange={(e) => setSequenceOnly(e.target.checked)} />
          {t("sequence.dueOnly")} <span className="prospect-filters__count">{quickCounts.sequence}</span>
        </label>
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} aria-label={t("prospects.filters.source")}>
          <option value="">{t("prospects.filters.allSources")}</option>
          {PROSPECT_SOURCES.map((s) => (
            <option key={s} value={s}>{t(`prospects.sources.${s}`)}</option>
          ))}
        </select>
        <select value={operationFilter} onChange={(e) => setOperationFilter(e.target.value)} aria-label={t("properties.operationType")}>
          <option value="">{t("prospects.filters.anyOperation")}</option>
          <option value="venta">{t("prospects.filters.buys")}</option>
          <option value="renta">{t("prospects.filters.rents")}</option>
        </select>
        <select value={sinceDays} onChange={(e) => setSinceDays(e.target.value)} aria-label={t("prospects.filters.since")}>
          <option value="">{t("prospects.filters.anyDate")}</option>
          {[7, 30, 90].map((d) => (
            <option key={d} value={String(d)}>{t("prospects.filters.lastDays", { count: d })}</option>
          ))}
        </select>
        {oldCount > 0 && (
          <label className="prospect-filters__check">
            <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} />
            {t("prospects.filters.showOld", { count: oldCount })}
          </label>
        )}
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label={t("prospectScore.sortLabel")}>
          <option value="recent">{t("prospectScore.sortRecent")}</option>
          <option value="temperature">{t("prospectScore.sortTemperature")}</option>
        </select>
        </div>
      </div>
      {!splitActive && <p className="form-hint prospect-board-hint">{t("prospects.dragHint")}</p>}

      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      {loading ? (
        <p className="form-hint">…</p>
      ) : (
        <>
          {splitActive ? (
            <div className="prospect-split">
              <ul className="prospect-split__list" aria-label={t("prospects.split.list")}>
                {ordered.length === 0 && <li className="form-hint">{t("prospects.split.noResults")}</li>}
                {ordered.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={`prospect-row prospect-row--${p.stage}${p.id === selectedProspect?.id ? " is-selected" : ""}`}
                      aria-pressed={p.id === selectedProspect?.id}
                      onClick={() => setPickedId(p.id)}
                      data-prospect={p.id}
                    >
                      <span className="prospect-row__name">{p.name}</span>
                      <span className="prospect-chip">{t(`prospects.stages.${p.stage}`)}</span>
                      <span className="prospect-row__chips">
                        <UnattendedChip prospect={p} />
                        <FollowChip prospect={p} />
                      </span>
                      {seesAll && advisorName(p.advisor_id) && <span className="form-hint prospect-row__advisor">{advisorName(p.advisor_id)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="prospect-split__detail">
                {selectedProspect ? (
                  <>
                    <ProspectProfile
                      key={selectedProspect.id}
                      prospect={selectedProspect}
                      properties={properties}
                      advisors={advisors}
                      onUpdated={(updated) => {
                        setProspects((prev) => (prev || []).map((x) => (x.id === updated.id ? updated : x)));
                        setSplitKey((k) => k + 1);
                      }}
                    />
                    <ProspectTimeline prospect={selectedProspect} properties={properties} refreshKey={splitKey} />
                    <p>
                      <Link to={`/admin/prospectos/${selectedProspect.id}`}>{t("prospects.split.openFull")}</Link>
                    </p>
                  </>
                ) : (
                  <p className="card prospect-split__empty">{t("prospects.split.empty")}</p>
                )}
              </div>
            </div>
          ) : (
            <>
          {/* Solo en el teléfono: una etapa a la vez en vez de seis columnas apiladas. */}
          <div className="prospect-tabs" role="group" aria-label={t("prospects.tabs.label")}>
            {PROSPECT_STAGES.map((stage) => (
              <button
                key={stage}
                type="button"
                className={`prospect-tabs__tab prospect-tabs__tab--${stage}${stage === activeStage ? " is-active" : ""}`}
                aria-pressed={stage === activeStage}
                onClick={() => setActiveStage(stage)}
              >
                {t(`prospects.stages.${stage}`)}
                <span className="prospect-tabs__count">{filtered.filter((p) => p.stage === stage).length}</span>
              </button>
            ))}
          </div>

          <div className="prospect-board" tabIndex={0} role="region" aria-label={t("prospects.boardLabel")}>
            {PROSPECT_STAGES.map((stage) => {
              const inStage = filtered.filter((p) => p.stage === stage);
              const items = sortBy === "temperature" ? sortByScore(inStage, (p) => scores.get(p.id)) : inStage;
              return (
                <section
                  key={stage}
                  className={`prospect-col prospect-col--${stage}${stage === activeStage ? " is-active" : ""}${dragId && dropStage === stage ? " is-drop-target" : ""}`}
                  aria-label={t(`prospects.stages.${stage}`)}
                  onDragOver={(e) => {
                    if (!dragId) return;
                    e.preventDefault();
                    if (dropStage !== stage) setDropStage(stage);
                  }}
                  onDragLeave={(e) => {
                    // Solo cuando el cursor sale de la columna, no al pasar sobre sus tarjetas.
                    if (!e.currentTarget.contains(e.relatedTarget)) setDropStage((current) => (current === stage ? null : current));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(stage);
                  }}
                >
                  <h2 className="prospect-col__title">
                    {t(`prospects.stages.${stage}`)}
                    <span className="prospect-col__count">{items.length}</span>
                  </h2>
                  {items.length === 0 && <p className="form-hint prospect-col__empty">{t("prospects.emptyColumn")}</p>}
                  {selecting && items.length > 0 && (
                    <label className="prospect-col__select-all">
                      <input type="checkbox" checked={items.every((p) => selected.has(p.id))} onChange={() => toggleColumn(items)} />
                      {t("prospects.bulk.selectAll", { count: items.length })}
                    </label>
                  )}
                  {items.map((p) => (
                    <ProspectCard
                      key={p.id}
                      prospect={p}
                      seesAll={seesAll}
                      advisorName={advisorName(p.advisor_id)}
                      propertyTitle={propertyTitle(p.property_id)}
                      matches={matchesByProspect.get(p.id) || []}
                      history={history}
                      busy={busyId === p.id}
                      canClients={hasSection("clientes")}
                      canAgenda={hasSection("agenda")}
                      contact={contact}
                      onStage={changeStage}
                      onConvert={handleConvert}
                      onDelete={handleDelete}
                      onPostsaleDone={markPostsaleDone}
                      selectable={selecting}
                      selected={selected.has(p.id)}
                      onToggleSelect={toggleOne}
                      selections={selectionsQ.data}
                      score={scores.get(p.id)}
                      sequence={sequences.get(p.id)}
                      onDragStart={(id) => setDragId(id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setDropStage(null);
                      }}
                      dragging={dragId === p.id}
                    />
                  ))}
                </section>
              );
            })}
          </div>
            </>
          )}

          {selecting && (
            <div className="prospect-bulk" role="region" aria-label={t("prospects.bulk.label")}>
              {picked.length > 0 && bulkOpen && (
                <div className="prospect-bulk__panel card">
                  <div className="prospect-bulk__group">
                    <span className="prospect-bulk__label">{t("prospects.bulk.stageLabel")}</span>
                    <div className="prospect-bulk__row">
                      <select value={bulkStage} onChange={(e) => setBulkStage(e.target.value)} disabled={bulkBusy} aria-label={t("prospects.bulk.stageLabel")}>
                        <option value="">{t("prospects.bulk.choose")}</option>
                        {PROSPECT_STAGES.map((stage) => (
                          <option key={stage} value={stage}>
                            {t(`prospects.stages.${stage}`)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        aria-label={`${t("bulkActions.applyStatus")}: ${t("prospects.bulk.stageLabel")}`}
                        onClick={() => runBulk("stage", bulkStage)}
                        disabled={bulkBusy || !bulkStage}
                      >
                        {t("bulkActions.applyStatus")}
                      </button>
                    </div>
                  </div>

                  <div className="prospect-bulk__group">
                    <span className="prospect-bulk__label">{t("prospects.bulk.followupLabel")}</span>
                    <div className="prospect-bulk__row">
                      {FOLLOWUP_OPTIONS.map((option) => (
                        <button key={option.key} type="button" className="btn btn-outline btn-sm" onClick={() => runBulk("followup", followupDate(option.days))} disabled={bulkBusy}>
                          {t(`prospects.followupOptions.${option.key}`)}
                        </button>
                      ))}
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => runBulk("followup", followupDate(null))} disabled={bulkBusy}>
                        {t("prospects.noFollowup")}
                      </button>
                    </div>
                  </div>

                  {seesAll && (
                    <div className="prospect-bulk__group">
                      <span className="prospect-bulk__label">{t("prospects.bulk.advisorLabel")}</span>
                      <div className="prospect-bulk__row">
                        <select value={bulkAdvisor} onChange={(e) => setBulkAdvisor(e.target.value)} disabled={bulkBusy} aria-label={t("prospects.bulk.advisorLabel")}>
                          <option value="">{t("prospects.bulk.choose")}</option>
                          {advisors
                            .filter((a) => a.active !== false)
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          aria-label={`${t("bulkActions.applyStatus")}: ${t("prospects.bulk.advisorLabel")}`}
                          onClick={() => runBulk("advisor", bulkAdvisor)}
                          disabled={bulkBusy || !bulkAdvisor}
                        >
                          {t("bulkActions.applyStatus")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {bulkMessage && (
                <p className="prospect-bulk__message card" role="status">
                  {bulkMessage}
                </p>
              )}
              <div className="prospect-bulk__bar card">
                <span className="prospect-bulk__count">{picked.length > 0 ? t("bulkActions.selectedCount", { count: picked.length }) : t("prospects.bulk.hint")}</span>
                {picked.length > 0 && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" aria-expanded={bulkOpen} onClick={() => setBulkOpen((open) => !open)}>
                      {t("prospects.bulk.actions")} {bulkOpen ? "▾" : "▴"}
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelected(new Set())} disabled={bulkBusy}>
                      {t("bulkActions.clearSelection")}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
      {pasteOpen && (
        <ProspectImportModal
          onClose={() => setPasteOpen(false)}
          onImported={(created) => {
            setProspects((prev) => [...created, ...(prev || [])]);
            setActiveStage("nuevo"); // en el teléfono el tablero va a donde quedaron los recién importados
          }}
        />
      )}
    </div>
  );
}
