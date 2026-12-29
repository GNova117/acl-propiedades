// 752: registro de quien baja la guía del comprador. Si falla (sin señal, servidor caído) se guarda en ese navegador y se
// reintenta: a los pocos segundos y la próxima vez que se abra la página de la guía.
import { sendLead } from "./lead";

const KEY = "acl_guia_pending_lead";
const RETRY_DELAYS_MS = [5_000, 30_000];

const store = (value) => {
  try {
    if (value) window.localStorage.setItem(KEY, JSON.stringify(value));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento: quedan los reintentos de esta visita */
  }
};

const send = ({ name, phone, empresa }) =>
  sendLead({ rateKey: "acl_guia_last_submit", honeypot: empresa, name, phone, message: "Descargó la Guía del comprador.", channel: "guia", details: null });

const retry = (lead, delays) => {
  if (delays.length === 0) return;
  setTimeout(async () => {
    const outcome = await send(lead);
    if (outcome === "error") retry(lead, delays.slice(1));
    else store(null);
  }, delays[0]);
};

export async function sendGuideLead(lead) {
  const outcome = await send(lead);
  if (outcome === "error") {
    store({ name: lead.name, phone: lead.phone });
    retry(lead, RETRY_DELAYS_MS);
  } else store(null);
  return outcome;
}

export async function retryPendingGuideLead() {
  let pending = null;
  try {
    pending = JSON.parse(window.localStorage.getItem(KEY) || "null");
  } catch {
    return;
  }
  if (!pending?.name || !pending?.phone) return;
  store(null); // se quita antes de enviar para no mandarlo dos veces
  if ((await send(pending)) === "error") store(pending);
}
