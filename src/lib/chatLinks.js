// Las respuestas del chat son texto plano: los códigos de propiedad («ACL-1001»), las direcciones del sitio, los enlaces, los
// correos y los teléfonos que menciona se vuelven tocables.
// → [{ text }, { code }, { path }, { href, label }…]
const TOKEN = /\b(ACL-\d{3,8})\b|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|((?<![\w/])\/(?:desarrollos|propiedades|calculadora|simulador-credito|contacto)(?:\/[\w-]+)*)|((?<![\d-])(?:\+?52[ .-]?)?(?:\d[ .-]?){9}\d(?![\d-]))/g;

export function splitChatCodes(text) {
  const parts = [];
  let last = 0;
  const source = String(text ?? "");
  for (const match of source.matchAll(TOKEN)) {
    const [found, code, url, email, path, phone] = match;
    if (match.index > last) parts.push({ text: source.slice(last, match.index) });
    if (code) parts.push({ code });
    else if (path) parts.push({ path });
    else if (url) parts.push({ href: url, label: url });
    else if (email) parts.push({ href: `mailto:${email}`, label: email });
    else if (phone) parts.push({ href: `tel:${phone.replace(/[^\d+]/g, "")}`, label: phone });
    last = match.index + found.length;
  }
  if (last < source.length) parts.push({ text: source.slice(last) });
  return parts;
}
