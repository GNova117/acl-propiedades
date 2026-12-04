import { useCallback, useEffect, useState } from "react";
import { db } from "./dataStore";

// 471: las Novedades del sitio que esta persona todavía no ha leído. «Leídas» = hasta el momento en que abrió la pantalla de
// Novedades por última vez (site_updates_seen). Lo que escribió ella misma no cuenta como sin leer. Quien nunca la ha abierto
// solo ve como nuevas las de los últimos días (no todo el historial).
export const FIRST_VISIT_DAYS = 30;

export function unreadUpdates(updates, seenAt, myEmail, now = Date.now()) {
  const since = seenAt ? new Date(seenAt).getTime() : now - FIRST_VISIT_DAYS * 86400000;
  const me = String(myEmail || "").toLowerCase();
  return (updates || [])
    .filter((u) => new Date(u.created_at).getTime() > since && !(me && String(u.created_by || "").toLowerCase() === me))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

// La pantalla de Novedades avisa con este evento que ya las leyó, para que el menú y «Mi día» se apaguen sin recargar.
export const NEWS_SEEN_EVENT = "acl-news-seen";
export const announceNewsSeen = () => window.dispatchEvent(new Event(NEWS_SEEN_EVENT));

// Las novedades sin leer de la persona en sesión (vacío si no tiene el apartado o si algo falla). `refreshKey`: cámbialo para volver a pedirlas.
export function useUnreadNews({ enabled, email, refreshKey = 0 }) {
  const [items, setItems] = useState([]);
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    window.addEventListener(NEWS_SEEN_EVENT, bump);
    return () => window.removeEventListener(NEWS_SEEN_EVENT, bump);
  }, [bump]);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return undefined;
    }
    let cancelled = false;
    Promise.all([db.getSiteUpdates(), db.getSiteUpdatesSeen()])
      .then(([updates, seenAt]) => !cancelled && setItems(unreadUpdates(updates, seenAt, email)))
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [enabled, email, refreshKey, tick]);

  return items;
}
