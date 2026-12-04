// Enlace de avance de obra para el cliente (auditoría 451, migración 0153). Funciones puras: las usan el panel, la página
// pública /avance/<token> y el modo demo, que replica las reglas de la función edge `avance-obra`.
import { generateReportToken, REPORT_TOKEN_PATTERN } from "./visitReport";

export const REMODEL_LINK_DAY_OPTIONS = [30, 90, 180];
export const DEFAULT_REMODEL_LINK_DAYS = 90;

export const isRemodelToken = (token) => REPORT_TOKEN_PATTERN.test(String(token || ""));
export const newRemodelToken = generateReportToken;
export const remodelSharePath = (token) => `/avance/${token}`;

export function remodelShareExpiry(days = DEFAULT_REMODEL_LINK_DAYS, from = Date.now()) {
  const n = REMODEL_LINK_DAY_OPTIONS.includes(Number(days)) ? Number(days) : DEFAULT_REMODEL_LINK_DAYS;
  return new Date(from + n * 86400000).toISOString();
}

// "activo" | "vencido" | "revocado".
export function shareLinkStatus(link, now = Date.now()) {
  if (link?.revoked_at) return "revocado";
  const expires = new Date(link?.expires_at).getTime();
  return Number.isFinite(expires) && expires > now ? "activo" : "vencido";
}

// Lo que el cliente verá: solo las fotos de avance (nunca recibos). Mismo criterio que la función edge.
export const shareableCount = (entries) => (entries || []).filter((e) => e?.entry_type === "avance").length;
