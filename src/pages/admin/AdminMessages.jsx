import BulkActionsBar from "../../components/BulkActionsBar";
import { exportToCsv } from "../../lib/csvExport";
import { dateLocale } from "../../lib/dateLocale";
import RowMore from "../../components/RowMore";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { useLiveRefresh } from "../../lib/liveUpdates";
import { whatsappUrl } from "../../lib/format";
import { messageToProspectFields } from "../../lib/prospects";
import { absentAdvisorIds, todayISO } from "../../lib/absences";
import { quickReplyTemplates, overridesMap } from "../../lib/messageTemplates";
import { blockTargets, isSpam, newBlockTargets } from "../../lib/contactBlocking";
import { UNATTENDED_HOURS, isMessageUnattended, isTracked, messageAgeHours, unattendedAge } from "../../lib/messageFollowup";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import { useAuth } from "../../context/useAuth.js";
import QuickReplyButton from "../../components/QuickReplyButton";
import AdminFilters from "../../components/AdminFilters";
import { stripAccents } from "../../lib/propertySearch";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify, promptDialog } from "../../lib/toast";
import { notifyLoadError, tryAction } from "../../lib/loadError";
import TrashPanel from "../../components/TrashPanel";

const PREVIEW_LENGTH = 80;

// Prefill para "Crear cliente" / "Agendar cita" desde un mensaje — ninguno
// de los dos formularios necesita una tabla ni un endpoint nuevo, solo
// arrancar con estos campos ya llenos (vía location.state) en vez de en
// blanco, para no hacer que el nombre/teléfono/correo que la persona ya
// escribió se vuelva a teclear a mano.
function clientPrefill(message) {
  return {
    name: message.name,
    phone: message.phone || "",
    email: message.email,
    notes: `Creado desde un mensaje de contacto del sitio:\n\n${message.message}`,
  };
}

// Datos de una solicitud de estimación del sitio (details) para abrir la
// Estimación de valor ya llenada.
function valuationPrefill(message) {
  const d = message.details || {};
  return { reference: message.name, zoneName: d.zona || "", landArea: d.terreno_m2 || "", builtArea: d.construccion_m2 || "" };
}

function visitPrefill(message) {
  return {
    titulo: `Cita con ${message.name}`,
    actividades: `Solicitud desde Mensajes de contacto.\nTeléfono: ${message.phone || "—"}\nCorreo: ${message.email || "—"}\n\n${message.message}`,
  };
}

