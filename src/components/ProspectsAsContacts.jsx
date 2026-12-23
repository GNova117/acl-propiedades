import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { queries } from "../lib/queries";
import { useQuery } from "../lib/useQuery";
import { filterContacts, unconvertedProspects } from "../lib/contacts";
import { convertProspectToClient, telHref } from "../lib/prospectActions";
import { confirmDialog, notify } from "../lib/toast";

const NONE = [];

// 474: en Clientes también se ven las personas que todavía son prospecto (no se pierden entre las dos listas). Cada una se abre en su
// prospecto o se convierte en cliente (con la misma regla de siempre: si ya hay un cliente con ese teléfono o correo, se liga a ese).
// Solo lo ve quien tiene el apartado de Prospectos (un asesor ve los suyos, como en la lista de Prospectos).
export default function ProspectsAsContacts({ clients, search, onConverted }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const prospectsQ = useQuery(queries.prospects);
  const [open, setOpen] = useState(null); // null = lo decide la lista (abierta si no hay clientes)
  const [busy, setBusy] = useState(null);

  const pending = useMemo(() => unconvertedProspects(prospectsQ.data ?? NONE, clients), [prospectsQ.data, clients]);
  const visible = useMemo(() => filterContacts(pending, search), [pending, search]);
  if (prospectsQ.loading || pending.length === 0) return null;

  const expanded = open ?? clients.length === 0;

  const convert = async (prospect) => {
    setBusy(prospect.id);
    try {
      const clientId = await convertProspectToClient(db, prospect, (existing) => confirmDialog(t("prospects.convertExisting", { name: existing.name })));
      if (clientId) {
        onConverted?.();
        navigate(`/admin/clientes/${clientId}`);
      }
    } catch (err) {
      notify(err.message || t("prospects.convertError"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card prospects-as-contacts" data-testid="prospects-as-contacts" aria-labelledby="pac-title">
      <div className="prospects-as-contacts__head">
        <h2 id="pac-title">{t("contacts.pendingTitle", { count: pending.length })}</h2>
        <button type="button" className="btn btn-outline btn-sm" aria-expanded={expanded} onClick={() => setOpen(!expanded)}>
          {expanded ? t("contacts.hide") : t("contacts.show")}
        </button>
      </div>
      <p className="form-hint">{clients.length === 0 ? t("contacts.noClientsHint") : t("contacts.pendingHint")}</p>
      {expanded && (
        // En el teléfono cada persona es una tarjeta (admin-table--cards): antes la tabla se cortaba y no se veían las acciones.
        <div className="admin-table-wrapper admin-table-wrapper--cards">
          <table className="admin-table admin-table--cards admin-table--pac">
            <thead>
              <tr>
                <th>{t("clients.name")}</th>
                <th>{t("contacts.stage")}</th>
                <th>{t("clients.phone")}</th>
                <th>{t("clients.email")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr><td colSpan={5}>{t("contacts.noMatches")}</td></tr>
              ) : (
                visible.map((p) => (
                  <tr key={p.id} className="pac-row">
                    <td className="cell-name">{p.name}</td>
                    <td className="cell-stage"><span className="badge badge-neutral">{t(`prospects.stages.${p.stage}`)}</span></td>
                    <td className={`cell-phone${p.phone ? "" : " cell-empty"}`}>{p.phone ? <a href={telHref(p.phone)}>{p.phone}</a> : "—"}</td>
                    <td className={`cell-email${p.email ? "" : " cell-empty"}`}>{p.email || "—"}</td>
                    <td className="admin-table__actions cell-actions">
                      <Link to={`/admin/prospectos/${p.id}`} className="btn btn-outline btn-sm">{t("contacts.openProspect")}</Link>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => convert(p)} disabled={busy === p.id}>{t("contacts.convert")}</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
