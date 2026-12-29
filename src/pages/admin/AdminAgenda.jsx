import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { useAuth } from "../../context/useAuth.js";
import { whatsappDigits } from "../../lib/format";
import { citaToIcs, downloadIcs, mapsUrl } from "../../lib/calendarEvent";
import { cancellableFromHere, seriesPosition } from "../../lib/agendaRecurrence";
import { canRegisterVisit, citaContact, citaStatus, citaToVisitPrefill, isFromSite, isOpenRequest, isPending, statusActions, visitLink, visitLinkTextKey } from "../../lib/agendaCitas";
import { formatIsoDate } from "../../lib/propertyLog";
import CopyVisitLinkButton from "../../components/CopyVisitLinkButton";
import AgendaTimeGrid from "../../components/AgendaTimeGrid";
import AgendaFeedCard from "../../components/AgendaFeedCard";
import { shiftIso, weekDays } from "../../lib/agendaWeek";
import { loadAgendaView, saveAgendaView } from "../../lib/agendaViewPreference";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import "./admin.css";
import "./AdminAgenda.css";
import RowMore from "../../components/RowMore";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify, promptDialog } from "../../lib/toast";
import { siteOrigin } from "../../lib/site";
import { propertyPath } from "../../lib/propertyUrl.js";
import { CITA_KINDS, citaKind } from "../../lib/citaKinds";
import { tryAction } from "../../lib/loadError";

const pad2 = (n) => String(n).padStart(2, "0");
const isoOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