export default function AdminMessages() {
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  const [messages, setMessages] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [advisorFilter, setAdvisorFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  // 416: las alertas de búsqueda llenan la bandeja; con la casilla se esconden (y se dice cuántas hay).
  const [hideAlerts, setHideAlerts] = useState(false);
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [trashTick, setTrashTick] = useState(0);
  // 429: solo los mensajes sin atender hace 2 h o más.
  const [unattendedOnly, setUnattendedOnly] = useState(false);
  // 428: contactos bloqueados (para no pedir bloquear lo que ya lo está y para la lista de abajo).
  const [blocked, setBlocked] = useState([]);
  const templateRows = useQuery(queries.messageTemplates).data;
  const templateOverrides = useMemo(() => overridesMap(templateRows), [templateRows]);
  const [promotedList, setPromotedList] = useState([]); // ids de mensajes que ya son prospecto (sin bajar los prospectos completos)
  const [promotingId, setPromotingId] = useState(null);
  const [allAdvisors, setAllAdvisors] = useState([]);

  const load = ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    // Las propiedades vienen con sus asesores incluidos (property_advisors),
    // así que no hace falta una consulta aparte de asesores: el mensaje
    // guarda property_id y de ahí se deriva a quién le toca. Derivado, no
    // copiado: si mañana se reasigna la propiedad a otro asesor, los
    // mensajes viejos apuntan al asesor que la lleva hoy, que es a quien
    // hay que buscar para darles seguimiento.
    // Los mensajes escritos en la tarjeta de un asesor (channel «asesor») traen su advisor_id: de ahí sale a quién le tocan.
    Promise.all([db.getContactMessages(), db.getPropertyRefs(), db.getBlockedContacts().catch(() => []), db.getAdvisors().catch(() => [])]).then(([messageData, propertyData, blockedData, advisorData]) => {
      setMessages(messageData);
      setProperties(propertyData);
      setBlocked(blockedData);
      setAllAdvisors(advisorData);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(() => {
    load();
  }, []);

  // Un mensaje nuevo aparece en la lista sin recargar (y sin el indicador de carga).
  const liveTick = useLiveRefresh(["contact_messages"]);
  useEffect(() => {
    if (liveTick > 0) load({ silent: true });
  }, [liveTick]);

  // Mensajes que ya son prospecto (para no ofrecer el botón dos veces). Los nuevos pasan solos y traen `prospecto_id`; marcar uno como
  // spam quita su prospecto, así que se vuelve a preguntar cada vez que cambia la lista.
  useEffect(() => {
    if (hasSection("prospectos")) db.getPromotedMessageIds().then(setPromotedList).catch(() => setPromotedList([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);
  const promotedIds = useMemo(() => new Set(promotedList), [promotedList]);

  const handleMakeProspect = async (message) => {
    setPromotingId(message.id);
    try {
      // Los asesores ausentes hoy se saltan al asignar (lib/absences.js); sin el dato, se asigna como siempre.
      const timeOff = await db.getAllAdvisorTimeOff().catch(() => []);
      const created = await db.addProspect(messageToProspectFields(message, propertyById.get(message.property_id), { absentIds: absentAdvisorIds(timeOff, todayISO()) }));
      setPromotedList((prev) => [created.message_id ?? message.id, ...prev]);
      // 988: se dice dónde quedó.
      notify(t("messages.prospectCreated"), { action: { label: t("messages.viewProspect"), onClick: () => navigate(`/admin/prospectos/${created.id}`) } });
    } catch (err) {
      notify(err.message || t("messages.makeProspectError"));
    } finally {
      setPromotingId(null);
    }
  };

  const propertyById = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);

  const advisorById = useMemo(() => new Map(allAdvisors.map((a) => [a.id, a])), [allAdvisors]);
  const advisorOptions = useMemo(() => {
    const byId = new Map();
    properties.forEach((p) => (p.advisors || []).forEach((a) => byId.set(a.id, a)));
    messages.forEach((m) => m.advisor_id && advisorById.has(m.advisor_id) && byId.set(m.advisor_id, advisorById.get(m.advisor_id)));
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [properties, messages, advisorById]);

  // A quién le tocan: el asesor de la tarjeta donde escribieron o, si no, los de la propiedad.
  const messageAdvisors = (message) => {
    const own = message.advisor_id ? advisorById.get(message.advisor_id) : null;
    return own ? [own] : propertyById.get(message.property_id)?.advisors || [];
  };

  // Se refresca al cargar la lista (no cada segundo): «sin atender» no necesita más precisión que eso.
  const now = useMemo(() => Date.now(), [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    return messages.filter((m) => {
      // El spam no se ve a menos que se pida (filtro «Spam»).
      if (isSpam(m) ? statusFilter !== "spam" : statusFilter === "spam") return false;
      if (statusFilter && statusFilter !== "spam" && (m.status || "nuevo") !== statusFilter) return false;
      if (unattendedOnly && !isMessageUnattended(m, now)) return false;
      // Por canal: el formulario de contacto, la solicitud de visita, WhatsApp, alertas, estimaciones, comparador…
      if (channelFilter && (m.channel || "contacto") !== channelFilter) return false;
      if (hideAlerts && !channelFilter && m.channel === "alerta") return false;
      if (search.trim()) {
        const needle = stripAccents(search.trim());
        if (![m.name, m.email, m.phone, m.message].some((value) => stripAccents(value).includes(needle))) return false;
      }
      if (advisorFilter) {
        const advisors = messageAdvisors(m);
        // "Sin asesor": mensajes del formulario de Contacto (sin propiedad)
        // y propiedades que todavía no tienen a nadie asignado — son los
        // que nadie está viendo como propios, así que conviene poder
        // aislarlos.
        if (advisorFilter === "none") return advisors.length === 0;
        if (!advisors.some((a) => a.id === advisorFilter)) return false;
      }
      return true;
    });
  }, [messages, statusFilter, advisorFilter, channelFilter, hideAlerts, unattendedOnly, now, search, propertyById, advisorById]); // eslint-disable-line react-hooks/exhaustive-deps
  const spamCount = useMemo(() => messages.filter(isSpam).length, [messages]);
  const unattendedCount = useMemo(() => messages.filter((m) => isMessageUnattended(m, now)).length, [messages, now]);
  const alertCount = useMemo(() => messages.filter((m) => m.channel === "alerta").length, [messages]);

  // Los canales que de verdad hay en la bandeja (para el filtro).
  const channelOptions = useMemo(() => [...new Set(messages.map((m) => m.channel || "contacto"))].sort(), [messages]);

  // 985: atender, borrar y exportar varios a la vez.
  const [picked, setPicked] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const pickedMessages = messages.filter((m) => picked.has(m.id));
  const togglePick = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const runBulk = async (action) => {
    setBulkBusy(true);
    let failed = 0;
    for (const message of pickedMessages) {
      try {
        await action(message);
      } catch {
        failed += 1;
      }
    }
    if (failed) notify(t("messages.bulkFailed", { count: failed }));
    setPicked(new Set());
    setBulkBusy(false);
    load();
  };
  const bulkDelete = async () => {
    if (!await confirmDialog(t("messages.bulkDeleteConfirm", { count: pickedMessages.length }))) return;
    await runBulk((m) => db.deleteContactMessage(m.id));
  };
  const bulkExport = () =>
    exportToCsv("mensajes.csv", pickedMessages, [
      { label: t("messages.date"), value: (m) => new Date(m.created_at).toLocaleString(dateLocale()) },
      { label: t("clients.name"), key: "name" },
      { label: t("clients.phone"), value: (m) => m.phone || "" },
      { label: t("clients.email"), value: (m) => m.email || "" },
      { label: t("common.status"), value: (m) => m.status || "nuevo" },
      { label: t("messages.bulkMessage"), key: "message" },
    ]);

  const handleToggleStatus = async (message) => {
    const next = (message.status || "nuevo") === "nuevo" ? "atendido" : "nuevo";
    setUpdatingId(message.id);
    try {
      await db.updateContactMessageStatus(message.id, next);
      load();
    } catch (err) {
      notify(err.message || "Error al actualizar el mensaje");
    } finally {
      setUpdatingId(null);
    }
  };

  // 983: anotar qué se hizo con un mensaje ya atendido.
  const handleNote = async (message) => {
    const note = await promptDialog(t("messages.handledNoteAsk", { name: message.name }), { defaultValue: message.handled_note || "" });
    if (note === null) return;
    if (await tryAction(() => db.updateContactMessageStatus(message.id, "atendido", note.trim()), t("common.saveError"))) load({ silent: true });
  };

  // 982: después de contestar se ofrece marcarlo como atendido (se queda esperando a que la persona regrese al panel).
  const askHandled = async (message) => {
    if ((message.status || "nuevo") !== "nuevo") return;
    if (!await confirmDialog(t("messages.markHandledAsk", { name: message.name }), { confirmLabel: t("messages.markHandledYes"), cancelLabel: t("messages.markHandledNo") })) return;
    if (await tryAction(() => db.updateContactMessageStatus(message.id, "atendido"), t("common.saveError"))) load({ silent: true });
  };

  // 428: marca el mensaje como spam y bloquea su correo y teléfono (los que tenga) para que los próximos lleguen ya como spam.
  const handleSpam = async (message) => {
    const targets = blockTargets(message);
    const label = targets.map((target) => target.value).join(" · ");
    const question = targets.length ? t("messages.confirmSpam", { targets: label }) : t("messages.confirmSpamNoTargets");
    if (!await confirmDialog(question)) return;
    setUpdatingId(message.id);
    try {
      await db.updateContactMessageStatus(message.id, "spam");
      for (const target of newBlockTargets(message, blocked)) await db.blockContact({ ...target, reason: message.message.slice(0, 120) });
      load();
    } catch (err) {
      notify(err.message || t("messages.spamError"));
    } finally {
      setUpdatingId(null);
    }
  };

  // «No es spam»: vuelve a «nuevo» y deja de bloquear su correo y teléfono (si no, el siguiente mensaje volvería a caer en spam).
  const handleNotSpam = async (message) => {
    setUpdatingId(message.id);
    try {
      await db.updateContactMessageStatus(message.id, "nuevo");
      const targets = blockTargets(message);
      for (const entry of blocked.filter((b) => targets.some((target) => target.kind === b.kind && target.value === b.value))) await db.unblockContact(entry.id);
      load();
    } catch (err) {
      notify(err.message || t("messages.spamError"));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUnblock = async (entry) => {
    if (!await confirmDialog(t("messages.blockedList.confirmUnblock", { value: entry.value }))) return;
    try {
      await db.unblockContact(entry.id);
      load({ silent: true });
    } catch (err) {
      notify(err.message || t("messages.spamError"));
    }
  };

  const handleDelete = async (id) => {
    const name = messages.find((m) => m.id === id)?.name || "";
    if (!await confirmDialog(t("trash.messageConfirm", { name }))) return;
    setDeletingId(id);
    try {
      await db.trashContactMessage(id);
      setTrashTick((n) => n + 1);
      load();
    } catch (err) {
      notify(err.message || "Error al eliminar el mensaje");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("messages.title")}</h1>
      </div>
      <p className="form-hint mt-n3 mb-5">{t("messages.subtitle")}</p>
      <p className="form-hint mb-5">
        <Link to="/admin/mensajes/plantillas">{t("messages.templatesLink")}</Link>
        {spamCount > 0 && statusFilter !== "spam" && <> · {t("messages.hiddenSpam", { count: spamCount })}</>}
      </p>

      {/* En el teléfono solo el buscador y «Filtros (N)»; estado, canal, asesor y las casillas se despliegan (ver AdminFilters). */}
      <AdminFilters
        activeCount={[statusFilter, channelFilter, advisorFilter, unattendedOnly, hideAlerts].filter(Boolean).length}
        search={
          <div className="form-field">
            <label htmlFor="message-search">{t("messages.search")}</label>
            <input id="message-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("messages.searchPlaceholder")} />
          </div>
        }
      >
        <div className="form-field">
          <label htmlFor="message-status-filter">{t("common.status")}</label>
          <select id="message-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t("messages.filterAll")}</option>
            <option value="nuevo">{t("messages.statusNew")}</option>
            <option value="atendido">{t("messages.statusHandled")}</option>
            <option value="spam">{t("messages.statusSpam")}{spamCount > 0 ? ` (${spamCount})` : ""}</option>
          </select>
        </div>
        {unattendedCount > 0 && (
          <label className="form-field form-field--check" htmlFor="message-unattended-only">
            <span>
              <input id="message-unattended-only" type="checkbox" checked={unattendedOnly} onChange={(e) => setUnattendedOnly(e.target.checked)} /> {t("messages.unattendedOnly", { hours: UNATTENDED_HOURS, count: unattendedCount })}
            </span>
          </label>
        )}
        <div className="form-field">
          <label htmlFor="message-channel-filter">{t("messages.channel")}</label>
          <select id="message-channel-filter" value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)}>
            <option value="">{t("messages.filterAll")}</option>
            {channelOptions.map((channel) => (
              <option key={channel} value={channel}>{t(`messages.channels.${channel}`, { defaultValue: channel })}</option>
            ))}
          </select>
        </div>
        {alertCount > 0 && (
          <label className="form-field form-field--check" htmlFor="message-hide-alerts">
            <span>
              <input id="message-hide-alerts" type="checkbox" checked={hideAlerts} onChange={(e) => setHideAlerts(e.target.checked)} /> {t("messages.hideAlerts", { count: alertCount })}
            </span>
          </label>
        )}
        <div className="form-field">
          <label htmlFor="message-advisor-filter">{t("messages.advisor")}</label>
          <select id="message-advisor-filter" value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)}>
            <option value="">{t("messages.allAdvisors")}</option>
            {advisorOptions.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
            <option value="none">{t("messages.noAdvisor")}</option>
          </select>
        </div>
      </AdminFilters>

      {/* En el teléfono cada mensaje es una tarjeta (admin-table--cards; acomodo en admin.css, .admin-table--messages). */}
      <BulkActionsBar count={pickedMessages.length} onClear={() => setPicked(new Set())} busy={bulkBusy}>
        <button type="button" className="btn btn-outline btn-sm" disabled={bulkBusy} onClick={() => runBulk((m) => db.updateContactMessageStatus(m.id, "atendido"))}>
          {t("messages.markHandled")}
        </button>
        <button type="button" className="btn btn-outline btn-sm" disabled={bulkBusy} onClick={bulkExport}>
          {t("common.exportCsv")}
        </button>
        <button type="button" className="btn btn-danger btn-sm" disabled={bulkBusy} data-write-only onClick={bulkDelete}>
          {t("common.delete")}
        </button>
      </BulkActionsBar>

      <div className="card admin-table-wrapper admin-table-wrapper--cards">
        <table className="admin-table admin-table--cards admin-table--messages">
          <thead>
            <tr>
              <th>{t("messages.date")}</th>
              <th>{t("contact.name")}</th>
              <th>{t("contact.phone")}</th>
              <th>{t("contact.email")}</th>
              <th>{t("contact.message")}</th>
              <th>{t("messages.propertyAndAdvisor")}</th>
              <th>{t("common.status")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8}><LoadingState variant="rows" /></td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8}>{t("messages.noResults")}</td></tr>
            ) : (
              filtered.map((message) => {
                const isNew = (message.status || "nuevo") === "nuevo";
                const spam = isSpam(message);
                const late = isMessageUnattended(message, now);
                // 981: cuánto lleva esperando, desde el primer momento (en rojo al pasar de dos horas).
                const age = isTracked(message) ? unattendedAge(message, now) : null;
                const expanded = expandedId === message.id;
                const whatsapp = whatsappUrl(message.phone); // con el 52 de México: sin él el chat no abre (980)
                const isLong = (message.message || "").length > PREVIEW_LENGTH;
                // «visita»: reserva hecha desde la ficha (ya está en la Agenda); «visita_cambio»: el cliente
                // movió o canceló la suya. Ninguna se convierte en cita, y un aviso de cambio tampoco en prospecto.
                // «visita_solicitud»: pidió una visita sin asesor (ya está en la Agenda de todos hasta que alguien la tome).
                const isVisitBooking = message.channel === "visita" || message.channel === "visita_solicitud";
                const isVisitChange = message.channel === "visita_cambio";
                const shownText = expanded || !isLong ? message.message : `${message.message.slice(0, PREVIEW_LENGTH)}…`;

                return (
                  <tr key={message.id} className="admin-row">
                    <td className="cell-date">
                      <input type="checkbox" className="messages-pick" checked={picked.has(message.id)} onChange={() => togglePick(message.id)} aria-label={t("messages.pick", { name: message.name })} />
                      {new Date(message.created_at).toLocaleString(dateLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="cell-name">
                      {message.name}
                      {["whatsapp", "simulador", "estimacion", "comparador", "alerta", "guia", "asesor", "visita", "visita_cambio", "visita_solicitud"].includes(message.channel) && <span className="form-hint d-block m-0">{t(`messages.via_${message.channel}`)}</span>}
                    </td>
                    <td className={`cell-phone${message.phone ? "" : " cell-empty"}`}>{message.phone || "—"}</td>
                    <td className={`cell-email${message.email ? "" : " cell-empty"}`}>{message.email || "—"}</td>
                    <td className="cell-message">
                      {shownText}
                      {isLong && (
                        <>
                          {" "}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ marginLeft: "0.4rem" }}
                            onClick={() => setExpandedId(expanded ? null : message.id)}
                          >
                            {expanded ? t("messages.showLess") : t("messages.showFull")}
                          </button>
                        </>
                      )}
                    </td>
                    <td className="cell-property">
                      {(() => {
                        const property = propertyById.get(message.property_id);
                        if (!property) return t("messages.generalInquiry");
                        const advisors = messageAdvisors(message);
                        return (
                          <>
                            {property.code ? `${property.code} · ` : ""}
                            {property.title}
                            <span className="form-hint d-block m-0">
                              {advisors.length > 0 ? advisors.map((a) => a.name).join(", ") : t("messages.noAdvisor")}
                            </span>
                          </>
                        );
                      })()}
                    </td>
                    <td className="cell-status">
                      {spam ? (
                        <span className="badge badge-sold">{t("messages.statusSpam")}</span>
                      ) : isNew ? (
                        // 984: un botón que se ve como botón para marcarlo atendido.
                        <>
                          <span className="badge badge-reserved">{t("messages.statusNew")}</span>{" "}
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleToggleStatus(message)} disabled={updatingId === message.id}>
                            {t("messages.markHandled")}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="badge badge-available"
                          onClick={() => handleToggleStatus(message)}
                          disabled={updatingId === message.id}
                        >
                          {t("messages.statusHandled")}
                        </button>
                      )}
                      {!spam && !isNew && (
                        <>
                          {message.handled_at && (
                            <span className="form-hint d-block m-0" data-testid="message-handled">
                              {t("messages.handledBy", { who: message.handled_by || "—", date: new Date(message.handled_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }) })}
                            </span>
                          )}
                          {message.handled_note && <span className="form-hint d-block m-0">{message.handled_note}</span>}
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleNote(message)}>{t("messages.handledNote")}</button>
                        </>
                      )}
                      {late && <span className="form-hint d-block m-0 message-late" data-testid="message-unattended">{t(`messages.unattended.${age.unit}`, { count: age.count })}</span>}
                      {!late && age && (
                        <span className="form-hint d-block m-0">
                          {messageAgeHours(message, now) < 1
                            ? t("messages.waitingMinutes", { count: Math.max(1, Math.floor(messageAgeHours(message, now) * 60)) })
                            : t("messages.waitingHours", { count: age.count })}
                        </span>
                      )}
                    </td>
                    <td className="admin-table__actions cell-actions">
                      {whatsapp && (
                        <a href={whatsapp} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm" onClick={() => askHandled(message)}>
                          {t("detail.whatsapp")}
                        </a>
                      )}
                      {message.email && (
                        <a href={`mailto:${message.email}`} className="btn btn-outline btn-sm" onClick={() => askHandled(message)}>
                          {t("detail.email")}
                        </a>
                      )}
                      <QuickReplyButton
                        templates={quickReplyTemplates(t, message, propertyById.get(message.property_id), templateOverrides)}
                        phone={message.phone}
                        email={message.email}
                        emailSubject={t("messages.templates.emailSubject")}
                        onSend={() => askHandled(message)}
                      />
                      {message.channel === "estimacion" && hasSection("valuacion") && (
                        <Link to="/admin/valuacion" state={{ prefill: valuationPrefill(message) }} className="btn btn-primary btn-sm">
                          {t("messages.estimate")}
                        </Link>
                      )}
                      <RowMore>
                        {hasSection("prospectos") &&
                          !isVisitChange &&
                          (message.prospecto_id || promotedIds.has(message.id) ? (
                            <Link to={message.prospecto_id ? `/admin/prospectos/${message.prospecto_id}` : `/admin/prospectos?q=${encodeURIComponent(message.name || "")}`} className="btn btn-outline btn-sm">
                              {t("messages.isProspect")}
                            </Link>
                          ) : (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => handleMakeProspect(message)} disabled={promotingId === message.id}>
                              {t("messages.makeProspect")}
                            </button>
                          ))}
                        {hasSection("clientes") && (
                          <Link to="/admin/clientes/nuevo" state={{ prefill: clientPrefill(message) }} className="btn btn-outline btn-sm">
                            {t("messages.createClient")}
                          </Link>
                        )}
                        {hasSection("agenda") && !isVisitBooking && !isVisitChange && (
                          <Link to="/admin/agenda/nueva" state={{ prefill: visitPrefill(message) }} className="btn btn-outline btn-sm">
                            {t("messages.scheduleAppointment")}
                          </Link>
                        )}
                        {spam ? (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleNotSpam(message)} disabled={updatingId === message.id}>
                            {t("messages.notSpam")}
                          </button>
                        ) : (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleSpam(message)} disabled={updatingId === message.id}>
                            {t("messages.spamAndBlock")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(message.id)}
                          disabled={deletingId === message.id}
                        >
                          {t("common.delete")}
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

      <TrashPanel
        load={() => db.getContactMessages({ trashed: true })}
        describe={(m) => ({ name: m.name, detail: String(m.message || "").slice(0, 80) })}
        onRestore={(id) => db.restoreContactMessage(id)}
        onDelete={(id) => db.deleteContactMessage(id)}
        onChanged={() => load({ silent: true })}
        reload={trashTick}
      />

      <details className="card mt-5" data-testid="blocked-contacts">
        <summary>{t("messages.blockedList.title", { count: blocked.length })}</summary>
        <p className="form-hint">{t("messages.blockedList.hint")}</p>
        {blocked.length === 0 ? (
          <p className="form-hint">{t("messages.blockedList.empty")}</p>
        ) : (
          <ul className="blocked-list">
            {blocked.map((entry) => (
              <li key={entry.id}>
                <span>
                  <strong>{entry.value}</strong> <span className="form-hint">{t(`messages.blockedList.kind_${entry.kind}`)} · {t("messages.blockedList.hits", { count: entry.hits || 0 })}</span>
                </span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => handleUnblock(entry)}>
                  {t("messages.blockedList.unblock")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
