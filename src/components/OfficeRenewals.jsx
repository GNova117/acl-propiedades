import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { officeRenewals } from "../lib/documentFreshness";
import { todayIso } from "../lib/salesReport";

// 1121: los documentos por renovar de toda la oficina, con la fecha de la firma si ya está en la agenda.
export default function OfficeRenewals() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState({ documents: [], citas: [], clients: [] });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([db.getClientDocumentDates(), db.getAgendaCitas().catch(() => []), db.getClients()])
      .then(([documents, citas, clients]) => !cancelled && setData({ documents, citas, clients }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = officeRenewals(data.documents, data.clients, data.citas, todayIso());
  if (rows.length === 0) return null;
  const date = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(i18n.language === "en" ? "en-US" : "es-MX", { day: "numeric", month: "short" });

  return (
    <div className="card docs-renew" data-testid="office-renewals">
      <button type="button" className="btn btn-link btn-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {t("documentFreshness.office", { count: rows.length })}
      </button>
      {open && (
        <ul className="docs-renew__list">
          {rows.map(({ client, items, signing }) => (
            <li key={client.id}>
              <Link to={`/admin/clientes/${client.id}/documentos`}>{client.name}</Link>
              {signing && <strong> · {t("documentFreshness.signing", { date: date(signing) })}</strong>}
              {" — "}
              {items.map((x) => `${t(`documentCapture.docTypes.${x.docType}`)} (${t(`documentFreshness.${x.state}`, { days: x.ageDays })})`).join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
