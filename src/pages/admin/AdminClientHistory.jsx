import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN, whatsappDigits } from "../../lib/format";
import { useAuth } from "../../context/useAuth.js";
import "./admin.css";
import "./AdminClientHistory.css";

// Línea de tiempo del cliente: junta en un solo lugar lo que hoy está repartido
// en varias pantallas (mensajes, prospecto, visitas, estimaciones, citas y
// documentos). Solo se consultan los apartados que el rol tiene. Mensajes y
// visitas no están ligados al cliente por id, así que se relacionan por
// teléfono (últimos 10 dígitos) o correo.
const last10 = (v) => {
  const d = whatsappDigits(v);
  return d.length >= 10 ? d.slice(-10) : "";
};

const KIND_CLASS = {
  client: "kind-client",
  message: "kind-message",
  prospect: "kind-prospect",
  visit: "kind-visit",
  valuation: "kind-valuation",
  agenda: "kind-agenda",
  document: "kind-document",
  signing: "kind-signing",
  note: "kind-client",
  request: "kind-signing",
};

export default function AdminClientHistory() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  const [client, setClient] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [kindFilter, setKindFilter] = useState("");
  // 1013: lo que no se pudo leer se dice (antes el historial salía corto y parecía completo).
  const [missing, setMissing] = useState([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const lost = [];
    const read = (kind, load) =>
      load().catch(() => {
        lost.push(kind);
        return [];
      });
    const guarded = (section, kind, load) => (hasSection(section) ? read(kind, load) : Promise.resolve([]));

    (async () => {
      const found = await db.getClientById(id);
      if (cancelled) return;
      if (!found) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setClient(found);

      const [properties, docs, valuations, prospects, messages, visits, citas, signings, notes, credits, appraisals] = await Promise.all([
        read("properties", () => db.getProperties({})),
        guarded("clientes", "document", () => db.getClientDocuments(id)),
        guarded("valuacion", "valuation", () => db.getValuationEstimates()),
        guarded("prospectos", "prospect", () => db.getProspects()),
        guarded("mensajes", "message", () => db.getContactMessages()),
        guarded("visitas", "visit", () => db.getVisits()),
        guarded("agenda", "agenda", () => db.getAgendaCitas()),
        guarded("documentos_legales", "signing", () => db.getSigningRequests()),
        guarded("clientes", "note", () => db.getInternalNotes("client", id)),
        guarded("credito_infonavit", "request", () => db.getSolicitudesCredito()),
        guarded("valuacion", "request", () => db.getSolicitudesAvaluo()),
      ]);
      if (cancelled) return;

      const propertyTitle = (pid) => properties.find((p) => p.id === pid)?.title || "";
      const phone = last10(found.phone);
      const email = String(found.email || "").trim().toLowerCase();
      const isMine = (p, e) => (phone && last10(p) === phone) || (email && String(e || "").trim().toLowerCase() === email);

      const list = [];
      list.push({ id: "client", at: found.created_at, kind: "client", title: t("clientHistory.events.client"), detail: "" });

      for (const m of messages.filter((m) => isMine(m.phone, m.email))) {
        list.push({
          id: `m-${m.id}`,
          at: m.created_at,
          kind: "message",
          title: t(`clientHistory.events.message_${m.channel || "formulario"}`, { defaultValue: t("clientHistory.events.message_formulario") }),
          detail: [propertyTitle(m.property_id), String(m.message || "").split("\n")[0]].filter(Boolean).join(" · "),
          to: `/admin/mensajes?q=${encodeURIComponent(m.name || "")}`,
        });
      }

      for (const p of prospects.filter((p) => p.client_id === id || isMine(p.phone, p.email))) {
        list.push({
          id: `p-${p.id}`,
          at: p.created_at,
          kind: "prospect",
          title: t("clientHistory.events.prospect", { stage: t(`prospects.stages.${p.stage}`) }),
          detail: [t(`prospects.sources.${p.source || "manual"}`), propertyTitle(p.property_id), p.looking_for].filter(Boolean).join(" · "),
          to: `/admin/prospectos/${p.id}`,
        });
        if (p.last_contact_at) {
          list.push({ id: `pc-${p.id}`, at: p.last_contact_at, kind: "prospect", title: t("clientHistory.events.contact"), detail: "", to: `/admin/prospectos/${p.id}` });
        }
      }

      for (const v of visits.filter((v) => last10(v.prospect_phone) && last10(v.prospect_phone) === phone)) {
        list.push({
          id: `v-${v.id}`,
          at: v.visited_at,
          kind: "visit",
          title: t("clientHistory.events.visit", { property: propertyTitle(v.property_id) || "—" }),
          detail: t(`visits.interest.${v.interest}`, { defaultValue: v.interest }),
          to: `/admin/visitas/${v.id}`,
        });
      }

      for (const e of valuations.filter((e) => e.client_id === id)) {
        list.push({
          id: `e-${e.id}`,
          at: e.created_at,
          kind: "valuation",
          title: t("clientHistory.events.valuation"),
          detail: `${formatMXN(e.low)} – ${formatMXN(e.high)}${e.zone_name ? ` · ${e.zone_name}` : ""}`,
          to: "/admin/valuacion",
        });
      }

      // 1014: también las citas agendadas solo con nombre y teléfono.
      for (const c of citas.filter((c) => c.client_id === id || (!c.client_id && isMine(c.contact_phone, c.contact_email)))) {
        list.push({
          id: `a-${c.id}`,
          at: `${c.fecha}T${c.hora || "00:00"}`,
          kind: "agenda",
          title: t("clientHistory.events.agenda", { title: c.titulo }),
          detail: "",
          to: `/admin/agenda/${c.id}`,
        });
      }

      for (const s of signings.filter((s) => s.client_id === id)) {
        list.push({
          id: `s-${s.id}`,
          at: s.signed_at || s.created_at,
          kind: "signing",
          title: t(s.status === "firmado" ? "clientHistory.events.signed" : "clientHistory.events.signingSent", { title: s.title }),
          detail: s.status === "firmado" ? "" : t(`signing.status.${s.status}`),
          to: "/admin/firmas",
        });
      }

      for (const d of docs) {
        list.push({
          id: `d-${d.id}`,
          at: d.captured_at,
          kind: "document",
          title: t("clientHistory.events.document", { type: t(`documentCapture.docTypes.${d.doc_type}`, { defaultValue: d.doc_type }) }),
          detail: "",
          to: `/admin/clientes/${id}/documentos`,
        });
      }

      // 1015: las notas internas también son parte de la historia.
      for (const n of notes) {
        list.push({ id: `n-${n.id}`, at: n.created_at, kind: "note", title: t("clientHistory.events.note"), detail: n.body, to: `/admin/clientes/${id}` });
      }

      // 1015: las solicitudes de crédito y de avalúo hechas a su nombre.
      for (const [items, key, to] of [[credits, "credit", "/admin/solicitud-credito"], [appraisals, "appraisal", "/admin/solicitud-avaluo"]]) {
        for (const r of items.filter((r) => r.cliente_id === id)) {
          list.push({ id: `${key}-${r.id}`, at: r.fecha_creacion, kind: "request", title: t(`clientHistory.events.${key}`), detail: "", to });
        }
      }

      list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      setEvents(list);
      setMissing(lost);
      setLoading(false);
    })().catch(() => {
      if (cancelled) return;
      setMissing(["client"]);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);

  const kinds = useMemo(() => Array.from(new Set(events.map((e) => e.kind))), [events]);
  const shown = kindFilter ? events.filter((e) => e.kind === kindFilter) : events;

  if (notFound) {
    return (
      <div>
        <p>{t("clientHistory.notFound")}</p>
        <Link to="/admin/clientes" className="btn btn-outline">
          {t("common.close")}
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("clientHistory.title")}</h1>
          <p className="form-hint">{client?.name}</p>
        </div>
        <div className="admin-header__actions">
          <Link to={`/admin/clientes/${id}`} className="btn btn-outline">
            {t("common.edit")}
          </Link>
          <Link to="/admin/clientes" className="btn btn-outline">
            {t("common.close")}
          </Link>
        </div>
      </div>

      {kinds.length > 1 && (
        <div className="client-history__filters">
          <button type="button" className={`btn btn-sm ${kindFilter === "" ? "btn-primary" : "btn-outline"}`} onClick={() => setKindFilter("")}>
            {t("clientHistory.all")}
          </button>
          {kinds.map((k) => (
            <button key={k} type="button" className={`btn btn-sm ${kindFilter === k ? "btn-primary" : "btn-outline"}`} onClick={() => setKindFilter(k)}>
              {t(`clientHistory.kinds.${k}`)}
            </button>
          ))}
        </div>
      )}

      {missing.length > 0 && (
        <p className="form-error" role="alert">
          {t("clientHistory.missing", { items: missing.map((k) => (k === "properties" ? t("admin.properties") : t(`clientHistory.kinds.${k}`))).join(", ") })}{" "}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setAttempt((n) => n + 1)}>
            {t("loadError.retry")}
          </button>
        </p>
      )}

      {loading ? (
        <p className="form-hint">…</p>
      ) : (
        <ol className="client-history">
          {shown.map((event) => (
            <li key={event.id} className={`client-history__item ${KIND_CLASS[event.kind]}`}>
              <span className="client-history__dot" aria-hidden="true" />
              <div className="client-history__body">
                <span className="client-history__date">
                  {new Date(event.at).toLocaleString(dateLocale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  <span className="client-history__kind">{t(`clientHistory.kinds.${event.kind}`)}</span>
                </span>
                <strong>{event.title}</strong>
                {event.detail && <span className="form-hint">{event.detail}</span>}
                {event.to && (
                  <Link to={event.to} className="client-history__link">
                    {t("clientHistory.open")}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="form-hint">{t("clientHistory.note")}</p>
    </div>
  );
}
