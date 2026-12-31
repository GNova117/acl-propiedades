import { dateLocale } from "../../lib/dateLocale";
import ResponsiveImg from "../../components/ResponsiveImg";
import { staleListingDays } from "../../lib/photoFreshness";
import { advisorNames, advisorSummary } from "../../lib/propertyAdvisorLine";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN, formatArea, propertyTypeLabel, daysSince } from "../../lib/format";
import { inNegotiation, negotiationByProperty } from "../../lib/negotiation";
import { downloadFichaTecnicaPdf } from "../../lib/propertyFichaPdf";
import { exportToCsv } from "../../lib/csvExport";
import { useAuth } from "../../context/useAuth.js";
import { stripAccents } from "../../lib/propertySearch";
import { completenessItemKey } from "../../lib/propertyCompleteness";
import { saveListQuery } from "../../lib/listQuery";
import SocialPostModal from "../../components/SocialPostModal";
import OwnerMessageModal from "../../components/OwnerMessageModal";
import PropertyProspectsModal from "../../components/PropertyProspectsModal";
import PropertyOffersModal from "../../components/PropertyOffersModal";
import PropertyContractModal from "../../components/PropertyContractModal";
import SavedViews from "../../components/SavedViews";
import SortableTh from "../../components/SortableTh";
import ColumnPicker from "../../components/ColumnPicker";
import { loadHiddenColumns, nextSort, saveHiddenColumns, sortRows, toggleColumn } from "../../lib/tableTools";
import { contractState } from "../../lib/contracts";
import { buildActivityIndex, stalledInfo, STALL_DAY_OPTIONS } from "../../lib/stalledProperties";
import SendPropertyModal from "../../components/SendPropertyModal";
import SelectionBuilder from "../../components/SelectionBuilder";
import PropertyQrModal from "../../components/PropertyQrModal";
import { matchingProspects } from "../../lib/prospectMatch";
import { isOpenStage } from "../../lib/prospects";
import BulkActionsBar from "../../components/BulkActionsBar";
import { propertyCompleteness } from "../../lib/propertyCompleteness";
import { bulkAdvisorIds, bulkPriceValue } from "../../lib/bulkProperties";
import AdminFilters from "../../components/AdminFilters";
import RowMore from "../../components/RowMore";
import { useMediaQuery } from "../../lib/useMediaQuery";
import { effectiveOnlyMine, loadOnlyMine, saveOnlyMine } from "../../lib/onlyMinePreference";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify, promptDialog } from "../../lib/toast";
import { normalizeOperation, operationLabel } from "../../lib/operationType";
import ZoneSelect from "../../components/ZoneSelect";
import MoneyInput from "../../components/MoneyInput";

// updateProperty espera el registro casi completo (no hace un merge parcial
// en el servidor) y, en particular, pisa fotos/videos/360° a [] si no se le
// pasan explícitos — así que un cambio en lote de un solo campo (estatus,
// activo) tiene que ir con todo lo demás de la propiedad, incluyendo los
// tres arreglos de medios ya existentes, para no perderlos.
const PropertyMap = lazy(() => import("../../components/PropertyMap"));
const NONE = [];

function mediaPreservingPatch(property, patch) {
  return {
    ...property,
    ...patch,
    imageFiles: [],
    existingImages: property.images || [],
    videoFiles: [],
    existingVideos: property.videos || [],
    tour360Files: [],
    existingTour360Images: property.tour_360_images || [],
  };
}

// `fixedType`: apartado de un solo tipo (Naves Industriales) — la lista solo
// muestra propiedades de ese tipo y "Nueva" cae directo en ese tipo.
// `excludeTypes`: apartado general "Propiedades" — oculta los tipos que ya
// tienen su propio apartado, mismo criterio que la parte pública del sitio.
// Lo que guarda una vista de Propiedades (lib/savedViews.js).
const PROPERTY_VIEW_SCHEMA = { search: "string", zoneFilter: "string", operationFilter: "string", statusFilter: "string", minPrice: "string", maxPrice: "string", onlyIncomplete: "boolean", stallDays: "number", typeFilter: "string", advisorFilter: "string", activeFilter: "string", noPhotos: "boolean" };
const PAGE_SIZE = 50;

// Columnas de la tabla que se pueden ocultar (las demás —selección, foto, título y acciones— siempre se ven) y cómo se ordena
// cada una (lib/tableTools.js).
const HIDEABLE = ["code", "type", "zone", "price", "area", "status", "active"];
const SORT_BY = {
  code: (p) => p.code,
  title: (p) => p.title,
  type: (p) => p.type,
  zone: (p) => p.zone,
  price: (p) => (p.price == null ? null : Number(p.price)),
  area: (p) => (p.area_m2 == null ? null : Number(p.area_m2)),
  status: (p) => p.status,
  active: (p) => Boolean(p.active),
  published: (p) => p.created_at,
};

