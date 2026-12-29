import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/useAuth.js";
import { db } from "../../lib/dataStore";
import { developmentCopy, developmentStats, isPrivada } from "../../lib/developments";
import { formatMXN } from "../../lib/format";
import { holdState } from "../../lib/offers";
import { stripAccents } from "../../lib/propertySearch";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";

export default function AdminDevelopments() {
  const { readOnly } = useAuth();
  const { t } = useTranslation();
  const [developments, setDevelopments] = useState([]);
  // Apartados vigentes de unidades, para contar cuántos tiene cada desarrollo y cuántos ya vencieron.
  const [holds, setHolds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copyingId, setCopyingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  // 976: buscador y filtro por tipo y publicación.
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [publishedFilter, setPublishedFilter] = useState("");

  const load = () => {
    setLoading(true);
    db.getDevelopments()
      .then(setDevelopments)
      .catch(notifyLoadError).finally(() => setLoading(false));
    db.getDevelopmentHolds().then(setHolds).catch(() => setHolds([]));
  };

  useEffect(load, []);

  const handleDelete = async (development) => {
    if (!await confirmDialog(t("developments.admin.deleteConfirm", { context: isPrivada(development) ? "privada" : undefined }))) return;
    setDeletingId(development.id);
    try {
      await db.deleteDevelopment(development.id);
      load();
    } catch (err) {
      notify(err.message || t("developments.admin.saveError"));
    } finally {
      setDeletingId(null);
    }
  };

  const term = stripAccents(search.trim());
  const visible = developments.filter(
    (d) =>
      (!term || stripAccents(`${d.name} ${d.zone || ""}`).includes(term)) &&
      (!kindFilter || (isPrivada(d) ? "privada" : "torre") === kindFilter) &&
      (!publishedFilter || (publishedFilter === "si") === Boolean(d.published))
  );

  const handleDuplicate = async (development) => {
    setCopyingId(development.id);
    try {
      await db.saveDevelopment(developmentCopy(development, t("developments.admin.copyName", { name: development.name })), null);
      notify(t("developments.admin.duplicated"));
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    }
    setCopyingId(null);
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("developments.admin.title")}</h1>
        <div className="admin-header__actions">
          <Link to="/admin/desarrollos/nuevo" className="btn btn-primary" data-write-only>
            {t("developments.admin.new")}
          </Link>
        </div>
      </div>
      <p className="form-hint mt-n3 mb-5">
        {t("developments.admin.subtitle")}
      </p>

      {developments.length > 1 && (
        <div className="admin-inline-filters">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("developments.admin.search")} aria-label={t("developments.admin.search")} />
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} aria-label={t("properties.type")}>
            <option value="">{t("properties.allTypes")}</option>
            {["torre", "privada"].map((k) => (
              <option key={k} value={k}>{t(`developments.admin.kindOptions.${k}`)}</option>
            ))}
          </select>
          <select value={publishedFilter} onChange={(e) => setPublishedFilter(e.target.value)} aria-label={t("properties.publication")}>
            <option value="">{t("properties.allPublication")}</option>
            <option value="si">{t("developments.admin.published")}</option>
            <option value="no">{t("developments.admin.draft")}</option>
          </select>
        </div>
      )}

      {loading ? (
        <LoadingState variant="lines" />
      ) : developments.length === 0 ? (
        <p className="form-hint">{t("developments.admin.empty")}</p>
      ) : (
        <div className="admin-zones-grid">
          {visible.map((development) => {
            const stats = developmentStats(development);
            const kind = isPrivada(development) ? "privada" : "torre";
            const mine = holds.filter((h) => h.development_id === development.id);
            const overdue = mine.filter((h) => holdState(h).state === "vencido").length;
            return (
              <div key={development.id} className="card admin-zone-card">
                {development.hero_image && <img src={development.hero_image} alt="" className="admin-zone-card__thumb" />}
                <h2>{development.name}</h2>
                <span className={`badge ${development.published ? "badge-available" : "badge-sold"}`}>
                  {development.published ? t("developments.admin.published") : t("developments.admin.draft")}
                </span>
                <p className="form-hint mt-2">
                  {t(`developments.admin.kindOptions.${kind}`)}
                  <br />
                  {development.zone} · {t("developments.admin.unitsCount", { count: stats.total, context: kind === "privada" ? "privada" : undefined })}
                  {stats.fromPrice != null && <> · {t("developments.card.from", { price: formatMXN(stats.fromPrice) })}</>}
                  <br />
                  {t("developments.admin.unitsSummary", { available: stats.available, reserved: stats.reserved, sold: stats.sold })}
                </p>
                {mine.length > 0 && (
                  <p className="admin-dev-holds">
                    <span className="badge badge-reserved">{t("developments.admin.holds.count", { count: mine.length })}</span>
                    {overdue > 0 && <span className="badge badge-sold">{t("developments.admin.holds.overdueCount", { count: overdue })}</span>}
                  </p>
                )}
                <div className="admin-zone-card__row">
                  <Link to={`/admin/desarrollos/${development.id}`} className="btn btn-outline btn-sm">
                    {readOnly ? t("readOnly.view") : t("common.edit")}
                  </Link>
                  {development.published && (
                    <Link to={`/desarrollos/${development.slug}`} className="btn btn-outline btn-sm" target="_blank">
                      {t("developments.admin.viewPublic")}
                    </Link>
                  )}
                  {/* 974: una copia en borrador, para la segunda etapa. */}
                  <button type="button" className="btn btn-outline btn-sm" data-write-only disabled={copyingId === development.id} onClick={() => handleDuplicate(development)}>
                    {t("developments.admin.duplicate")}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" disabled={deletingId === development.id} onClick={() => handleDelete(development)}>
                    {t("common.delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
