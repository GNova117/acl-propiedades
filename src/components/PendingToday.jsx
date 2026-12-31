import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/useAuth.js";
import { usePendingToday } from "../lib/usePendingToday";
import "./LoadingState.css";
import "./PendingToday.css";

// "Pendientes de hoy" del Panel principal: junta en un solo lugar lo que pide
// atención, mirando solo los apartados que el rol tiene. Todo se calcula con
// datos que ya existen (mensajes, agenda, visitas, Secretaría, prospectos).
export default function PendingToday() {
  const { t } = useTranslation();
  const { items, sectionsKey } = usePendingToday();
  const { hasSection } = useAuth();

  // Sin ninguno de los apartados que se revisan no hay nada que mostrar. (Antes se comparaba con una lista de 8 «false» y ya
  // eran 9 apartados: no coincidía nunca y a esos roles les salía «todo al día».)
  if (!sectionsKey.split(",").includes("true")) return null;

  // 566: mientras llegan los datos, el bloque ya ocupa su lugar (título y una fila de tarjetas en silueta). Antes no se pintaba
  // nada y al llegar empujaba hacia abajo las cifras del panel (desplazamiento de 0.27 en escritorio y 0.66 en el teléfono).
  if (items === null) {
    return (
      <section className="pending-today" aria-label={t("pending.title")}>
        <h2 className="pending-today__title">{t("pending.title")}</h2>
        {(hasSection("agenda") || hasSection("prospectos")) && (
          <p className="form-hint">
            <Link to="/admin/mi-dia">{t("pending.openMyDay")}</Link>
          </p>
        )}
        <div className="pending-today__grid" role="status" aria-busy="true">
          <span className="visually-hidden">{t("common.loading")}</span>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} aria-hidden="true" className="skeleton pending-today__skeleton" />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="pending-today" aria-label={t("pending.title")}>
      <h2 className="pending-today__title">{t("pending.title")}</h2>
      {(hasSection("agenda") || hasSection("prospectos")) && (
        <p className="form-hint">
          <Link to="/admin/mi-dia">{t("pending.openMyDay")}</Link>
        </p>
      )}
      {items.length === 0 ? (
        <p className="form-hint">{t("pending.allClear")}</p>
      ) : (
        <div className="pending-today__grid">
          {items.map((item) => (
            <Link key={item.key} to={item.to} className={`card pending-item${item.tone ? ` pending-item--${item.tone}` : ""}`}>
              <span className="pending-item__count">{item.count}</span>
              <span className="pending-item__label">{t(`pending.items.${item.key}`)}</span>
              {item.note && <span className="pending-item__note">{item.note}</span>}
              {item.lines.map((line, i) => (
                <span key={i} className="pending-item__line">
                  {line}
                </span>
              ))}
              {item.count > item.lines.length && item.lines.length > 0 && (
                <span className="pending-item__line">{t("pending.andMore", { count: item.count - item.lines.length })}</span>
              )}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