// Semanas completas (lunes a domingo) que cubren el mes, incluyendo los días
// de los meses vecinos necesarios para llenar la primera y última semana —
// así la cuadrícula siempre queda completa en vez de empezar/terminar a la
// mitad de una fila.
function monthMatrix(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const start = new Date(first);
  start.setDate(first.getDate() - ((first.getDay() + 6) % 7)); // retrocede al lunes de esa semana
  const end = new Date(last);
  end.setDate(last.getDate() + (7 - ((last.getDay() + 6) % 7) - 1)); // avanza al domingo de esa semana
  const weeks = [];
  let cursor = new Date(start);
  while (cursor <= end) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

const WEEKDAY_SAMPLE = [new Date(2024, 0, 1), new Date(2024, 0, 2), new Date(2024, 0, 3), new Date(2024, 0, 4), new Date(2024, 0, 5), new Date(2024, 0, 6), new Date(2024, 0, 7)];
const MAX_CHIPS_PER_DAY = 3;
const NONE = [];

// advisorId es null tanto en modo demo como para cualquier correo sin
// asesor vinculado desde /admin/roles — en ambos casos se ven TODAS las
// citas (RLS ya filtra del lado de Supabase; aquí solo se agrega el
// selector de asesor para poder acotar la vista).
// 1029 y 1030: periodo de la lista.
const RANGES = ["upcoming", "today", "week", "month", "past"];
const inRange = (fecha, range) => {
  if (!range) return true;
  const day = (offset) => new Date(Date.now() + offset * 86400000).toLocaleDateString("en-CA");
  const today = day(0);
  if (range === "upcoming") return fecha >= today;
  if (range === "past") return fecha < today;
  if (range === "today") return fecha === today;
  if (range === "week") return fecha >= today && fecha <= day(6);
  return fecha.slice(0, 7) === today.slice(0, 7);
};

const readFilter = (name, fallback) => {
  try {
    return localStorage.getItem(`acl:agenda-filter:${name}`) ?? fallback;
  } catch {
    return fallback;
  }
};

export default function AdminAgenda() {
  const { t, i18n } = useTranslation();
  const { advisorId, hasSection } = useAuth();
  const navigate = useNavigate();
  // Las listas salen del caché (ver dataCache.js): si ya se pidieron en otra pantalla, la Agenda se
  // pinta al instante y se actualiza al llegar lo nuevo. Las visitas registradas (para saber qué citas
  // ya tienen la suya) solo se piden con el apartado Visitas.
  const citasQ = useQuery(queries.citas);
  const feedbackQ = useQuery(queries.visitFeedback);
  const advisorsQ = useQuery(queries.advisors);
  const clientsQ = useQuery(queries.clients());
  const propertiesQ = useQuery(queries.properties);
  const visitsQ = useQuery(queries.visits, { enabled: hasSection("visitas") });
  const citas = citasQ.data ?? NONE;
  const advisors = advisorsQ.data ?? NONE;
  const clients = clientsQ.data ?? NONE;
  const properties = propertiesQ.data ?? NONE;
  const visits = visitsQ.data ?? NONE;
  const loading = citasQ.loading;
  // 1035: los filtros se recuerdan en este dispositivo.
  const [advisorFilter, setAdvisorFilter] = useState(() => readFilter("advisor", ""));
  const [statusFilter, setStatusFilter] = useState(() => readFilter("status", "active")); // active | pending | open | cancelled | all
  // 1029 y 1030: en la lista se separa lo próximo de lo pasado y se puede acotar el periodo.
  const [range, setRange] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [kindFilter, setKindFilter] = useState(""); // 1037: la leyenda de colores sirve de filtro
  const [assignPick, setAssignPick] = useState({}); // cita.id → asesor elegido por administración para una solicitud sin asesor
  // El calendario es la vista de entrada; la lista (con todas las acciones) queda a un toque y se recuerda en
  // la dirección (?vista=lista) para que «atrás» desde una cita regrese a la misma vista. La última vista elegida
  // también se recuerda en el dispositivo: quien prefiere «Día» o «Lista» en el teléfono ya no tiene que cambiarla cada vez.
  const [searchParams, setSearchParams] = useSearchParams();
  const VIEW_PARAM = { list: "lista", week: "semana", day: "dia" };
  const [savedView, setSavedView] = useState(loadAgendaView);
  const view = { lista: "list", semana: "week", dia: "day" }[searchParams.get("vista")] || savedView;
  const setView = (next) => {
    setSavedView(next);
    saveAgendaView(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (VIEW_PARAM[next]) params.set("vista", VIEW_PARAM[next]);
        else params.delete("vista");
        return params;
      },
      { replace: true },
    );
  };
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  // Día elegido en el calendario: sus citas se listan debajo (en el teléfono los cuadros solo llevan puntitos).
  const [selectedIso, setSelectedIso] = useState(() => isoOf(new Date()));

  const seesAll = advisorId == null;

  // Tras cambiar una cita se vuelve a pedir la lista de citas (lo demás no cambia).
  const load = () => citasQ.reload().catch(() => {});

  const handleDelete = async (cita) => {
    // 1031: se dice cuál es y que borrar no avisa al cliente (para eso está «Cancelar»).
    if (!await confirmDialog(t("agenda.confirmDelete", { title: cita.titulo, when: whenLabel(cita) }))) return;
    await tryAction(() => db.deleteAgendaCita(cita.id));
    load();
  };

  const advisorName = (id) => advisors.find((a) => a.id === id)?.name || "—";
  // Datos de contacto de la cita: el cliente ligado o, si la reservó un visitante desde el sitio, lo que dejó al reservar.
  const contactOf = (cita) => citaContact(cita, clients.find((c) => c.id === cita.client_id) || null);
  const whenLabel = (cita) => {
    const date = new Date(`${cita.fecha}T00:00:00`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
    return cita.hora ? `${date} a las ${cita.hora.slice(0, 5)}` : date;
  };
  const openWhatsApp = (phone, text) => {
    let digits = whatsappDigits(phone);
    if (digits.length === 10) digits = `52${digits}`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const newAt = (fecha, hora) => navigate("/admin/agenda/nueva", { state: { from: "/admin/agenda", prefill: { fecha, hora } } });
  const moveCita = async (id, fecha, hour) => {
    const cita = citas.find((c) => c.id === id);
    if (!cita) return;
    const hora = `${String(hour).padStart(2, "0")}:${String(cita.hora || "00:00").slice(3, 5) || "00"}`;
    if (cita.fecha === fecha && String(cita.hora || "").slice(0, 5) === hora) return;
    const moved = { ...cita, fecha, hora };
    if (!await confirmDialog(t("agenda.moveConfirm", { title: cita.titulo, when: whenLabel(moved) }))) return;
    const { advisor_id, client_id, titulo, actividades } = cita;
    if (!await tryAction(() => db.updateAgendaCita(id, { advisor_id, client_id, titulo, actividades, fecha, hora }), t("common.saveError"))) return;
    load();
    const contact = contactOf(cita);
    if (contact.phone && await confirmDialog(t("agenda.moveNotify"))) {
      openWhatsApp(contact.phone, t("agenda.movedText", { name: contact.name.split(/\s+/)[0], title: cita.titulo, when: whenLabel(moved), advisor: advisorName(cita.advisor_id) }));
    }
  };
  // 1034: al tocar una solicitud se abre la lista ya puesta en ella.
  const [focusId, setFocusId] = useState(null);
  const openRequestInList = (cita) => {
    setFocusId(cita.id);
    setRange("");
    setView("list");
  };

  // Recordatorio manual por WhatsApp al cliente (funciona sin esperar el aviso automático).
  const remind = (cita) => {
    const contact = contactOf(cita);
    const place = cita.lugar ? `\n${t("agenda.reminderPlace", { place: cita.lugar })}\n${mapsUrl(cita.lugar)}` : "";
    const text = t("agenda.reminderText", { name: contact.name.split(/\s+/)[0], title: cita.titulo, when: whenLabel(cita), advisor: advisorName(cita.advisor_id) }) + place;
    // 1041: con el enlace para cambiar la hora o cancelar.
    const link = visitLink(cita, siteOrigin());
    openWhatsApp(contact.phone, link ? `${text}\n${t("agenda.reminderLink", { link })}` : text);
  };

  // Manda por WhatsApp el enlace de la visita (confirmar, cambiar o cancelar) sin depender del correo del cliente.
  const sendLink = (cita, link) => {
    const contact = contactOf(cita);
    openWhatsApp(contact.phone, t(visitLinkTextKey(cita), { name: contact.name.split(/\s+/)[0], title: cita.titulo, when: whenLabel(cita), advisor: advisorName(cita.advisor_id), link }));
  };

  // Solicitud de visita sin asesor: el cliente pidió un día y una hora y la ven todos los asesores. Un asesor la
  // toma para sí; administración (sin asesor vinculado) la asigna a quien elija. Gana la primera persona que llega.
  const takeRequest = async (cita, chosenId) => {
    if (!chosenId) return;
    if (!await confirmDialog(t(seesAll ? "agenda.assignConfirm" : "agenda.takeConfirm", { when: whenLabel(cita), name: advisorName(chosenId) }))) return;
    setBusyId(cita.id);
    try {
      const res = await db.claimVisitRequest(cita.id, { advisorId: chosenId });
      if (res?.error) notify(t(res.error === "already_taken" || res.error === "not_found" ? "agenda.alreadyTaken" : "agenda.takeError"));
    } catch {
      notify(t("agenda.takeError"));
    }
    setBusyId(null);
    load();
  };

  // Escribirle al cliente antes de tomar la solicitud (para ponerse de acuerdo en el horario).
  const writeClient = (cita) => {
    const contact = contactOf(cita);
    openWhatsApp(contact.phone, t("agenda.requestText", { name: contact.name.split(/\s+/)[0], title: cita.titulo, when: whenLabel(cita) }));
  };

  // 434: cancelar de un jalón esta cita y las siguientes de su serie que siguen confirmadas (cada una queda cancelada por separado).
  const cancelSeries = async (cita) => {
    const targets = cancellableFromHere(cita, citas);
    const reason = await promptDialog(t("agenda.repeat.cancelPrompt", { count: targets.length }));
    if (reason === null) return;
    setBusyId(cita.id);
    const alive = [];
    for (const target of targets) {
      try {
        await db.setAgendaCitaStatus(target.id, "cancelada", { reason });
      } catch {
        alive.push(target);
      }
    }
    // 1028: si alguna no se pudo cancelar se dice cuáles siguen en pie.
    if (alive.length) notify(t("agenda.repeat.stillAlive", { list: alive.map(whenLabel).join("; ") }));
    else notify(t("agenda.repeat.cancelled", { count: targets.length }));
    setBusyId(null);
    load();
  };

  // Cerrar una cita (realizada / no asistió), cancelarla o reactivarla. Al cancelar
  // se pide el motivo (opcional) y se ofrece avisarle al cliente por WhatsApp.
  const changeStatus = async (cita, status) => {
    let reason = "";
    if (status === "cancelada") {
      reason = await promptDialog(t("agenda.cancelReasonPrompt"));
      if (reason === null) return;
    }
    setBusyId(cita.id);
    try {
      await db.setAgendaCitaStatus(cita.id, status, { reason });
    } catch (err) {
      notify(err.message || t("agenda.statusError"));
      setBusyId(null);
      return;
    }
    setBusyId(null);
    // Al cerrar una visita como realizada se ofrece registrarla (así alimenta el informe de la propiedad).
    if (status === "realizada" && canLogVisits && canRegisterVisit(cita) && !visitByCita.has(cita.id) && await confirmDialog(t("agenda.registerVisitPrompt"))) {
      registerVisit(cita);
      return;
    }
    if (status === "cancelada") {
      const contact = contactOf(cita);
      // Una visita reservada desde el sitio con correo: el cliente ya recibe el aviso por correo (trigger
      // notify_visit_email); aquí solo se ofrece, además, avisarle por WhatsApp.
      const emailed = isFromSite(cita) && contact.email;
      if (contact.phone && await confirmDialog(t(emailed ? "agenda.notifyCancelledEmailed" : "agenda.notifyCancelled"))) {
        openWhatsApp(contact.phone, t("agenda.cancelledText", { name: contact.name.split(/\s+/)[0], title: cita.titulo, when: whenLabel(cita), advisor: advisorName(cita.advisor_id) }));
      }
    }
    load();
  };

  // Archivo .ics de la cita: se abre en el calendario del teléfono y avisa 1 h y 15 min antes.
  const addToCalendar = (cita) => {
    const client = clients.find((c) => c.id === cita.client_id);
    const content = citaToIcs(cita, { clientName: client?.name, clientPhone: client?.phone, advisorName: advisorName(cita.advisor_id) });
    downloadIcs(`cita-${cita.fecha}.ics`, content);
  };

  // Visita ya registrada de cada cita (agenda_citas ↔ property_visits.cita_id).
  const visitByCita = new Map(visits.filter((v) => v.cita_id).map((v) => [v.cita_id, v]));
  const feedbackByCita = new Map((feedbackQ.data ?? []).map((f) => [f.cita_id, f]));
  const canLogVisits = hasSection("visitas");
  // "Registrar visita": abre el formulario ya prellenado con los datos de la cita.
  const registerVisit = (cita) =>
    navigate("/admin/visitas/nueva", { state: { from: "/admin/agenda", prefill: citaToVisitPrefill(cita, clients.find((c) => c.id === cita.client_id) || null) } });

  const propertyOf = (id) => (id ? properties.find((p) => p.id === id) || null : null);

  const visibleCitas = useMemo(() => {
    const byStatus = {
      active: (c) => citaStatus(c) !== "cancelada",
      pending: (c) => isPending(c),
      open: (c) => isOpenRequest(c),
      cancelled: (c) => citaStatus(c) === "cancelada",
      all: () => true,
    }[statusFilter];
    return citas.filter((c) => byStatus(c) && (!seesAll || !advisorFilter || c.advisor_id === advisorFilter) && (!kindFilter || citaKind(c) === kindFilter));
  }, [citas, seesAll, advisorFilter, statusFilter, kindFilter]);
  const listCitas = useMemo(() => visibleCitas.filter((c) => inRange(c.fecha, range)), [visibleCitas, range]);

  useEffect(() => {
    try {
      localStorage.setItem("acl:agenda-filter:advisor", advisorFilter);
      localStorage.setItem("acl:agenda-filter:status", statusFilter);
    } catch {
      // Sin almacenamiento: se recuerdan mientras la pantalla siga abierta.
    }
  }, [advisorFilter, statusFilter]);

  const citasByDate = useMemo(() => {
    const map = new Map();
    visibleCitas.forEach((c) => {
      if (!map.has(c.fecha)) map.set(c.fecha, []);
      map.get(c.fecha).push(c);
    });
    map.forEach((list) => list.sort((a, b) => (a.hora || "").localeCompare(b.hora || "")));
    return map;
  }, [visibleCitas]);

  const weeks = useMemo(() => monthMatrix(cursor.year, cursor.month), [cursor]);
  const weekdayLabels = useMemo(() => WEEKDAY_SAMPLE.map((d) => d.toLocaleDateString(i18n.language?.startsWith("en") ? "en-US" : "es-MX", { weekday: "short" })), [i18n.language]);
  const monthTitle = formatIsoDate(`${cursor.year}-${pad2(cursor.month + 1)}-01`, i18n.language, { month: "long", year: "numeric" });
  const todayIso = isoOf(new Date());

  const changeMonth = (delta) => {
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };
  const goToday = () => {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
    setSelectedIso(isoOf(now));
  };
  const selectDay = (date) => {
    setSelectedIso(isoOf(date));
    if (date.getMonth() !== cursor.month || date.getFullYear() !== cursor.year) setCursor({ year: date.getFullYear(), month: date.getMonth() });
  };
  const selectedCitas = citasByDate.get(selectedIso) || [];
  // Semana y día: se navega de 7 en 7 o de 1 en 1 días a partir del día elegido.
  const gridDays = view === "week" ? weekDays(selectedIso) : [selectedIso];
  const stepGrid = (dir) => setSelectedIso((iso) => shiftIso(iso, dir * (view === "week" ? 7 : 1)));
  const gridDayLabel = (iso) => formatIsoDate(iso, i18n.language, { weekday: "short", day: "numeric", month: "short" });
  const gridTitle =
    view === "week"
      ? `${formatIsoDate(gridDays[0], i18n.language, { day: "numeric", month: "short" })} – ${formatIsoDate(gridDays[6], i18n.language, { day: "numeric", month: "short", year: "numeric" })}`
      : formatIsoDate(selectedIso, i18n.language, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const selectedTitle = formatIsoDate(selectedIso, i18n.language, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <div className="admin-header">
        <h1>{seesAll ? t("agenda.allAgendas") : t("agenda.myAgenda")}</h1>
        <div className="admin-header__actions">
          <div className="agenda-view-toggle" role="group" aria-label={t("agenda.viewToggle")}>
            <button type="button" className={`btn btn-sm ${view === "calendar" ? "btn-primary" : "btn-outline"}`} aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>
              {t("agenda.viewCalendar")}
            </button>
            <button type="button" className={`btn btn-sm ${view === "week" ? "btn-primary" : "btn-outline"}`} aria-pressed={view === "week"} onClick={() => setView("week")}>
              {t("agenda.viewWeek")}
            </button>
            <button type="button" className={`btn btn-sm ${view === "day" ? "btn-primary" : "btn-outline"}`} aria-pressed={view === "day"} onClick={() => setView("day")}>
              {t("agenda.viewDay")}
            </button>
            <button type="button" className={`btn btn-sm ${view === "list" ? "btn-primary" : "btn-outline"}`} aria-pressed={view === "list"} onClick={() => setView("list")}>
              {t("agenda.viewList")}
            </button>
          </div>
          <Link to="/admin/agenda/nueva" className="btn btn-primary">
            {t("agenda.newAppointment")}
          </Link>
        </div>
      </div>

      <ul className="agenda-kind-legend" aria-label={t("agenda.kind.legend")}>
        {CITA_KINDS.map((kind) => (
          <li key={kind} className={`agenda-kind agenda-kind--${kind}`}>
            <button type="button" aria-pressed={kindFilter === kind} onClick={() => setKindFilter((prev) => (prev === kind ? "" : kind))}>{t(`agenda.kind.${kind}`)}</button>
          </li>
        ))}
      </ul>

      <div className="agenda-filters">
        {seesAll && (
          <div className="form-field">
            <label htmlFor="agenda-advisor-filter">{t("agenda.advisorFilter")}</label>
            <select id="agenda-advisor-filter" value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)}>
              <option value="">{t("agenda.allAdvisorsOption")}</option>
              {advisors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {view === "list" && (
          <div className="form-field">
            <label htmlFor="agenda-range">{t("agenda.range")}</label>
            <select id="agenda-range" value={range} onChange={(e) => setRange(e.target.value)}>
              <option value="">{t("agenda.ranges.all")}</option>
              {RANGES.map((key) => (
                <option key={key} value={key}>{t(`agenda.ranges.${key}`)}</option>
              ))}
            </select>
          </div>
        )}
        <div className="form-field">
          <label htmlFor="agenda-status-filter">{t("agenda.statusFilter")}</label>
          <select id="agenda-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            {["active", "pending", "open", "cancelled", "all"].map((key) => (
              <option key={key} value={key}>
                {t(`agenda.statusFilters.${key}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {view === "list" ? (
        <div className="card admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("agenda.date")}</th>
                <th>{t("agenda.titleField")}</th>
                {seesAll && <th>{t("agenda.advisor")}</th>}
                <th>{t("agenda.client")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={seesAll ? 5 : 4}><LoadingState variant="rows" /></td>
                </tr>
              ) : listCitas.length === 0 ? (
                <tr>
                  <td colSpan={seesAll ? 5 : 4}>{t("agenda.noAppointments")}</td>
                </tr>
              ) : (
                listCitas.map((cita) => {
                  const status = citaStatus(cita);
                  const contact = contactOf(cita);
                  const property = propertyOf(cita.property_id);
                  const link = status === "confirmada" ? visitLink(cita, siteOrigin()) : "";
                  const open = isOpenRequest(cita);
                  return (
                  <tr key={cita.id} ref={focusId === cita.id ? (el) => el?.scrollIntoView({ block: "center" }) : undefined} data-focused={focusId === cita.id || undefined} className={status === "cancelada" ? "agenda-row--cancelled" : open ? "agenda-row--request" : undefined}>
                    <td>
                      {new Date(`${cita.fecha}T00:00:00`).toLocaleDateString(i18n.language)}
                      {cita.hora ? ` · ${cita.hora.slice(0, 5)}` : ""}
                    </td>
                    <td className="agenda-cell--wrap">
                      <span className="agenda-row__title">{cita.titulo}</span>
                      <div className="agenda-chips">
                        <span className={`agenda-chip agenda-kind agenda-kind--${citaKind(cita)}`}>{t(`agenda.kind.${citaKind(cita)}`)}</span>
                        {status !== "confirmada" && <span className={`agenda-chip agenda-chip--${status}`}>{t(`agenda.status.${status}`)}</span>}
                        {isFromSite(cita) && <span className="agenda-chip agenda-chip--site">{t("agenda.fromSite")}</span>}
                        {isFromSite(cita) && isPending(cita) && (
                          <span className={`agenda-chip ${cita.client_confirmed_at ? "agenda-chip--ok" : "agenda-chip--warn"}`}>
                            {cita.client_confirmed_at ? t("agenda.clientConfirmed") : t("agenda.clientUnconfirmed")}
                          </span>
                        )}
                        {cita.reschedule_count > 0 && <span className="agenda-chip">{t("agenda.rescheduled", { count: cita.reschedule_count })}</span>}
                        {seriesPosition(cita, citas) && (
                          <span className="agenda-chip agenda-chip--series" data-testid="series-chip">
                            {t("agenda.repeat.position", seriesPosition(cita, citas))}
                          </span>
                        )}
                      </div>
                      {open && <div className="form-hint">{t("agenda.requestHint")}</div>}
                      {status === "cancelada" && cita.cancelled_by && (
                        <div className="form-hint">
                          {t(`agenda.cancelledBy.${cita.cancelled_by}`)}
                          {cita.cancelled_reason ? ` — ${cita.cancelled_reason}` : ""}
                        </div>
                      )}
                      {property && (
                        <div className="form-hint">
                          🏠{" "}
                          <a href={propertyPath(property)} target="_blank" rel="noopener noreferrer">
                            {property.title}
                          </a>
                        </div>
                      )}
                      {(visitByCita.has(cita.id) || (cita.prospecto_id && hasSection("prospectos"))) && (
                        <div className="form-hint">
                          {visitByCita.has(cita.id) && (
                            <Link to={`/admin/visitas/${visitByCita.get(cita.id).id}`}>✔ {t("agenda.visitRegistered")}</Link>
                          )}
                          {visitByCita.has(cita.id) && cita.prospecto_id && hasSection("prospectos") && " · "}
                          {cita.prospecto_id && hasSection("prospectos") && <Link to={`/admin/prospectos/${cita.prospecto_id}`}>{t("agenda.viewProspect")}</Link>}
                        </div>
                      )}
                      {feedbackByCita.has(cita.id) && (
                        <div className="agenda-feedback">
                          <span aria-label={t("surveyAdmin.ratingAria", { rating: feedbackByCita.get(cita.id).rating })}>
                            {"★".repeat(feedbackByCita.get(cita.id).rating)}
                            <span className="agenda-feedback__off">{"★".repeat(5 - feedbackByCita.get(cita.id).rating)}</span>
                          </span>{" "}
                          {feedbackByCita.get(cita.id).comment ? `“${feedbackByCita.get(cita.id).comment}”` : t("surveyAdmin.noComment")}
                        </div>
                      )}
                      {cita.lugar && (
                        <div className="form-hint">
                          📍 {cita.lugar} ·{" "}
                          <a href={mapsUrl(cita.lugar)} target="_blank" rel="noopener noreferrer">
                            {t("agenda.directions")}
                          </a>
                        </div>
                      )}
                    </td>
                    {seesAll && <td>{open ? t("agenda.noAdvisorChip") : advisorName(cita.advisor_id)}</td>}
                    <td>
                      {contact.name || t("agenda.noClient")}
                      {contact.phone && <div className="form-hint">{contact.phone}</div>}
                    </td>
                    <td>
                      <div className="agenda-actions">
                      {open && !seesAll && advisorId && (
                        <button type="button" className="btn btn-primary btn-sm" disabled={busyId === cita.id} onClick={() => takeRequest(cita, advisorId)} title={t("agenda.takeTitle")}>
                          {t("agenda.take")}
                        </button>
                      )}
                      {open && seesAll && (
                        <span className="agenda-assign">
                          <select aria-label={t("agenda.assignLabel")} value={assignPick[cita.id] || ""} onChange={(e) => setAssignPick((prev) => ({ ...prev, [cita.id]: e.target.value }))}>
                            <option value="">{t("agenda.assignPick")}</option>
                            {advisors.filter((a) => a.active !== false).map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                          <button type="button" className="btn btn-primary btn-sm" disabled={busyId === cita.id || !assignPick[cita.id]} onClick={() => takeRequest(cita, assignPick[cita.id])}>
                            {t("agenda.assign")}
                          </button>
                        </span>
                      )}
                      {open && contact.phone && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => writeClient(cita)}>
                          {t("agenda.writeClient")}
                        </button>
                      )}
                      {!open && (
                        <>
                      <Link to={`/admin/agenda/${cita.id}`} className="btn btn-outline btn-sm">
                        {t("common.edit")}
                      </Link>
                        </>
                      )}
                      {contact.phone && status === "confirmada" && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => remind(cita)}>
                          {t("agenda.remindClient")}
                        </button>
                      )}
                      {status === "realizada" && canLogVisits && canRegisterVisit(cita) && !visitByCita.has(cita.id) && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => registerVisit(cita)}>
                          {t("agenda.registerVisit")}
                        </button>
                      )}
                      {statusActions(cita).map((next) => (
                        <button
                          key={next}
                          type="button"
                          className={`btn btn-sm ${next === "cancelada" ? "btn-outline agenda-action--cancel" : "btn-outline"}`}
                          disabled={busyId === cita.id}
                          onClick={() => changeStatus(cita, next)}
                        >
                          {t(`agenda.statusActions.${next}`)}
                        </button>
                      ))}
                      <RowMore>
                      {!open && (
                        <>
                      <Link to={`/admin/agenda/${cita.id}/expedientes`} className="btn btn-outline btn-sm">
                        {t("agenda.expedientes")}
                      </Link>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => addToCalendar(cita)} title={t("agenda.addToCalendarTitle")}>
                        {t("agenda.addToCalendar")}
                      </button>
                        </>
                      )}
                      {link && contact.phone && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => sendLink(cita, link)}>
                          {t("visitLink.send")}
                        </button>
                      )}
                      {link && <CopyVisitLinkButton link={link} />}
                      {cancellableFromHere(cita, citas).length > 1 && (
                        <button type="button" className="btn btn-outline btn-sm agenda-action--cancel" disabled={busyId === cita.id} onClick={() => cancelSeries(cita)}>
                          {t("agenda.repeat.cancelFromHere", { count: cancellableFromHere(cita, citas).length })}
                        </button>
                      )}
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(cita)}>
                        {t("common.delete")}
                      </button>
                      </RowMore>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : view === "week" || view === "day" ? (
        <div className="card agenda-calendar">
          <div className="agenda-calendar__nav">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => stepGrid(-1)} aria-label={t(view === "week" ? "agenda.prevWeek" : "agenda.prevDay")}>
              ‹
            </button>
            <strong className="agenda-calendar__title">{gridTitle}</strong>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => stepGrid(1)} aria-label={t(view === "week" ? "agenda.nextWeek" : "agenda.nextDay")}>
              ›
            </button>
            <button type="button" className="btn btn-outline btn-sm agenda-calendar__today" onClick={goToday}>
              {t("agenda.today")}
            </button>
          </div>
          {loading ? (
            <LoadingState variant="lines" />
          ) : (
            <AgendaTimeGrid
              days={gridDays}
              citasByDate={citasByDate}
              todayIso={todayIso}
              dayLabel={gridDayLabel}
              contactName={(cita) => contactOf(cita).name}
              onOpenRequest={openRequestInList}
              onNewAt={newAt}
              onMove={moveCita}
            />
          )}
        </div>
      ) : (
        <div className="card agenda-calendar">
          <div className="agenda-calendar__nav">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => changeMonth(-1)} aria-label={t("agenda.prevMonth")}>
              ‹
            </button>
            <strong className="agenda-calendar__title">{monthTitle}</strong>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => changeMonth(1)} aria-label={t("agenda.nextMonth")}>
              ›
            </button>
            <button type="button" className="btn btn-outline btn-sm agenda-calendar__today" onClick={goToday}>
              {t("agenda.today")}
            </button>
          </div>

          <div className="agenda-calendar__weekdays">
            {weekdayLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="agenda-calendar__grid">
            {weeks.map((week, wi) => (
              <div className="agenda-calendar__week" key={wi}>
                {week.map((date) => {
                  const iso = isoOf(date);
                  const inMonth = date.getMonth() === cursor.month;
                  const dayCitas = citasByDate.get(iso) || [];
                  const shown = dayCitas.slice(0, MAX_CHIPS_PER_DAY);
                  const selected = iso === selectedIso;
                  return (
                    <div
                      key={iso}
                      className={`agenda-calendar__day${inMonth ? "" : " agenda-calendar__day--out"}${iso === todayIso ? " agenda-calendar__day--today" : ""}${selected ? " agenda-calendar__day--selected" : ""}`}
                    >
                      <button
                        type="button"
                        className="agenda-calendar__day-btn"
                        aria-pressed={selected}
                        aria-label={`${formatIsoDate(iso, i18n.language, { weekday: "long", day: "numeric", month: "long" })}${dayCitas.length ? ` · ${t("agenda.dayCount", { count: dayCitas.length })}` : ""}`}
                        onClick={() => selectDay(date)}
                      >
                        <span className="agenda-calendar__day-number">{date.getDate()}</span>
                        {dayCitas.length > 0 && (
                          <span className="agenda-calendar__dots" aria-hidden="true">
                            {dayCitas.slice(0, MAX_CHIPS_PER_DAY).map((cita) => (
                              <span key={cita.id} className={`agenda-calendar__dot agenda-calendar__dot--${citaStatus(cita)}`} />
                            ))}
                            {dayCitas.length > MAX_CHIPS_PER_DAY && <span className="agenda-calendar__dots-more">+{dayCitas.length - MAX_CHIPS_PER_DAY}</span>}
                          </span>
                        )}
                      </button>
                      <div className="agenda-calendar__chips">
                        {shown.map((cita) => (
                          <Link key={cita.id} to={`/admin/agenda/${cita.id}`} className={`agenda-calendar__chip agenda-calendar__chip--${citaKind(cita)}`} title={`${t(`agenda.kind.${citaKind(cita)}`)}: ${cita.titulo}`}>
                            {cita.hora ? `${cita.hora.slice(0, 5)} · ` : ""}
                            {cita.titulo}
                          </Link>
                        ))}
                        {dayCitas.length > shown.length && (
                          <button type="button" className="agenda-calendar__more" onClick={() => selectDay(date)}>
                            {t("agenda.moreAppointments", { count: dayCitas.length - shown.length })}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <section className="agenda-day" aria-live="polite">
            <h2 className="agenda-day__title">{selectedTitle}</h2>
            {loading ? (
              <LoadingState variant="lines" />
            ) : selectedCitas.length === 0 ? (
              <p className="form-hint">{t("agenda.noAppointmentsDay")}</p>
            ) : (
              <ul className="agenda-day__list">
                {selectedCitas.map((cita) => {
                  const status = citaStatus(cita);
                  const open = isOpenRequest(cita);
                  const contact = contactOf(cita);
                  const body = (
                    <>
                      <span className="agenda-day__time">{cita.hora ? cita.hora.slice(0, 5) : "—"}</span>
                      <span className="agenda-day__info">
                        <span className={`agenda-day__name${status === "cancelada" ? " agenda-day__name--cancelled" : ""}`}>{cita.titulo}</span>
                        <span className="form-hint">
                          {contact.name || t("agenda.noClient")}
                          {seesAll && ` · ${open ? t("agenda.noAdvisorChip") : advisorName(cita.advisor_id)}`}
                        </span>
                        {status !== "confirmada" && <span className={`agenda-chip agenda-chip--${status}`}>{t(`agenda.status.${status}`)}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={cita.id}>
                      {open ? (
                        <button type="button" className="agenda-day__item" onClick={() => openRequestInList(cita)}>
                          {body}
                        </button>
                      ) : (
                        <Link to={`/admin/agenda/${cita.id}`} className="agenda-day__item">
                          {body}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => newAt(selectedIso, "")}>
              {t("agenda.newThisDay")}
            </button>
            <button type="button" className="btn btn-outline btn-sm agenda-day__all" onClick={() => setView("list")}>
              {t("agenda.seeActions")}
            </button>
          </section>
        </div>
      )}
      <AgendaFeedCard />
    </div>
  );
}
