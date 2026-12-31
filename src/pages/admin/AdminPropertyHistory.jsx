import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN } from "../../lib/format";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { notifyLoadError } from "../../lib/loadError";
import PriceHistoryChart from "../../components/PriceHistoryChart";

const FIELD_LABELS = { price: "Precio", status: "Estatus" };

function formatValue(field, value, t) {
  if (value == null) return "—";
  if (field === "price") return formatMXN(Number(value));
  if (field === "status") return t(`propertyStatus.${value}`, value);
  return value;
}

export default function AdminPropertyHistory() {
  const { id } = useParams();
  const { t } = useTranslation();
  const [property, setProperty] = useState(null);
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState([]);
  useEffect(() => {
    Promise.resolve(db.getPropertyEdits(id)).then(setEdits).catch(() => {});
  }, [id]);

  useEffect(() => {
    setLoading(true);
    Promise.all([db.getPropertyById(id), db.getPropertyChanges(id)]).then(([propertyData, changeData]) => {
      setProperty(propertyData);
      setChanges(changeData);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  }, [id]);

  return (
    <div>
      <div className="admin-header">
        <h1>{t("propertyHistory.title")}{property ? ` — ${property.title}` : ""}</h1>
      </div>

      {!loading && <PriceHistoryChart changes={changes} property={property} />}

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("messages.date")}</th>
              <th>{t("propertyHistory.field")}</th>
              <th>{t("propertyHistory.before")}</th>
              <th>{t("propertyHistory.after")}</th>
              <th>{t("propertyHistory.changedBy")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5}><LoadingState variant="rows" /></td></tr>
            ) : changes.length === 0 ? (
              <tr><td colSpan={5}>{t("propertyHistory.noResults")}</td></tr>
            ) : (
              changes.map((change) => (
                <tr key={change.id}>
                  <td>{new Date(change.created_at).toLocaleString(dateLocale())}</td>
                  <td>{FIELD_LABELS[change.field] || change.field}</td>
                  <td>{formatValue(change.field, change.old_value, t)}</td>
                  <td>{formatValue(change.field, change.new_value, t)}</td>
                  <td>{change.changed_by || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {edits.length > 0 && (
        <details className="card mt-5" data-testid="property-edits">
          <summary>{t("propertyHistory.edits", { count: edits.length })}</summary>
          <ul>
            {edits.map((edit, index) => (
              <li key={index}>
                {new Date(edit.at).toLocaleString(dateLocale())} · {edit.actor || "—"} · {t(`activity.actions.${edit.action}`, { defaultValue: edit.action })}
                {edit.changed?.length > 0 && <span className="form-hint"> ({edit.changed.map((field) => t(`propertyHistory.fields.${field}`, { defaultValue: field.replace(/_/g, " ") })).join(", ")})</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
