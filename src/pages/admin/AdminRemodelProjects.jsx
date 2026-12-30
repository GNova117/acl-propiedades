import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatArea } from "../../lib/format";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog } from "../../lib/toast";
import { notifyLoadError, tryAction } from "../../lib/loadError";
import { deletePrompt } from "../../lib/deletePrompt";

export default function AdminRemodelProjects() {
  const { t } = useTranslation();
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [properties, setProperties] = useState([]);
  const [lastProgress, setLastProgress] = useState({});
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([db.getRemodelProjects(), db.getClients(), db.getProperties({}).catch(() => [])]).then(([projectData, clientData, propertyData]) => {
      setProperties(propertyData);
      setProjects(projectData);
      setClients(clientData);
      // 1063: cuándo fue el último avance de cada proyecto.
      Promise.all(projectData.map((p) => db.getRemodelProgress(p.id).then((list) => [p.id, list[0]?.created_at]).catch(() => [p.id, null]))).then((pairs) => setLastProgress(Object.fromEntries(pairs)));
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(load, []);

  const handleDelete = async (id) => {
    if (!await confirmDialog(deletePrompt(t, projects.find((row) => row.id === id)?.name))) return;
    await tryAction(() => db.deleteRemodelProject(id));
    load();
  };

  const clientName = (clientId) => clients.find((c) => c.id === clientId)?.name || t("remodelCalculator.noClient");

  return (
    <div>
      <div className="admin-header">
        <h1>{t("admin.remodelProjects")}</h1>
        <Link to="/admin/remodelaciones/nuevo" className="btn btn-primary">
          {t("admin.newRemodelProject")}
        </Link>
      </div>

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("remodelCalculator.projectName")}</th>
              <th>{t("remodelCalculator.client")}</th>
              <th>{t("visits.table.property")}</th>
              <th>{t("remodelCalculator.lastProgress")}</th>
              <th>{t("remodelCalculator.area")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6}><LoadingState variant="rows" /></td>
              </tr>
            ) : projects.length === 0 ? (
              <tr>
                <td colSpan={6}>{t("remodelCalculator.noResults")}</td>
              </tr>
            ) : (
              projects.map((project) => (
                <tr key={project.id}>
                  <td>
                    {project.name}
                    {project.status && <span className="badge badge-reserved">{t(`remodelCalculator.statuses.${project.status}`)}</span>}
                    {(project.contractor || project.end_date) && (
                      <span className="form-hint d-block m-0">
                        {[project.contractor, project.end_date && t("remodelCalculator.endsOn", { date: new Date(`${project.end_date}T12:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" }) })].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </td>
                  <td>{clientName(project.client_id)}</td>
                  <td>{properties.find((p) => p.id === project.property_id)?.title || "—"}</td>
                  <td>{lastProgress[project.id] ? new Date(lastProgress[project.id]).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
                  <td>{formatArea(project.area_m2)}</td>
                  <td className="admin-table__actions">
                    <Link to={`/admin/remodelaciones/${project.id}`} className="btn btn-outline btn-sm">
                      {t("common.edit")}
                    </Link>
                    <Link to={`/admin/remodelaciones/${project.id}/progreso`} className="btn btn-outline btn-sm">
                      {t("remodelProgress.button")}
                    </Link>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(project.id)}>
                      {t("common.delete")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
