import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/useAuth.js";
import { db } from "../lib/dataStore";
import { docTypesForClientType } from "../lib/format";
import { dateLocale } from "../lib/dateLocale";

// 1012: de un vistazo, qué busca el cliente, qué le falta entregar, en qué trámite va y cuándo es su próxima cita.
export default function ClientSummary({ client }) {
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  const [data, setData] = useState(null);
  const id = client?.id;

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    const read = (section, load) => (hasSection(section) ? load().catch(() => null) : Promise.resolve(null));
    Promise.all([
      read("prospectos", () => db.getProspects()),
      read("agenda", () => db.getAgendaCitas()),
      read("clientes", () => db.getClientTramite(id)),
      read("clientes", () => db.getClientDocuments(id)),
    ]).then(([prospects, citas, tramite, docs]) => !cancelled && setData({ prospects, citas, tramite, docs }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!data) return null;
  const looking = (data.prospects || []).filter((p) => p.client_id === id && p.looking_for).map((p) => p.looking_for);
  const today = new Date().toISOString().slice(0, 10);
  const next = (data.citas || []).filter((c) => c.client_id === id && c.fecha >= today && c.status !== "cancelada").sort((a, b) => `${a.fecha}${a.hora || ""}`.localeCompare(`${b.fecha}${b.hora || ""}`))[0];
  const missing = data.docs ? docTypesForClientType(client.type).filter((type) => !data.docs.some((d) => d.doc_type === type)) : [];
  const stage = data.tramite?.stage;
  if (!looking.length && !next && !missing.length && !stage) return null;

  return (
    <section className="card client-summary mb-4" aria-label={t("clients.summary.title")}>
      <h2 className="mt-0">{t("clients.summary.title")}</h2>
      <ul className="client-summary__list">
        {looking.length > 0 && <li><strong>{t("clients.summary.looking")}:</strong> {looking.join(" · ")}</li>}
        {stage && <li><strong>{t("clients.summary.stage")}:</strong> {t(`portal.tramite.stages.${stage}.title`, { defaultValue: stage })}</li>}
        {missing.length > 0 && (
          <li>
            <strong>{t("clients.summary.missing")}:</strong> {missing.map((type) => t(`documentCapture.docTypes.${type}`, { defaultValue: type })).join(", ")}{" "}
            <Link to={`/admin/clientes/${id}/documentos`}>{t("clients.summary.open")}</Link>
          </li>
        )}
        {next && (
          <li>
            <strong>{t("clients.summary.next")}:</strong>{" "}
            <Link to={`/admin/agenda/${next.id}`}>
              {new Date(`${next.fecha}T00:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })} {next.hora ? next.hora.slice(0, 5) : ""} · {next.titulo}
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
