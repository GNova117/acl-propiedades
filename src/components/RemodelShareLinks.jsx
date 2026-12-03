import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { siteOrigin } from "../lib/site";
import { REMODEL_LINK_DAY_OPTIONS, DEFAULT_REMODEL_LINK_DAYS, remodelSharePath, shareLinkStatus, shareableCount } from "../lib/remodelShare";
import { formatLinkDate } from "./LinkExpiry";
import CopyVisitLinkButton from "./CopyVisitLinkButton";
import { confirmDialog, notify } from "../lib/toast";
import { notifyLoadError } from "../lib/loadError";
import { whatsappDigits } from "../lib/format";

// Compartir el avance de la obra con el cliente por un enlace privado y con vigencia (451). El cliente ve solo las fotos de
// avance con su nota (no recibos, materiales ni montos). Se pueden revocar. `entries`: la bitácora del proyecto (para avisar si
// aún no hay fotos que mostrar); `clientPhone` (opcional) arma el botón de WhatsApp.
export default function RemodelShareLinks({ projectId, projectName, entries, clientPhone }) {
  const { t, i18n } = useTranslation();
  const [links, setLinks] = useState([]);
  const [days, setDays] = useState(DEFAULT_REMODEL_LINK_DAYS);
  const [busy, setBusy] = useState(false);
  const photos = shareableCount(entries);

  const load = useCallback(() => {
    Promise.resolve(db.getRemodelShareLinks(projectId)).then(setLinks).catch(notifyLoadError);
  }, [projectId]);
  useEffect(load, [load]);

  const create = async () => {
    setBusy(true);
    try {
      await db.createRemodelShareLink(projectId, days);
      notify(t("remodelShare.created"));
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (token) => {
    if (!(await confirmDialog(t("remodelShare.revokeConfirm")))) return;
    try {
      await db.revokeRemodelShareLink(token);
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    }
  };

  const urlOf = (token) => `${siteOrigin()}${remodelSharePath(token)}`;
  let digits = whatsappDigits(clientPhone);
  if (digits.length === 10) digits = `52${digits}`;

  return (
    <section className="card remodel-share" data-testid="remodel-share" aria-labelledby="remodel-share-title">
      <h2 id="remodel-share-title">{t("remodelShare.title")}</h2>
      <p className="form-hint">{t("remodelShare.hint")}</p>
      {photos === 0 && <p className="form-hint" role="status">{t("remodelShare.noPhotos")}</p>}

      <div className="remodel-share__create">
        <div className="form-field">
          <label htmlFor="remodel-share-days">{t("remodelShare.validity")}</label>
          <select id="remodel-share-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {REMODEL_LINK_DAY_OPTIONS.map((d) => <option key={d} value={d}>{t("remodelShare.days", { count: d })}</option>)}
          </select>
        </div>
        <button type="button" className="btn btn-primary" data-write-only onClick={create} disabled={busy}>{t("remodelShare.create")}</button>
      </div>

      {links.length === 0 ? (
        <p className="form-hint">{t("remodelShare.none")}</p>
      ) : (
        <ul className="remodel-share__list">
          {links.map((link) => {
            const status = shareLinkStatus(link);
            const url = urlOf(link.token);
            const message = t("remodelShare.whatsappText", { name: projectName || "", url });
            return (
              <li key={link.token} data-testid="remodel-share-row">
                <div>
                  <span className={`badge ${status === "activo" ? "badge-available" : "badge-sold"}`}>{t(`remodelShare.status.${status}`)}</span>{" "}
                  <span className="form-hint">{t("remodelShare.validUntil", { date: formatLinkDate(link.expires_at, i18n.language) })}</span>
                </div>
                {status === "activo" && (
                  <div className="remodel-share__actions">
                    <CopyVisitLinkButton link={url} />
                    {digits && <a className="btn btn-outline btn-sm" href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">{t("remodelShare.sendWhatsapp")}</a>}
                    <a className="btn btn-outline btn-sm" href={remodelSharePath(link.token)} target="_blank" rel="noopener noreferrer">{t("remodelShare.preview")}</a>
                    <button type="button" className="btn btn-outline btn-sm" data-write-only onClick={() => revoke(link.token)}>{t("remodelShare.revoke")}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
