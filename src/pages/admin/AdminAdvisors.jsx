import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/useAuth.js";
import { db } from "../../lib/dataStore";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";

export default function AdminAdvisors() {
  const { readOnly } = useAuth();
  const { t } = useTranslation();
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    db.getAdvisors().then((data) => {
      setAdvisors(data);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(load, []);

  const handleDelete = async (id) => {
    if (!await confirmDialog(t("common.confirmDelete"))) return;
    await db.deleteAdvisor(id);
    load();
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("admin.advisors")}</h1>
        <Link to="/admin/asesores/nuevo" className="btn btn-primary" data-write-only>
          {t("admin.newAdvisor")}
        </Link>
      </div>

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th><span className="visually-hidden-cell">{t("common.photo")}</span></th>
              <th>{t("advisorsUi.colName")}</th>
              <th>{t("advisorsUi.colPhone")}</th>
              <th>{t("advisorsUi.colEmail")}</th>
              <th>{t("common.status")}</th>
              <th>Nosotros</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7}><LoadingState variant="rows" /></td></tr>
            ) : advisors.length === 0 ? (
              <tr><td colSpan={7}>{t("properties.noResults")}</td></tr>
            ) : (
              advisors.map((advisor) => (
                <tr key={advisor.id}>
                  <td>{advisor.photo_url && <img src={advisor.photo_url} alt="" />}</td>
                  <td>{advisor.name}</td>
                  <td>{advisor.phone}</td>
                  <td>{advisor.email}</td>
                  <td>
                    <span className={`badge ${advisor.active !== false ? "badge-available" : "badge-sold"}`}>
                      {advisor.active !== false ? t("common.active") : t("common.inactive")}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${advisor.show_in_team !== false ? "badge-available" : "badge-sold"}`}>
                      {advisor.show_in_team !== false ? "En equipo" : "Oculto"}
                    </span>
                  </td>
                  <td className="admin-table__actions">
                    <Link to={`/admin/asesores/${advisor.id}`} className="btn btn-outline btn-sm">
                      {readOnly ? t("readOnly.view") : t("common.edit")}
                    </Link>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(advisor.id)}>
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
