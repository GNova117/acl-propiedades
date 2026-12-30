// WhatsApp a la oficina desde un enlace privado, con el mensaje ya escrito (nunca incluye el enlace ni su clave).
export const linkHelpUrl = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
