import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Seo from "../../components/Seo";
import LoadingState from "../../components/LoadingState";
import LoadFailed from "../../components/LoadFailed";
import { db } from "../../lib/dataStore";
import { NOTIFICATION_KINDS, hasEmailDigest, hasQuietNight, isEnabled, setEmailDigest, setEnabled, setQuietNight } from "../../lib/notificationPrefs";
import { notify } from "../../lib/toast";
import "./admin.css";

// «Mis avisos» (464): cada persona del equipo elige qué avisos quiere recibir. Se guarda al marcar o desmarcar. Lo que no
// aparece silenciado se sigue recibiendo, como siempre. Los avisos por WhatsApp van al número del asesor vinculado a este login.
export default function AdminNotificationPrefs() {
  const { t } = useTranslation();
  const [muted, setMuted] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  // 1150: si no se pueden leer las preferencias no se pintan todas encendidas: un toque borraba lo que estaba apagado.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    db.getNotificationPrefs()
      .then((prefs) => {
        setMuted(prefs.muted || []);
        setUnavailable(Boolean(prefs.unavailable));
      })
      .catch((err) => {
        console.error("No se pudieron cargar las preferencias de avisos", err);
        setFailed(true);
      });
  }, [attempt]);

  if (failed) {
    return (
      <LoadFailed
        onRetry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }
  if (muted === null) return <LoadingState />;

  const toggle = (id, enabled) => save(setEnabled(muted, id, enabled));
  const save = async (next) => {
    setBusy(true);
    try {
      await db.saveNotificationPrefs(next);
      setMuted(next);
      notify(t("notificationPrefs.saved"));
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setBusy(false);
    }
  };

  const channels = ["push", "whatsapp"];
  return (
    <div>
      <Seo title={t("notificationPrefs.title")} noindex />
      <div className="admin-header">
        <h1>{t("notificationPrefs.title")}</h1>
      </div>
      <p className="form-hint">{t("notificationPrefs.intro")}</p>
      {unavailable && <p className="form-hint" role="status">{t("notificationPrefs.unavailable")}</p>}

      <label className="access-control__checkbox mb-2">
        <input type="checkbox" checked={hasQuietNight(muted)} disabled={busy || unavailable} onChange={(e) => save(setQuietNight(muted, e.target.checked))} />
        {t("notificationPrefs.quietNight")}
      </label>
        <label className="checkbox-row">
          <input type="checkbox" checked={hasEmailDigest(muted)} disabled={busy || unavailable} onChange={(e) => save(setEmailDigest(muted, e.target.checked))} />
          {t("notificationPrefs.emailDigest")}
        </label>
        <p className="form-hint">{t("notificationPrefs.emailDigestHint")}</p>

      {channels.map((channel) => (
        <section key={channel} className="card notification-prefs" data-testid={`prefs-${channel}`} aria-labelledby={`np-${channel}`}>
          <h2 id={`np-${channel}`}>{t(`notificationPrefs.channels.${channel}`)}</h2>
          <p className="form-hint">{t(`notificationPrefs.channelHint.${channel}`)}</p>
          <ul className="notification-prefs__list">
            {NOTIFICATION_KINDS.filter((kind) => kind.channel === channel).map((kind) => (
              <li key={kind.id}>
                <label>
                  <input type="checkbox" checked={isEnabled(muted, kind.id)} disabled={busy || unavailable} onChange={(e) => toggle(kind.id, e.target.checked)} />
                  <span>
                    <strong>{t(`notificationPrefs.kinds.${kind.id}.title`)}</strong>
                    <span className="form-hint">{t(`notificationPrefs.kinds.${kind.id}.hint`)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
