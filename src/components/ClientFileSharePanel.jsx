import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { confirmDialog, copyFallback } from "../lib/toast";
import { tryAction } from "../lib/loadError";
import { siteOrigin } from "../lib/site";

const DAY_OPTIONS = [3, 7, 15, 30];

// 1122: enlace del expediente para el notario o el banco. Vence, pide un código de 6 números que solo se ve al crearlo (se manda
// aparte), se puede cortar y anota cada vez que alguien lo abre.
export default function ClientFileSharePanel({ clientId }) {
  const { t, i18n } = useTranslation();
  const [shares, setShares] = useState([]);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(7);
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => db.getClientFileShares(clientId).then(setShares).catch(() => setShares([]));
  useEffect(() => {
    db.getClientFileShares(clientId).then(setShares).catch(() => setShares([]));
  }, [clientId]);

  const locale = i18n.language?.startsWith("en") ? "en-US" : "es-MX";
  const when = (value) => new Date(value).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const linkOf = (token) => `${siteOrigin()}/expediente/${token}`;
  const statusOf = (s) => (s.revoked_at ? "revoked" : new Date(s.expires_at).getTime() <= Date.now() ? "expired" : s.failed_attempts >= 5 ? "locked" : "active");

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    await tryAction(async () => {
      setCreated(await db.createClientFileShare(clientId, days, label.trim()));
      setLabel("");
      await load();
    });
    setBusy(false);
  };

  const revoke = async (share) => {
    if (!(await confirmDialog(t("fileShare.confirmRevoke")))) return;
    await tryAction(async () => {
      await db.revokeClientFileShare(share.id);
      setCreated(null);
      await load();
    });
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copyFallback(text);
    }
  };

  return (
    <section className="card" aria-labelledby="file-share-title" data-testid="file-share-panel">
      <h2 id="file-share-title">{t("fileShare.title")}</h2>
      <p className="form-hint">{t("fileShare.hint")}</p>
      <form onSubmit={create} className="form-row">
        <label>
          {t("fileShare.for")}
          <input type="text" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder={t("fileShare.forPlaceholder")} />
        </label>
        <label>
          {t("fileShare.days")}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {DAY_OPTIONS.map((d) => (
              <option key={d} value={d}>{t("fileShare.dayCount", { count: d })}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>{t("fileShare.create")}</button>
      </form>

      {created && (
        <div role="status" data-testid="file-share-created">
          <p>{t("fileShare.codeOnce")} <strong data-testid="file-share-code">{created.code}</strong></p>
          <p><a href={linkOf(created.token)} target="_blank" rel="noopener noreferrer" data-testid="file-share-link">{linkOf(created.token)}</a></p>
          <button type="button" className="btn btn-outline" onClick={() => copy(linkOf(created.token))}>{t("fileShare.copy")}</button>
        </div>
      )}

      {shares.length > 0 && (
        <ul data-testid="file-share-list">
          {shares.map((s) => (
            <li key={s.id}>
              <strong>{s.label || t("fileShare.noLabel")}</strong>: {t(`fileShare.status.${statusOf(s)}`)}. {t("fileShare.expires", { date: when(s.expires_at) })}{" "}
              {s.opens.length === 0 ? t("fileShare.neverOpened") : t("fileShare.opened", { count: s.opens.length, date: when(s.opens[s.opens.length - 1]) })}
              {statusOf(s) === "active" && (
                <>
                  {" "}
                  <button type="button" className="btn btn-outline" onClick={() => copy(linkOf(s.token))}>{t("fileShare.copy")}</button>{" "}
                  <button type="button" className="btn btn-outline" onClick={() => revoke(s)}>{t("fileShare.revoke")}</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
