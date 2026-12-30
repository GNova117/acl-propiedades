import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/useAuth.js";
import { db } from "./dataStore";
import { activeCitas } from "./agendaCitas";
import { daysSince, followUpState, todayISO, unattendedAge, unattendedState } from "./prospects";
import { signingAgeDays, signingNeedsReminder } from "./signing";
import { postsaleDue } from "./postsale";
import { contractsNeedingAttention } from "./contracts";
import { holdsNeedingAttention } from "./offers";
import { useLiveRefresh } from "./liveUpdates";
import { unattendedMessages } from "./messageFollowup";
import { unreadUpdates } from "./siteUpdatesUnread";
import { isReportSent, monthLabel, previousMonthValue, reportableProperties } from "./visitMonthly";

const KEY_LATE_DAYS = 2; // una llave con 2 días o más fuera se marca como atrasada
const STALE_DAYS = 15; // propiedad disponible sin visitas en este tiempo
const MAX_LINES = 3;

// Cálculo de "pendientes de hoy" — compartido por el bloque del Panel
// principal (PendingToday) y la campana de notificaciones del topbar
// (NotificationBell), para no traer los mismos datos dos veces ni
// arriesgar que se desincronicen los criterios de cada aviso.
export function usePendingToday() {
  const { t, i18n } = useTranslation();
  const { hasSection, advisorId, session } = useAuth();
  const [items, setItems] = useState(null);
  // Llega un mensaje o prospecto nuevo → se vuelve a calcular (con un retardo para juntar ráfagas).
  const liveTick = useLiveRefresh(["contact_messages", "prospectos", "client_intake_links"], { delayMs: 1500 });
  const sectionsKey = ["mensajes", "agenda", "visitas", "secretaria", "prospectos", "propiedades", "documentos_legales", "clientes", "novedades"].map((s) => hasSection(s)).join();

  useEffect(() => {
    let cancelled = false;
    const today = todayISO();
    const settle = (section, load) => (hasSection(section) ? load().catch(() => null) : Promise.resolve(null));

    Promise.all([
      settle("mensajes", () => db.getContactMessages()),
      settle("agenda", () => db.getAgendaCitas()),
      settle("visitas", () => db.getVisits()),
      settle("secretaria", () => db.getSecretariaLog("keys")),
      settle("prospectos", () => db.getProspects()),
      settle("propiedades", () => db.getProperties({})),
      settle("documentos_legales", () => db.getSigningRequests()),
      settle("prospectos", () => db.getProspectStageHistory()),
      settle("clientes", () => db.getClientIntakeLinks()),
      settle("novedades", () => Promise.all([db.getSiteUpdates(), db.getSiteUpdatesSeen()])),
      settle("propiedades", () => db.getPropertyContracts()),
      settle("propiedades", () => Promise.all([db.getPropertyHolds(), db.getDevelopmentHolds()])),
      settle("visitas", () => Promise.resolve(db.getReportSends(previousMonthValue()))),
    ]).then(([messages, citas, visits, keys, prospects, properties, signings, stageHistory, intakes, news, contracts, holds, reportSends]) => {
      if (cancelled) return;
      const list = [];

      if (messages) {
        const fresh = messages.filter((m) => (m.status || "nuevo") === "nuevo");
        // 429: los que llevan 2 h o más sin atender ponen el aviso en rojo, y los más viejos van primero.
        const late = unattendedMessages(fresh);
        const ordered = late.length ? [...late, ...fresh.filter((m) => !late.includes(m))] : fresh;
        if (fresh.length) {
          list.push({
            key: "messages",
            count: fresh.length,
            to: "/admin/mensajes",
            tone: late.length ? "warn" : undefined,
            note: late.length ? t("pending.messagesLate", { count: late.length }) : null,
            lines: ordered.slice(0, MAX_LINES).map((m) => m.name || m.email),
          });
        }
      }

      // 930: apartados que vencen y contratos de intermediación por terminar, con su fecha.
      const titleOf = (id) => (properties || []).find((p) => p.id === id)?.title || "—";
      if (holds) {
        const due = holdsNeedingAttention(holds.flat().filter((h) => advisorId == null || h.advisor_id === advisorId));
        if (due.length) list.push({ key: "holds", count: due.length, to: "/admin/mi-dia", tone: "warn", lines: due.slice(0, MAX_LINES).map(({ hold }) => `${hold.buyer_name} · ${hold.due_date}`) });
      }
      if (contracts) {
        const due = contractsNeedingAttention(contracts);
        if (due.length) list.push({ key: "contracts", count: due.length, to: "/admin/propiedades", tone: "warn", lines: due.slice(0, MAX_LINES).map(({ contract }) => `${titleOf(contract.property_id)} · ${contract.expires_on}`) });
      }

      // 471: Novedades del sitio que esta persona aún no ha leído.
      if (news) {
        const unread = unreadUpdates(news[0], news[1], session?.user?.email);
        if (unread.length) list.push({ key: "news", count: unread.length, to: "/admin/novedades", tone: "info", lines: unread.slice(0, MAX_LINES).map((u) => u.title) });
      }

      // Clientes que ya llenaron su enlace de registro y nadie ha abierto todavía. Un asesor ve los de sus propios enlaces; la oficina
      // (sin asesor vinculado) ve todos.
      if (intakes) {
        const filled = intakes.filter((l) => l.submitted_at && !l.seen_at && (advisorId == null || l.advisor_id === advisorId)).sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at)));
        if (filled.length) list.push({ key: "intakes", count: filled.length, to: "/admin/clientes?registros=1", tone: "info", lines: filled.slice(0, MAX_LINES).map((l) => l.client_name || l.label || "—") });
      }

      if (citas) {
        const todays = activeCitas(citas).filter((c) => c.fecha === today).sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));
        if (todays.length) list.push({ key: "agenda", count: todays.length, to: "/admin/agenda", lines: todays.slice(0, MAX_LINES).map((c) => [c.hora, c.titulo].filter(Boolean).join(" · ")) });
      }

      if (visits) {
        const todays = visits.filter((v) => String(v.visited_at).slice(0, 10) === today || daysSince(v.visited_at) === 0);
        if (todays.length) list.push({ key: "visits", count: todays.length, to: "/admin/visitas", tone: "info", lines: [] });
      }

      if (keys) {
        const out = keys.filter((k) => !k.returned_at);
        if (out.length) {
          const late = out.filter((k) => (daysSince(k.logged_at) ?? 0) >= KEY_LATE_DAYS);
          const shown = (late.length ? late : out).slice(0, MAX_LINES);
          list.push({
            key: "keys",
            count: out.length,
            to: "/admin/secretaria",
            tone: late.length ? "warn" : "info",
            note: late.length ? t("pending.keysLate", { count: late.length }) : null,
            lines: shown.map((k) => `${k.key_label} · ${k.receiver_name} (${t("pending.daysOut", { count: daysSince(k.logged_at) ?? 0 })})`),
          });
        }
      }

      if (signings) {
        // Contratos que llevan 3 días o más sin firmarse y a los que hoy toca recordarles
        // (si ya se les recordó hace menos de 2 días, no se vuelve a listar).
        const waiting = signings.filter((s) => signingNeedsReminder(s)).sort((a, b) => signingAgeDays(b) - signingAgeDays(a));
        if (waiting.length) {
          list.push({
            key: "signatures",
            count: waiting.length,
            to: "/admin/firmas",
            tone: "warn",
            lines: waiting.slice(0, MAX_LINES).map((s) => `${s.signer_name} — ${t("pending.daysOut", { count: signingAgeDays(s) })}`),
          });
        }
      }

      if (prospects) {
        const overdue = prospects.filter((p) => followUpState(p) === "overdue");
        const dueToday = prospects.filter((p) => followUpState(p) === "today");
        const due = [...overdue, ...dueToday];
        if (due.length) {
          list.push({ key: "followups", count: due.length, to: "/admin/prospectos", tone: overdue.length ? "warn" : "info", lines: due.slice(0, MAX_LINES).map((p) => p.name) });
        }
        // Posventa: cerrados hace 30 días o 6 meses a los que aún no se les escribe.
        const postsale = prospects.map((p) => ({ p, due: postsaleDue(p, stageHistory || []) })).filter((x) => x.due).sort((a, b) => b.due.since - a.due.since);
        if (postsale.length) {
          list.push({
            key: "postsale",
            count: postsale.length,
            to: "/admin/prospectos",
            lines: postsale.slice(0, MAX_LINES).map(({ p, due }) => `${p.name} — ${t("pending.daysOut", { count: due.since })}`),
          });
        }
        // Los que llegaron solos y llevan más de 4 h sin contacto ("late") ponen el
        // aviso en rojo; los más viejos van primero porque son los más urgentes.
        const untouched = prospects
          .filter((p) => p.stage === "nuevo" && !p.last_contact_at)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        if (untouched.length) {
          const late = untouched.filter((p) => unattendedState(p)?.level === "late");
          list.push({
            key: "newProspects",
            count: untouched.length,
            to: "/admin/prospectos",
            tone: late.length ? "warn" : undefined,
            note: late.length ? t("pending.unattendedLate", { count: late.length }) : null,
            lines: untouched.slice(0, MAX_LINES).map((p) => {
              const state = unattendedState(p);
              if (!state) return p.name;
              const age = unattendedAge(state.hours);
              return `${p.name} — ${t(age.unit === "hours" ? "pending.hoursOut" : "pending.daysOut", { count: age.count })}`;
            }),
          });
        }
      }

      // Sin visitas en 15 días solo tiene sentido para quien ve las visitas de
      // todos: un asesor ve únicamente las suyas y marcaría de más.
      if (properties && visits && advisorId == null) {
        const lastVisit = new Map();
        for (const v of visits) {
          const prev = lastVisit.get(v.property_id);
          if (!prev || v.visited_at > prev) lastVisit.set(v.property_id, v.visited_at);
        }
        const stale = properties.filter((p) => {
          if (p.status !== "disponible" || p.active === false) return false;
          if ((daysSince(p.created_at) ?? 0) < STALE_DAYS) return false;
          const last = lastVisit.get(p.id);
          return !last || (daysSince(last) ?? 0) >= STALE_DAYS;
        });
        if (stale.length) list.push({ key: "stale", count: stale.length, to: "/admin/visitas", lines: stale.slice(0, MAX_LINES).map((p) => p.title) });
      }

      // Recordatorio mensual: los informes para los propietarios del mes que acaba
      // de pasar. Solo para quien ve las visitas de todos (el informe junta las de
      // todos los asesores) y mientras falte marcar alguno como enviado.
      if (properties && visits && advisorId == null) {
        const month = previousMonthValue();
        const shared = new Set(reportSends || []);
        const missing = reportableProperties(properties, visits, month).filter((p) => !shared.has(p.id) && !isReportSent(month, p.id));
        if (missing.length) {
          list.push({
            key: "monthlyReports",
            count: missing.length,
            to: `/admin/visitas/informes?mes=${month}`,
            tone: "info",
            note: monthLabel(month, i18n.language),
            lines: missing.slice(0, MAX_LINES).map((p) => p.title),
          });
        }
      }

      setItems(list);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionsKey, liveTick]);

  return { items, sectionsKey };
}
