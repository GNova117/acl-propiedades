// Los textos con los que el sitio se presenta en Google y al compartirlo. Antes estaban en tres lugares (index.html, middleware.js y el
// inicio) y ya no coincidían. La fuente es esta; `siteCopy.test.js` comprueba que index.html y el español del inicio digan lo mismo.
// No menciona naves industriales: mientras ese apartado esté en «Próximamente» no se anuncia.
export const HOME_TITLE = "ACL Propiedades | Inmobiliaria en La Comarca Lagunera";
export const HOME_DESCRIPTION =
  "ACL Propiedades: compra, venta y asesoría inmobiliaria certificada de casas, departamentos y terrenos en Torreón, Gómez Palacio y Lerdo.";

// 566: descripción propia (120–155 caracteres) de las páginas que mostraban en Google su subtítulo corto («Filtra por tipo, zona…»,
// 75–86 caracteres). Las usan la página (es.json, mismo texto; lo comprueba siteCopy.test.js) y la vista previa al compartir
// (middleware.js). Tampoco anuncian naves industriales.
export const PAGE_DESCRIPTIONS = {
  "/propiedades": "Casas, departamentos y terrenos en venta y renta en Torreón, Gómez Palacio y Lerdo. Filtra por zona, precio y superficie, mira fotos y agenda tu visita.",
  "/terrenos": "Terrenos disponibles en Torreón, Gómez Palacio y Lerdo para construir tu casa o tu proyecto. Filtra por zona, precio y superficie, y agenda una visita.",
  "/locales-comerciales": "Locales comerciales en venta y renta en Torreón, Gómez Palacio y Lerdo para tu negocio. Filtra por operación, zona, precio y superficie, y agenda una visita.",
  "/contacto": "Escríbenos, llámanos o mándanos WhatsApp: un asesor de ACL Propiedades te ayuda a comprar, vender o rentar en Torreón, Gómez Palacio y Lerdo.",
  "/guia-del-comprador": "Presupuesto, créditos, documentos y el paso a paso para comprar tu casa en La Comarca Lagunera, en una guía en PDF que puedes descargar gratis.",
};

// Las páginas de cada ciudad (/propiedades/zona/torreon) y colonia (/propiedades/zona/torreon/las-villas).
export const cityDescription = (city) =>
  `Casas, departamentos y terrenos en venta y renta en ${city}: fotos, precios y las colonias con propiedades disponibles. Agenda tu visita con un asesor.`;
export const colonyDescription = (colony, city) =>
  `Casas, departamentos y terrenos en venta y renta en la colonia ${colony}, ${city}: fotos, precios y datos de la zona. Agenda tu visita con un asesor.`;