export default function AdminProperties({
  fixedType,
  excludeTypes = [],
  titleKey = "admin.properties",
  newLabelKey = "admin.newProperty",
  basePath = "/admin/propiedades",
}) {
  const { t } = useTranslation();
  const { hasSection, advisorId, readOnly } = useAuth();
  const [busyFichaId, setBusyFichaId] = useState(null);
  const [socialProperty, setSocialProperty] = useState(null);
  const [ownerProperty, setOwnerProperty] = useState(null); // 460: mensaje para avisar al dueño del estatus
  const [matchProperty, setMatchProperty] = useState(null);
  const [offersProperty, setOffersProperty] = useState(null);
  const [contractProperty, setContractProperty] = useState(null);
  const [stallDays, setStallDays] = useState(0); // 0 = sin filtro
  const tableKey = `propiedades:${basePath}`;
  const [hiddenCols, setHiddenCols] = useState(() => loadHiddenColumns(`propiedades:${basePath}`, HIDEABLE));
  const col = (key) => ({ "data-col": key, hidden: hiddenCols.has(key) || undefined });
  const changeColumns = (next) => {
    setHiddenCols(next);
    saveHiddenColumns(tableKey, next);
  };
  const [sendProperty, setSendProperty] = useState(null);
  const [buildingSelection, setBuildingSelection] = useState(false);
  const [qrProperty, setQrProperty] = useState(null);
  // 936: los filtros viven en la dirección, así no se pierden al entrar a una propiedad y volver.
  const [urlParams, setUrlParams] = useSearchParams();
  const [search, setSearch] = useState(() => urlParams.get("q") || "");
  const [zoneFilter, setZoneFilter] = useState(() => urlParams.get("zona") || "");
  const [operationFilter, setOperationFilter] = useState(() => urlParams.get("operacion") || "");
  const [typeFilter, setTypeFilter] = useState(() => urlParams.get("tipo") || "");
  const [advisorFilter, setAdvisorFilter] = useState(() => urlParams.get("asesor") || "");
  const [activeFilter, setActiveFilter] = useState(() => urlParams.get("activa") || "");
  const [noPhotos, setNoPhotos] = useState(() => urlParams.get("sinfotos") === "1");
  const [page, setPage] = useState(() => Math.max(0, Number(urlParams.get("pagina") || 1) - 1) || 0);
  const [sort, setSort] = useState(() => (urlParams.get("orden") === "antiguas" ? { key: "published", dir: "asc" } : null));
  // 425: Mi día enlaza aquí con ?estatus=negociacion (o cualquier estatus válido).
  const [statusFilter, setStatusFilter] = useState(() => (["disponible", "apartada", "vendida", "rentada", "negociacion"].includes(urlParams.get("estatus")) ? urlParams.get("estatus") : ""));
  const [minPrice, setMinPrice] = useState(() => urlParams.get("min") || "");
  const [maxPrice, setMaxPrice] = useState(() => urlParams.get("max") || "");
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null); // 944: { done, total }
  const [bulkFailed, setBulkFailed] = useState([]);
  const [bulkStatus, setBulkStatus] = useState("disponible");
  // Mi día («Día libre») enlaza aquí con ?filtro=incompletas&estatus=disponible&mias=1.
  const [onlyIncomplete, setOnlyIncomplete] = useState(() => urlParams.get("filtro") === "incompletas");
  const [showMap, setShowMap] = useState(false); // 427: inventario en el mapa
  // 461: solo las propiedades asignadas a quien tiene la sesión. Un asesor con propiedades asignadas la ve encendida de
  // entrada (lo suyo primero); lo que elija se recuerda en este dispositivo (ver lib/onlyMinePreference.js).
  // ?mias=1 (desde Mi día) la enciende solo esta vez, sin cambiar lo que el asesor dejó elegido.
  const [onlyMinePref, setOnlyMinePref] = useState(() => (urlParams.get("mias") === "1" && advisorId ? true : loadOnlyMine(advisorId)));
  const narrow = useMediaQuery("(max-width: 640px)");
  const [priceMode, setPriceMode] = useState("percentDown");
  const [priceAmount, setPriceAmount] = useState("");
  const [bulkAdvisor, setBulkAdvisor] = useState("");

  // Las listas salen del caché (ver dataCache.js): si ya se pidieron en otra pantalla, esta se pinta
  // al instante y se actualiza al llegar lo nuevo. Los prospectos solo se piden a quien tiene el apartado
  // (RLS: un asesor recibe solo los suyos).
  const propertiesQ = useQuery(queries.properties);
  const ownersQ = useQuery(queries.propertyOwners); // 935: buscar también por dueño
  const remodelQ = useQuery(queries.remodelProjects);
  const zonesQ = useQuery(queries.zones);
  const advisorsQ = useQuery(queries.advisors);
  const prospectsQ = useQuery(queries.prospects, { enabled: hasSection("prospectos") });
  const contractsQ = useQuery(queries.propertyContracts);
  const openOffersQ = useQuery(queries.openOffers); // 425
  // «Sin movimiento» solo se calcula con TODOS los datos (la oficina con esos apartados): un asesor solo ve lo suyo y
  // una propiedad parecería estancada sin estarlo.
  const canJudgeStalled = advisorId == null && hasSection("prospectos") && hasSection("agenda") && hasSection("visitas");
  const visitsQ = useQuery(queries.visits, { enabled: canJudgeStalled });
  const citasQ = useQuery(queries.citas, { enabled: canJudgeStalled });
  const remodelProjects = remodelQ.data ?? NONE;
  const zones = zonesQ.data ?? NONE;
  const advisors = advisorsQ.data ?? NONE;
  const prospects = prospectsQ.data ?? NONE;
  const loading = propertiesQ.loading;
  const properties = useMemo(() => {
    const all = propertiesQ.data ?? NONE;
    return fixedType ? all.filter((p) => p.type === fixedType) : all.filter((p) => !excludeTypes.includes(p.type));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertiesQ.data, fixedType]);
  // Tras cambiar una propiedad se vuelve a pedir la lista de propiedades.
  const load = () => {
    openOffersQ.reload().catch(() => {});
    return propertiesQ.reload().catch(() => {});
  };

  // A qué prospectos abiertos les encaja cada propiedad disponible.
  const prospectsByProperty = useMemo(() => new Map(properties.map((p) => [p.id, matchingProspects(p, prospects)])), [properties, prospects]);

  // Destinatarios posibles del botón "Enviar": prospectos abiertos, los más recientes primero.
  const openProspects = useMemo(
    () => prospects.filter((p) => isOpenStage(p.stage)).sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || ""))),
    [prospects]
  );

  // Qué tan completa está cada ficha y qué le falta (lib/propertyCompleteness.js).
  const negotiation = useMemo(() => negotiationByProperty(openOffersQ.data ?? NONE), [openOffersQ.data]); // 425
  const contracts = useMemo(() => new Map((contractsQ.data ?? NONE).map((c) => [c.property_id, c])), [contractsQ.data]);
  const activityIndex = useMemo(
    () => (canJudgeStalled ? buildActivityIndex({ visits: visitsQ.data ?? NONE, citas: citasQ.data ?? NONE, prospects }) : null),
    [canJudgeStalled, visitsQ.data, citasQ.data, prospects]
  );
  const stalled = useMemo(
    () => new Map(properties.map((p) => [p.id, activityIndex ? stalledInfo(p, activityIndex, { days: stallDays || 30 }) : null])),
    [properties, activityIndex, stallDays]
  );
  const completeness = useMemo(() => new Map(properties.map((p) => [p.id, propertyCompleteness(p)])), [properties]);
  const ownCount = useMemo(() => (advisorId ? properties.filter((p) => (p.advisor_ids || []).includes(advisorId)).length : 0), [properties, advisorId]);
  const onlyMine = effectiveOnlyMine({ advisorId, pref: onlyMinePref, ownCount });
  const setOnlyMine = (value) => {
    setOnlyMinePref(value);
    saveOnlyMine(advisorId, value);
  };

  const visibleProperties = useMemo(() => {
    const term = stripAccents(search.trim());
    const owners = ownersQ.data || {};
    const names = new Map(advisors.map((a) => [a.id, a.name]));
    const matching = properties.filter((p) => {
      if (onlyIncomplete && completeness.get(p.id)?.complete) return false;
      if (onlyMine && !(p.advisor_ids || []).includes(advisorId)) return false;
      if (stallDays && !stalled.get(p.id)?.stalled) return false;
      if (term) {
        const text = [p.title, p.code, p.address, p.zone, owners[p.id], ...(p.advisor_ids || []).map((id) => names.get(id))];
        if (!stripAccents(text.filter(Boolean).join(" \n ")).includes(term)) return false;
      }
      if (typeFilter && p.type !== typeFilter) return false;
      if (advisorFilter && (advisorFilter === "ninguno" ? (p.advisor_ids || []).length > 0 : !(p.advisor_ids || []).includes(advisorFilter))) return false;
      if (activeFilter && (activeFilter === "si") !== Boolean(p.active)) return false;
      if (noPhotos && (p.images?.length || p.main_image)) return false;
      if (zoneFilter && p.zone !== zoneFilter) return false;
      if (operationFilter && normalizeOperation(p.operation_type) !== operationFilter) return false;
      if (statusFilter === "negociacion" ? !inNegotiation(p, negotiation) : statusFilter && (p.status ?? "disponible") !== statusFilter) return false;
      if (minPrice && Number(p.price) < Number(minPrice)) return false;
      if (maxPrice && Number(p.price) > Number(maxPrice)) return false;
      return true;
    });
    return sortRows(matching, sort, SORT_BY);
  }, [properties, completeness, onlyIncomplete, onlyMine, advisorId, stallDays, stalled, search, zoneFilter, operationFilter, statusFilter, negotiation, minPrice, maxPrice, sort, typeFilter, advisorFilter, activeFilter, noPhotos, advisors, ownersQ.data]);

  useEffect(() => {
    setUrlParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        const values = { q: search, zona: zoneFilter, operacion: operationFilter, estatus: statusFilter, tipo: typeFilter, asesor: advisorFilter, activa: activeFilter, min: minPrice, max: maxPrice, sinfotos: noPhotos ? "1" : "", filtro: onlyIncomplete ? "incompletas" : "", pagina: page > 0 ? String(page + 1) : "" };
        for (const [key, value] of Object.entries(values)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        saveListQuery(basePath, next.toString());
        return next;
      },
      { replace: true }
    );
  }, [search, zoneFilter, operationFilter, statusFilter, typeFilter, advisorFilter, activeFilter, minPrice, maxPrice, noPhotos, onlyIncomplete, page, setUrlParams, basePath]);

  // 938: de 50 en 50.
  const pageCount = Math.max(1, Math.ceil(visibleProperties.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageProperties = visibleProperties.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  // 454: «eliminar» manda a la papelera (se puede restaurar); el borrado para siempre vive en la papelera.
  const handleDelete = async (id) => {
    // 966: el motivo es opcional; cancelar no borra nada.
    const reason = await promptDialog(t("propertyTrash.toTrashConfirm"), { placeholder: t("propertyTrash.reasonPlaceholder") });
    if (reason === null) return;
    await db.trashProperty(id);
    if (reason.trim()) await db.setPropertyTrashNote(id, reason.trim()).catch(() => notify(t("common.saveError")));
    load();
  };

  // 455 y 412: fijar entre las destacadas del inicio, archivar o sacar del archivo.
  const handleFeature = async (property) => {
    try {
      await db.setPropertyFeatured(property.id, !property.featured_at);
      load();
    } catch (error) {
      notify(error.message || t("common.saveError"));
    }
  };
  const handleArchive = async (property) => {
    try {
      await (property.archived_at ? db.restoreProperty(property.id) : db.archiveProperty(property.id));
      load();
    } catch (error) {
      notify(error.message || t("common.saveError"));
    }
  };

  const toggleActive = async (property) => {
    // 962: una copia o una ficha sin fotos no se publica sin avisar.
    const copy = /\(copia\)/i.test(property.title || "");
    const noPhotosYet = !property.images?.length && !property.main_image;
    if (!property.active && (copy || noPhotosYet) && !(await confirmDialog(t(copy ? "properties.activateCopy" : "properties.activateNoPhotos")))) return;
    try {
      await db.setPropertyActive(property.id, !property.active);
    } catch (error) {
      notify(error.message || t("common.saveError"));
    }
    load();
  };

  const toggleOne = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected = visibleProperties.length > 0 && visibleProperties.every((p) => selected.has(p.id));

  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      visibleProperties.forEach((p) => (allVisibleSelected ? next.delete(p.id) : next.add(p.id)));
      return next;
    });
  };

  const selectedProperties = useMemo(() => properties.filter((p) => selected.has(p.id)), [properties, selected]);

  // Una por una, NO en paralelo: en modo demo (localStorage) updateProperty
  // lee el arreglo completo, lo modifica en memoria y lo vuelve a escribir
  // completo — dos llamadas a la vez (p. ej. Promise.all) se pisan entre sí
  // y la última en guardar revierte el cambio de la otra en silencio.
  const runBulk = async (fn, list = selectedProperties, undo = null) => {
    setBulkBusy(true);
    setBulkFailed([]);
    const done = [];
    const failed = [];
    try {
      for (const [index, property] of list.entries()) {
        setBulkProgress({ done: index + 1, total: list.length });
        try {
          await fn(property);
          done.push(property);
        } catch {
          failed.push(property.title || property.code);
        }
      }
      setBulkFailed(failed);
      if (failed.length) notify(t("bulkActions.someFailed"));
      if (done.length > 0) {
        // 945: cambiar estatus o activar/desactivar en lote se puede deshacer.
        const action = undo && { label: t("common.undo"), onClick: () => runBulk(undo, done) };
        notify(t("bulkActions.done", { count: done.length }), action ? { action, duration: 15000 } : undefined);
      }
      setSelected(new Set());
      load();
    } finally {
      setBulkBusy(false);
      setBulkProgress(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    const reason = await promptDialog(t("propertyTrash.bulkToTrashConfirm", { count: selected.size }), { placeholder: t("propertyTrash.reasonPlaceholder") });
    if (reason === null) return;
    runBulk(async (property) => {
      await db.trashProperty(property.id);
      if (reason.trim()) await db.setPropertyTrashNote(property.id, reason.trim()).catch(() => {});
    });
  };

  const handleBulkActive = (active) =>
    runBulk((property) => db.setPropertyActive(property.id, active), selectedProperties, (property) => db.setPropertyActive(property.id, Boolean(property.active)));

  const handleBulkStatus = async () => {
    const becameSold = bulkStatus === "vendida" ? selectedProperties.filter((p) => p.status !== "vendida").length : 0;
    await runBulk(
      (property) => db.updateProperty(property.id, mediaPreservingPatch(property, { status: bulkStatus })),
      selectedProperties,
      (property) => db.updateProperty(property.id, mediaPreservingPatch(property, { status: property.status ?? "disponible" }))
    );
    // 459: en lote no se piden los datos uno por uno; se avisa que quedaron pendientes de registrar en Reportes.
    if (becameSold > 0 && hasSection("reportes")) notify(t("saleData.bulkPending", { count: becameSold }));
  };

  // Cambio de precio en lote: se calcula el nuevo precio de cada una, se muestra un ejemplo y se pide confirmar.
  // Las que no se pueden calcular (sin precio, o el cambio no lo mueve) se omiten y se avisa.
  const handleBulkPrice = async () => {
    const plan = selectedProperties.map((property) => ({ property, ...bulkPriceValue(priceMode, priceAmount, property.price) }));
    const ready = plan.filter((e) => e.price != null);
    if (ready.length === 0) {
      notify(t(`bulkProperties.errors.${plan[0]?.error || "amount"}`));
      return;
    }
    const sample = ready[0];
    const skipped = plan.length - ready.length;
    const message = [
      t("bulkProperties.confirmPrice", { count: ready.length, title: sample.property.title, from: formatMXN(sample.property.price), to: formatMXN(sample.price) }),
      skipped > 0 ? t("bulkProperties.skipped", { count: skipped }) : null,
    ]
      .filter(Boolean)
      .join("\n\n");
    if (!await confirmDialog(message)) return;
    const newPrice = new Map(ready.map((e) => [e.property.id, e.price]));
    runBulk((property) => db.updateProperty(property.id, mediaPreservingPatch(property, { price: newPrice.get(property.id) })), ready.map((e) => e.property));
    setPriceAmount("");
  };

  // Asignar asesor en lote: «agregar» no quita a nadie; «reemplazar» deja solo a ese (se confirma).
  const handleBulkAdvisor = async (mode) => {
    const advisor = advisors.find((a) => a.id === bulkAdvisor);
    if (!advisor) return;
    const targets = selectedProperties.filter((p) => bulkAdvisorIds(mode, p.advisor_ids, advisor.id));
    if (targets.length === 0) {
      notify(t("bulkProperties.nothingToChange"));
      return;
    }
    if (mode === "replace" && !await confirmDialog(t("bulkProperties.confirmReplace", { name: advisor.name, count: targets.length }))) return;
    runBulk((property) => db.updateProperty(property.id, mediaPreservingPatch(property, { advisor_ids: bulkAdvisorIds(mode, property.advisor_ids, advisor.id) })), targets);
  };

  const handleExport = (ext = "csv") => {
    exportToCsv(`${basePath.split("/").pop()}.${ext}`, visibleProperties, [
      { label: t("detail.code"), key: "code" },
      { label: "Título", key: "title" },
      { label: t("properties.type"), value: (p) => propertyTypeLabel(t, p.type) },
      { label: t("properties.operationType"), value: (p) => operationLabel(t, p.operation_type) },
      { label: t("common.status"), value: (p) => t(`propertyStatus.${p.status}`) },
      { label: t("properties.zone"), key: "zone" },
      { label: "Dirección", key: "address" },
      { label: "Precio", key: "price" },
      { label: "Área m²", key: "area_m2" },
      { label: t("properties.bedrooms"), key: "bedrooms" },
      { label: t("properties.bathrooms"), key: "bathrooms" },
      { label: "Estacionamiento", key: "parking" },
      { label: t("common.active"), value: (p) => (p.active ? t("common.active") : t("common.inactive")) },
      { label: t("messages.date"), value: (p) => (p.created_at ? new Date(p.created_at).toLocaleDateString(dateLocale()) : "") },
    ]);
  };

  const handleDownloadFicha = async (property) => {
    setBusyFichaId(property.id);
    try {
      await downloadFichaTecnicaPdf(property, {
        typeLabel: propertyTypeLabel(t, property.type),
        statusLabel: t(`propertyStatus.${property.status}`),
      });
    } catch (err) {
      notify(err.message || "Error al generar la ficha técnica");
    } finally {
      setBusyFichaId(null);
    }
  };

  // En el teléfono la lista va primero: lo de menor uso (mapa, columnas, exportar y papelera) queda tras «⋯ Más», igual
  // que en Prospectos. «Nueva» y «Armar selección» (lo de todos los días del asesor) siguen a la vista.
  const secondaryActions = (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setShowMap((v) => !v)} aria-pressed={showMap} disabled={visibleProperties.length === 0}>
        {showMap ? t("properties.hideMap") : t("properties.showMap")}
      </button>
      <ColumnPicker
        columns={HIDEABLE.map((key) => ({ key, label: { code: t("detail.code"), type: t("properties.type"), zone: t("properties.zone"), price: "Precio", area: t("properties.area"), status: t("common.status"), active: t("common.active") }[key] }))}
        hidden={hiddenCols}
        onToggle={(key) => changeColumns(toggleColumn(hiddenCols, key, HIDEABLE))}
        onReset={() => changeColumns(new Set())}
      />
      <button type="button" className="btn btn-outline" onClick={() => handleExport("csv")} disabled={visibleProperties.length === 0}>
        {t("common.exportCsv")}
      </button>
      <button type="button" className="btn btn-outline" onClick={() => handleExport("xlsx")} disabled={visibleProperties.length === 0}>
        {t("common.exportXlsx")}
      </button>
      <Link to="/admin/propiedades/papelera" className="btn btn-outline">
        {t("propertyTrash.button")}
      </Link>
    </>
  );

  return (
    <div>
      <div className="admin-header">
        <h1>{t(titleKey)}</h1>
        <div className="admin-header__actions">
          <Link to={`${basePath}/nueva`} className="btn btn-primary" data-write-only>
            {t(newLabelKey)}
          </Link>
          <button type="button" className="btn btn-outline" data-write-only onClick={() => setBuildingSelection(true)}>
            {t("selection.list.new")}
          </button>
          {narrow ? <RowMore label={`⋯ ${t("common.more")}`}>{secondaryActions}</RowMore> : secondaryActions}
        </div>
      </div>

      <SavedViews
        list="propiedades"
        schema={PROPERTY_VIEW_SCHEMA}
        defaults={{ stallDays: 0 }}
        current={{ search, zoneFilter, operationFilter, statusFilter, minPrice, maxPrice, onlyIncomplete, stallDays, typeFilter, advisorFilter, activeFilter, noPhotos }}
        onApply={(f) => {
          setSearch(f.search ?? "");
          setZoneFilter(f.zoneFilter ?? "");
          setOperationFilter(f.operationFilter ?? "");
          setStatusFilter(f.statusFilter ?? "");
          setMinPrice(f.minPrice ?? "");
          setMaxPrice(f.maxPrice ?? "");
          setOnlyIncomplete(Boolean(f.onlyIncomplete));
          setTypeFilter(f.typeFilter ?? "");
          setAdvisorFilter(f.advisorFilter ?? "");
          setActiveFilter(f.activeFilter ?? "");
          setNoPhotos(Boolean(f.noPhotos));
          setStallDays(canJudgeStalled && STALL_DAY_OPTIONS.includes(f.stallDays) ? f.stallDays : 0);
        }}
      />
      <AdminFilters
        activeCount={[zoneFilter, operationFilter, statusFilter, minPrice, maxPrice, onlyIncomplete, onlyMine, stallDays, typeFilter, advisorFilter, activeFilter, noPhotos].filter(Boolean).length}
        search={
          <div className="form-field">
            <label htmlFor="ap-search">{t("common.search")}</label>
            <input id="ap-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        }
      >
        <div className="form-field">
          <label htmlFor="ap-zone">{t("properties.zone")}</label>
          <ZoneSelect id="ap-zone" value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} zones={zones} emptyLabel={t("hero.allZones")} />
        </div>
        <div className="form-field">
          <label htmlFor="ap-operation">{t("properties.operationType")}</label>
          <select id="ap-operation" value={operationFilter} onChange={(e) => setOperationFilter(e.target.value)}>
            <option value="">{t("hero.allOperations")}</option>
            <option value="venta">{t("propertyOperation.venta")}</option>
            <option value="renta">{t("propertyOperation.renta")}</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ap-status">{t("common.status")}</label>
          <select id="ap-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t("properties.allStatus")}</option>
            <option value="disponible">{t("propertyStatus.disponible")}</option>
            <option value="apartada">{t("propertyStatus.apartada")}</option>
            <option value="vendida">{t("propertyStatus.vendida")}</option>
            <option value="rentada">{t("propertyStatus.rentada")}</option>
            <option value="negociacion">{t("negotiation.filter")}</option>
          </select>
        </div>
        {!fixedType && (
          <div className="form-field">
            <label htmlFor="ap-type">{t("properties.type")}</label>
            <select id="ap-type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">{t("properties.allTypes")}</option>
              {[...new Set(properties.map((p) => p.type).filter(Boolean))].map((type) => (
                <option key={type} value={type}>{propertyTypeLabel(t, type)}</option>
              ))}
            </select>
          </div>
        )}
        <div className="form-field">
          <label htmlFor="ap-advisor">{t("properties.advisorFilter")}</label>
          <select id="ap-advisor" value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)}>
            <option value="">{t("properties.allAdvisors")}</option>
            <option value="ninguno">{t("properties.noAdvisor")}</option>
            {advisors.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ap-active">{t("properties.publication")}</label>
          <select id="ap-active" value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
            <option value="">{t("properties.allPublication")}</option>
            <option value="si">{t("common.active")}</option>
            <option value="no">{t("common.inactive")}</option>
          </select>
        </div>
        <label className="prospect-filters__check">
          <input type="checkbox" checked={noPhotos} onChange={(e) => setNoPhotos(e.target.checked)} />
          {t("properties.noPhotos")}
        </label>
        <div className="form-field">
          <label htmlFor="ap-min-price">{t("properties.minPrice")}</label>
          <MoneyInput id="ap-min-price" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="ap-max-price">{t("properties.maxPrice")}</label>
          <MoneyInput id="ap-max-price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
        </div>
        {canJudgeStalled && (
          <div className="form-field">
            <label htmlFor="ap-stalled">{t("stalled.filter")}</label>
            <select id="ap-stalled" value={stallDays} onChange={(e) => setStallDays(Number(e.target.value))} title={t("stalled.hint")}>
              <option value={0}>{t("stalled.any")}</option>
              {STALL_DAY_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {t("stalled.days", { count: d })}
                </option>
              ))}
            </select>
          </div>
        )}
        <label className="prospect-filters__check">
          <input type="checkbox" checked={onlyIncomplete} onChange={(e) => setOnlyIncomplete(e.target.checked)} />
          {t("completeness.onlyIncomplete")}
        </label>
        {advisorId && (
          <label className="prospect-filters__check">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
            {t("properties.onlyMine")}
          </label>
        )}
      </AdminFilters>

      <BulkActionsBar count={readOnly ? 0 : selected.size} onClear={() => setSelected(new Set())} busy={bulkBusy}>
        <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} disabled={bulkBusy} aria-label={t("common.status")}>
          <option value="disponible">{t("propertyStatus.disponible")}</option>
          <option value="apartada">{t("propertyStatus.apartada")}</option>
          <option value="vendida">{t("propertyStatus.vendida")}</option>
          <option value="rentada">{t("propertyStatus.rentada")}</option>
        </select>
        <button type="button" className="btn btn-outline btn-sm" onClick={handleBulkStatus} disabled={bulkBusy}>
          {t("bulkActions.applyStatus")}
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleBulkActive(true)} disabled={bulkBusy}>
          {t("bulkActions.activateSelected")}
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleBulkActive(false)} disabled={bulkBusy}>
          {t("bulkActions.deactivateSelected")}
        </button>
        <span className="bulk-actions-bar__group">
          <select value={priceMode} onChange={(e) => setPriceMode(e.target.value)} disabled={bulkBusy} aria-label={t("bulkProperties.priceLabel")}>
            {["percentDown", "percentUp", "exact"].map((mode) => (
              <option key={mode} value={mode}>
                {t(`bulkProperties.modes.${mode}`)}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="any"
            className="bulk-actions-bar__amount"
            value={priceAmount}
            onChange={(e) => setPriceAmount(e.target.value)}
            disabled={bulkBusy}
            placeholder={priceMode === "exact" ? "$" : "%"}
            aria-label={t("bulkProperties.amountLabel")}
          />
          <button type="button" className="btn btn-outline btn-sm" onClick={handleBulkPrice} disabled={bulkBusy || !priceAmount}>
            {t("bulkProperties.applyPrice")}
          </button>
        </span>
        <span className="bulk-actions-bar__group">
          <select value={bulkAdvisor} onChange={(e) => setBulkAdvisor(e.target.value)} disabled={bulkBusy} aria-label={t("bulkProperties.advisorLabel")}>
            <option value="">{t("bulkProperties.advisorPick")}</option>
            {advisors
              .filter((a) => a.active !== false)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleBulkAdvisor("add")} disabled={bulkBusy || !bulkAdvisor}>
            {t("bulkProperties.addAdvisor")}
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleBulkAdvisor("replace")} disabled={bulkBusy || !bulkAdvisor}>
            {t("bulkProperties.replaceAdvisor")}
          </button>
        </span>
        <button type="button" className="btn btn-danger btn-sm" onClick={handleBulkDelete} disabled={bulkBusy}>
          {t("bulkActions.deleteSelected")}
        </button>
      </BulkActionsBar>

      {bulkProgress && (
        <p className="form-hint" role="status">{t("bulkActions.progress", bulkProgress)}</p>
      )}
      {bulkFailed.length > 0 && (
        <div className="card bulk-failed" role="alert">
          <strong>{t("bulkActions.failedList")}</strong>
          <ul>{bulkFailed.map((title, i) => <li key={i}>{title}</li>)}</ul>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setBulkFailed([])}>{t("common.close")}</button>
        </div>
      )}

      {showMap && (
        <div className="card" style={{ padding: "0.75rem", marginBottom: "1rem" }}>
          <Suspense fallback={<LoadingState variant="block" height={420} />}>
            <PropertyMap properties={visibleProperties} height={420} />
          </Suspense>
        </div>
      )}

      {/* En el teléfono cada fila es una tarjeta (ver admin-table--cards en admin.css). */}
      <div className="card admin-table-wrapper admin-table-wrapper--cards">
        <table className="admin-table admin-table--cards admin-table--properties">
          <thead>
            <tr>
              <th className="cell-select" data-label={t("bulkActions.selectAll")} data-write-only>
                <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label={t("bulkActions.selectAll")} />
              </th>
              <th><span className="visually-hidden-cell">{t("common.photo")}</span></th>
              <SortableTh column="code" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("code")}>
                {t("detail.code")}
              </SortableTh>
              <SortableTh column="title" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))}>
                Título
              </SortableTh>
              <SortableTh column="type" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("type")} className="cell-type">
                {t("properties.type")}
              </SortableTh>
              {fixedType === "nave_industrial" && <th className="cell-tipo">{t("properties.naveTipo")}</th>}
              <SortableTh column="zone" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("zone")}>
                {t("properties.zone")}
              </SortableTh>
              <SortableTh column="price" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("price")}>
                Precio
              </SortableTh>
              <SortableTh column="area" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("area")}>
                {t("properties.area")}
              </SortableTh>
              <SortableTh column="status" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("status")}>
                {t("common.status")}
              </SortableTh>
              <SortableTh column="active" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("active")}>
                {t("common.active")}
              </SortableTh>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={fixedType === "nave_industrial" ? 12 : 11}><LoadingState variant="rows" /></td></tr>
            ) : visibleProperties.length === 0 ? (
              <tr><td colSpan={fixedType === "nave_industrial" ? 12 : 11}>{t("properties.noResults")}</td></tr>
            ) : (
              pageProperties.map((property) => {
                const remodelProject = remodelProjects.find((r) => r.property_id === property.id);
                const matchedProspects = prospectsByProperty.get(property.id) || [];
                return (
                  <tr key={property.id} className="admin-row">
                    <td className="cell-select" data-write-only>
                      <input
                        type="checkbox"
                        checked={selected.has(property.id)}
                        onChange={() => toggleOne(property.id)}
                        aria-label={t("bulkActions.selectRow")}
                      />
                    </td>
                    <td className="cell-thumb">{property.main_image && <ResponsiveImg src={property.main_image} sizes="64px" alt="" />}</td>
                    <td className="cell-code" {...col("code")}>{property.code || "—"}</td>
                    <td className="cell-title">
                      <Link to={`${basePath}/${property.id}`} className="cell-title__link">{property.title}</Link>
                      {property.featured_at && <span className="badge badge-available property-featured-badge">{t("propertyTrash.pinned")}</span>}
                      {property.archived_at && <span className="badge badge-sold property-archived-badge">{t("propertyTrash.archived")}</span>}
                      {inNegotiation(property, negotiation) && (() => {
                        const n = negotiation.get(property.id);
                        return (
                          <span className={`badge ${n.stale ? "badge-sold" : "badge-reserved"} property-negotiation-badge`} data-testid="negotiation-badge" title={n.best ? t("negotiation.best", { amount: formatMXN(n.best.amount), who: n.best.buyer_name }) : undefined}>
                            {t("negotiation.badge", { count: n.count })}{n.stale ? ` · ${t("negotiation.stale", { count: n.daysIdle })}` : ""}
                          </span>
                        );
                      })()}
                      {(property.advisor_ids || []).length === 0 && <span className="badge badge-reserved property-no-advisor">{t("properties.noAdvisor")}</span>}
                      {(() => {
                        const who = advisorSummary(advisorNames(property.advisor_ids, advisors), (n) => t("properties.andMoreAdvisors", { count: n }));
                        const days = daysSince(property.created_at);
                        const line = [who, days != null ? t("detail.publishedAgo", { count: days }) : ""].filter(Boolean).join(" · ");
                        return line ? <div className="form-hint property-meta-line">{line}</div> : null;
                      })()}
                      {(() => {
                        const c = completeness.get(property.id);
                        if (!c) return null;
                        const missing = c.missing.map((key) => t(`completeness.items.${completenessItemKey(key, property.type)}`)).join(", ");
                        const bar = (
                          <>
                            <span className="property-completeness__bar" aria-hidden="true">
                              <span style={{ width: `${c.percent}%` }} />
                            </span>
                            <span>{t("completeness.label", { percent: c.percent })}</span>
                          </>
                        );
                        const cls = `property-completeness property-completeness--${c.complete ? "ok" : c.percent >= 50 ? "mid" : "low"}`;
                        // 941: lo que falta se ve al tocar el porcentaje, para que el renglón no crezca.
                        if (c.complete || !missing) return <div className={cls} title={t("completeness.complete")}>{bar}</div>;
                        return (
                          <details className="property-completeness-details">
                            <summary className={cls}>{bar}</summary>
                            <span className="form-hint property-completeness__missing">{t("completeness.missing", { items: missing })}</span>
                          </details>
                        );
                      })()}
                      {(() => {
                        const contract = contracts.get(property.id);
                        const idle = stalled.get(property.id);
                        const cs = contract ? contractState(contract) : null;
                        const stalePhotos = staleListingDays(property);
                        if (!(cs && cs.state !== "vigente") && !idle?.stalled && stalePhotos == null) return null;
                        return (
                          <div className="property-flags">
                            {stalePhotos != null && <span className="prospect-chip prospect-chip--today" title={t("photoFreshness.hint")}>{t("photoFreshness.chip", { count: Math.floor(stalePhotos / 30) })}</span>}
                            {cs && cs.state !== "vigente" && (
                              <span className={`prospect-chip prospect-chip--${cs.state === "vencido" ? "overdue" : "today"}`}>
                                {t("contract.chip", { kind: t(`contract.kinds.${contract.kind}`), state: t(`contract.states.${cs.state}`, { count: Math.abs(cs.daysLeft) }) })}
                              </span>
                            )}
                            {idle?.stalled && <span className="prospect-chip prospect-chip--overdue">{t("stalled.chip", { count: idle.daysIdle })}</span>}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="cell-type" {...col("type")}>{propertyTypeLabel(t, property.type)}</td>
                    {fixedType === "nave_industrial" && <td className="cell-tipo">{property.tipo_nave ? t(`naveTipo.${property.tipo_nave}`) : "—"}</td>}
                    <td className="cell-zone" {...col("zone")}>{property.zone}</td>
                    <td className="cell-price" {...col("price")}>{formatMXN(property.price)}</td>
                    <td className="cell-area" {...col("area")}>{formatArea(property.area_m2)}</td>
                    <td className="cell-status" {...col("status")}>{t(`propertyStatus.${property.status}`)}</td>
                    <td className="cell-active" {...col("active")}>
                      {readOnly ? (
                        <span className={`badge ${property.active ? "badge-available" : "badge-sold"}`}>{property.active ? t("common.active") : t("common.inactive")}</span>
                      ) : (
                        <button type="button" role="switch" aria-checked={Boolean(property.active)} className={`badge badge--switch ${property.active ? "badge-available" : "badge-sold"}`} title={t("common.toggleActiveHint")} onClick={() => toggleActive(property)}>
                          <span className="badge--switch__track" aria-hidden="true" />
                          {property.active ? t("common.active") : t("common.inactive")}
                        </button>
                      )}
                    </td>
                    <td className="admin-table__actions cell-actions">
                      <Link to={`${basePath}/${property.id}`} className="btn btn-outline btn-sm">
                        {readOnly ? t("readOnly.view") : t("common.edit")}
                      </Link>
                      {(property.status ?? "disponible") === "disponible" && property.active && !property.archived_at && (
                        <button type="button" className="btn btn-primary btn-sm" data-write-only onClick={() => setSendProperty(property)}>
                          {t("sendProperty.button")}
                        </button>
                      )}
                      <RowMore>
                        <span className="row-more__title">{t("properties.actionGroups.share")}</span>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setQrProperty(property)}>
                          {t("propertyQr.button")}
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => setOwnerProperty(property)}>
                          {t("ownerMessage.action")}
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => setSocialProperty(property)}>
                          {t("socialPost.button")}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleDownloadFicha(property)}
                          disabled={busyFichaId === property.id}
                        >
                          {busyFichaId === property.id ? <span className="spinner" /> : null}
                          {t("admin.technicalSheet")}
                        </button>
                        <span className="row-more__title">{t("properties.actionGroups.sales")}</span>
                        <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => setContractProperty(property)}>
                          {t("contract.button")}
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => setOffersProperty(property)}>
                          {t("offers.button")}
                        </button>
                        {matchedProspects.length > 0 && (
                          <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => setMatchProperty(property)}>
                            {t("prospects.match.propertyButton", { count: matchedProspects.length })}
                          </button>
                        )}
                        {hasSection("liquidaciones") && (
                          <Link to={`/admin/propiedades/${property.id}/liquidacion`} className="btn btn-outline btn-sm">
                            {t("liquidacion.button")}
                          </Link>
                        )}
                        {hasSection("reportes") && property.status !== "vendida" && (
                          <Link to={`/admin/reportes?vender=${property.id}`} className="btn btn-outline btn-sm">
                            {t("salesReports.registerSale")}
                          </Link>
                        )}
                        {hasSection("visitas") && (
                          <Link to={`/admin/visitas/propiedad/${property.id}`} className="btn btn-outline btn-sm">
                            {t("visits.button")}
                          </Link>
                        )}
                        <span className="row-more__title">{t("properties.actionGroups.documents")}</span>
                        {hasSection("bitacora") && (
                          <Link to={`${basePath}/${property.id}/bitacora`} className="btn btn-outline btn-sm">
                            {t("propertyLog.button")}
                          </Link>
                        )}
                        {hasSection("inspecciones") && (
                          <Link to={`/admin/inspecciones/nueva?propiedad=${property.id}`} className="btn btn-outline btn-sm">
                            {t("inspections.button")}
                          </Link>
                        )}
                        {remodelProject && hasSection("remodelaciones") && (
                          <Link to={`/admin/remodelaciones/${remodelProject.id}`} className="btn btn-outline btn-sm">
                            {t("remodelCalculator.button")}
                          </Link>
                        )}
                        <Link to={`${basePath}/${property.id}/historial`} className="btn btn-outline btn-sm" data-write-only>
                          {t("propertyHistory.button")}
                        </Link>
                        <span className="row-more__title">{t("properties.actionGroups.upkeep")}</span>
                        <Link to={`${basePath}/nueva?duplicar=${property.id}`} className="btn btn-outline btn-sm" data-write-only>
                          {t("duplicate.button")}
                        </Link>
                        {property.status === "disponible" && property.active && (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleFeature(property)}>
                            {property.featured_at ? t("propertyTrash.unpin") : t("propertyTrash.pin")}
                          </button>
                        )}
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleArchive(property)}>
                          {property.archived_at ? t("propertyTrash.restore") : t("propertyTrash.archive")}
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(property.id)}>
                          {t("propertyTrash.toTrash")}
                        </button>
                      </RowMore>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav className="admin-pager" aria-label={t("common.pages")}>
          <button type="button" className="btn btn-outline btn-sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>{t("common.previous")}</button>
          <span>{t("common.pageOf", { page: currentPage + 1, total: pageCount })}</span>
          <button type="button" className="btn btn-outline btn-sm" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>{t("common.next")}</button>
        </nav>
      )}

      {socialProperty && <SocialPostModal property={socialProperty} onClose={() => setSocialProperty(null)} />}
      {ownerProperty && <OwnerMessageModal property={ownerProperty} onClose={() => setOwnerProperty(null)} />}
      {qrProperty && <PropertyQrModal property={qrProperty} onClose={() => setQrProperty(null)} />}
      {buildingSelection && <SelectionBuilder onClose={() => setBuildingSelection(false)} />}
      {sendProperty && (
        <SendPropertyModal
          property={sendProperty}
          prospects={openProspects}
          onClose={() => setSendProperty(null)}
          onLogged={(updated) => prospectsQ.mutate((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))}
        />
      )}
      {contractProperty && (
        <PropertyContractModal
          property={contractProperty}
          contract={contracts.get(contractProperty.id) || null}
          onClose={() => setContractProperty(null)}
          onChanged={() => contractsQ.reload().catch(() => {})}
        />
      )}
      {offersProperty && <PropertyOffersModal property={offersProperty} onClose={() => setOffersProperty(null)} onChanged={load} />}
      {matchProperty && (
        <PropertyProspectsModal property={matchProperty} prospects={prospectsByProperty.get(matchProperty.id) || []} onClose={() => setMatchProperty(null)} />
      )}
    </div>
  );
}
