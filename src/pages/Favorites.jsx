import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import PropertyCard from "../components/PropertyCard";
import ShareButton from "../components/ShareButton";
import { useFavorites } from "../context/useFavorites.js";
import { buildFavoritesShareUrl, parseSharedIds } from "../lib/favoritesShare";
import "./Properties.css";
import "./Favorites.css";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import { siteOrigin } from "../lib/site";
import { loadPropertiesInOrder } from "../lib/propertiesByIds";
import { favoritesAlerts, sortFavorites } from "../lib/favoritesAlerts";
import LoadFailed from "../components/LoadFailed";
import { toast } from "../lib/toast";

export default function Favorites() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { favorites, addFavorites, clearFavorites } = useFavorites();
  // /favoritos?lista=… : la lista que alguien compartió (se ve sin tocar los favoritos propios).
  const sharedIds = useMemo(() => parseSharedIds(search), [search]);
  const shared = sharedIds.length > 0;
  const ids = shared ? sharedIds : favorites;
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [order, setOrder] = useState("");
  const [missing, setMissing] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    // Cada favorito se busca por su cuenta (no hay un filtro "ids" en
    // getProperties) — una lista de favoritos nunca es tan grande como
    // para que esto pese; una propiedad borrada después de guardarla
    // simplemente no aparece (catch -> null -> filtrada).
    loadPropertiesInOrder(ids)
      .then((results) => {
        if (!active) return;
        setProperties(results);
        setMissing(ids.length - results.length);
      })
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // `ids` cambia de identidad en cada render cuando es la lista compartida; su contenido es lo que cuenta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(","), reloadKey]);

  useEffect(() => setSaved(false), [search]);

  const shareUrl = typeof window !== "undefined" ? buildFavoritesShareUrl(siteOrigin(), favorites) : "";
  const shareText = `${t("favoritesShare.shareText")}\n${shareUrl}`;
  const shown = useMemo(() => sortFavorites(properties.filter((p) => shared || favorites.includes(p.id)), order), [properties, order, shared, favorites]);
  const removeAll = () => {
    const before = [...favorites];
    clearFavorites();
    toast.show(t("favorites.cleared"), { action: { label: t("common.undo"), onClick: () => addFavorites(before) } });
  };
  const alerts = useMemo(() => favoritesAlerts(properties), [properties]);
  const allSaved = shared && properties.length > 0 && properties.every((p) => favorites.includes(p.id));

  return (
    <>
      <Seo title={shared ? t("favoritesShare.sharedTitle") : t("favorites.title")} description={t("favorites.subtitle")} noindex />

      <div className="container properties-page">
        <div className="section-heading m-section">
          <h1>{shared ? t("favoritesShare.sharedTitle") : t("favorites.title")}</h1>
          <p>{shared ? t("favoritesShare.sharedSubtitle") : t("favorites.subtitle")}</p>
        </div>

        {shared && !loading && properties.length > 0 && (
          <div className="card favorites-banner" role="status">
            <p>{t("favoritesShare.sharedBanner", { count: properties.length })}</p>
            <div className="favorites-banner__actions">
              {allSaved || saved ? (
                <strong>{t("favoritesShare.saved")}</strong>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    addFavorites(properties.map((p) => p.id));
                    setSaved(true);
                  }}
                >
                  {t("favoritesShare.saveAll")}
                </button>
              )}
              <Link to="/favoritos" className="btn btn-outline btn-sm">
                {t("favoritesShare.viewMine")}
              </Link>
            </div>
          </div>
        )}

        {!shared && !loading && (alerts.dropped > 0 || alerts.unavailable > 0) && (
          <div className="card favorites-banner" role="status">
            {alerts.dropped > 0 && <p>{t("favorites.alertDropped", { count: alerts.dropped })}</p>}
            {alerts.unavailable > 0 && <p>{t("favorites.alertUnavailable", { count: alerts.unavailable })}</p>}
          </div>
        )}

        {!shared && !loading && !failed && missing > 0 && (
          <p className="form-hint" role="status">{t("favorites.missing", { count: missing })}</p>
        )}

        {!shared && !loading && shown.length > 0 && (
          <>
            <div className="favorites-share">
              <label className="favorites-order">
                <span>{t("favorites.sort")}</span>
                <select value={order} onChange={(e) => setOrder(e.target.value)}>
                  <option value="">{t("favorites.sortSaved")}</option>
                  <option value="price_asc">{t("favorites.sortCheap")}</option>
                  <option value="price_desc">{t("favorites.sortExpensive")}</option>
                </select>
              </label>
              <button type="button" className="btn btn-outline btn-sm" onClick={removeAll}>{t("favorites.clearAll")}</button>
            </div>
            <div className="favorites-share">
              <strong>{t("favorites.otherDevice")}</strong>
              <ShareButton title={t("favoritesShare.shareText")} text={shareText} url={shareUrl} />
              <span className="form-hint">{t("favoritesShare.shareHint")}</span>
            </div>
          </>
        )}

        {loading ? (
          <LoadingState variant="cards" />
        ) : failed ? (
          <LoadFailed onRetry={() => { setLoading(true); setReloadKey((n) => n + 1); }} />
        ) : shown.length === 0 ? (
          <EmptyState illustration="heart" title={t("emptyState.favoritesTitle")} text={shared ? t("favoritesShare.sharedEmpty") : t("favorites.empty")}>
            <Link to="/propiedades" className="btn btn-primary">
              {t("favorites.browseCta")}
            </Link>
          </EmptyState>
        ) : (
          <div className="properties-grid">
            {shown.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
