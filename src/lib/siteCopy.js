// Los textos con los que el sitio se presenta en Google y al compartirlo. Antes estaban en tres lugares (index.html, middleware.js y el
// inicio) y ya no coincidían. La fuente es esta; `siteCopy.test.js` comprueba que index.html y el español del inicio digan lo mismo.
// No menciona naves industriales: mientras ese apartado esté en «Próximamente» no se anuncia.
export const HOME_TITLE = "ACL Propiedades | Inmobiliaria en La Comarca Lagunera";
export const HOME_DESCRIPTION =
  "ACL Propiedades: compra, venta y asesoría inmobiliaria certificada de casas, departamentos y terrenos en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro.";

// 581: descripción propia (120–155 caracteres) de las páginas que mostraban en Google su subtítulo corto («Filtra por tipo, zona…»,
// 75–86 caracteres). Las usan la página (es.json, mismo texto; lo comprueba siteCopy.test.js) y la vista previa al compartir
// (middleware.js). Tampoco anuncian naves industriales.
export const PAGE_DESCRIPTIONS = {
  "/propiedades": "Casas, departamentos y terrenos en venta y renta en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro. Filtra y agenda tu visita.",
  "/terrenos": "Terrenos en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro para construir tu casa o tu proyecto. Filtra y agenda una visita.",
  "/locales-comerciales": "Locales comerciales en venta y renta en La Comarca Lagunera para tu negocio. Filtra por operación, zona, precio y superficie, y agenda una visita.",
  "/contacto": "Escríbenos, llámanos o mándanos WhatsApp: un asesor de ACL Propiedades te ayuda a comprar, vender o rentar tu casa, terreno o local en La Comarca Lagunera.",
  "/guia-del-comprador": "Presupuesto, créditos, documentos y el paso a paso para comprar tu casa en La Comarca Lagunera, en una guía en PDF que puedes descargar gratis.",
};

// 870 y 871: las que mostraban su subtítulo o una descripción corta.
PAGE_DESCRIPTIONS["/rentas"] = "Casas, departamentos y locales en renta en Torreón, Gómez Palacio, Lerdo y La Comarca Lagunera. Filtra por precio, mascotas y amueblado, y agenda tu visita.";
PAGE_DESCRIPTIONS["/vende-tu-casa"] = "Vende tu casa, terreno o local en Torreón y La Comarca Lagunera. Te decimos cuánto vale, la promovemos y te acompañamos hasta la firma, sin compromiso.";
PAGE_DESCRIPTIONS["/simulador-credito"] = "Calcula cuánto crédito Infonavit podrías obtener, tu pago al mes y hasta qué precio de casa te alcanza en Torreón y La Laguna. Es gratis y sin registro.";
PAGE_DESCRIPTIONS["/terminos-y-condiciones"] = "Condiciones de uso del sitio de ACL Propiedades, inmobiliaria en Torreón y La Comarca Lagunera: información de propiedades, precios, citas y datos.";
// Naves va aparte: su página sí las anuncia (la regla de arriba es para las demás).
export const INDUSTRIAL_DESCRIPTION = "Naves industriales, bodegas y espacios en renta y venta en Torreón y La Comarca Lagunera. Revisa superficie, andenes y ubicación, y pide asesoría.";

// 872 y 873: títulos que dicen de qué y de dónde (sin « | ACL Propiedades», que se agrega al pintarlos).
export const PAGE_TITLES = {
  "/contacto": "Contacto: inmobiliaria en Torreón",
  "/nosotros": "Nosotros: asesores inmobiliarios en La Laguna",
  "/blog": "Consejos para comprar, vender y rentar en Torreón",
};

// Las páginas de cada ciudad (/propiedades/zona/torreon) y colonia (/propiedades/zona/torreon/las-villas).
export const cityDescription = (city) =>
  `Casas, departamentos y terrenos en venta y renta en ${city}: fotos, precios y las colonias con propiedades disponibles. Agenda tu visita con un asesor.`;
export const colonyDescription = (colony, city) =>
  `Casas, departamentos y terrenos en venta y renta en la colonia ${colony}, ${city}: fotos, precios y datos de la zona. Agenda tu visita con un asesor.`;

// 869: las mismas páginas cuando se comparte el enlace en inglés (?lang=en). Solo lo usa la vista previa (middleware.js).
export const PREVIEW_EN = {
  "/": { title: "ACL Propiedades | Real estate in La Comarca Lagunera", description: "ACL Propiedades: certified real estate advice for buying and selling houses, apartments and land in Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero and San Pedro." },
  "/propiedades": { title: "Available properties | ACL Propiedades", description: "Houses, apartments and land for sale and rent in Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero and San Pedro. Filter and book your visit." },
  "/rentas": { title: "Properties for rent | ACL Propiedades", description: "Houses, apartments and commercial spaces for rent in Torreón, Gómez Palacio, Lerdo and La Comarca Lagunera. Filter by price, pets and furnishing, and book a visit." },
  "/terrenos": { title: "Available land | ACL Propiedades", description: "Land in Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero and San Pedro to build your home or your project. Filter and book a visit." },
  "/locales-comerciales": { title: "Available commercial spaces | ACL Propiedades", description: "Commercial spaces for sale and rent in La Comarca Lagunera for your business. Filter by operation, area, price and size, and book a visit." },
  "/naves-industriales": { title: "Available industrial warehouses | ACL Propiedades", description: "Industrial buildings, warehouses and space for rent and sale in Torreón and La Comarca Lagunera. Check size, loading docks and location, and ask for advice." },
  "/calculadora": { title: "How much is your home worth in Torreón? | ACL Propiedades", description: "Get a free estimated value for your house, lot or commercial space in Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero or San Pedro based on lot size, built area and zone." },
  "/vende-tu-casa": { title: "Sell your home or find out what it is worth | ACL Propiedades", description: "Sell your house, land or commercial space in Torreón and La Comarca Lagunera. We estimate its value, promote it and stay with you until closing, with no commitment." },
  "/comparar-creditos": { title: "Compare Infonavit, bank or cash | ACL Propiedades", description: "See side by side how much you need upfront, what you would pay each month and the total cost with Infonavit, a bank or cash." },
  "/simulador-credito": { title: "Infonavit credit simulator | ACL Propiedades", description: "Work out how much Infonavit credit you could get, your monthly payment and the home price you can afford in Torreón and La Laguna. Free and no sign-up." },
  "/desarrollos": { title: "Towers and developments | ACL Propiedades", description: "Apartment towers and gated communities in La Comarca Lagunera, with up-to-date availability. Choose your apartment or your lot." },
  "/testimonios": { title: "What our clients say | ACL Propiedades", description: "Reviews from people who have bought, sold or rented with ACL Propiedades in Torreón, Gómez Palacio, Lerdo and La Comarca Lagunera." },
  "/blog": { title: "Tips for buying, selling and renting in Torreón | ACL Propiedades", description: "Articles and guides on buying, selling, credit and industrial warehouses in Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero and San Pedro." },
  "/nosotros": { title: "About us: real estate advisors in La Laguna | ACL Propiedades", description: "Real estate agency in La Comarca Lagunera: buying and selling houses, apartments, land and industrial warehouses in Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero and San Pedro." },
  "/contacto": { title: "Contact: real estate agency in Torreón | ACL Propiedades", description: "Message us, call us or send us a WhatsApp: an ACL Propiedades advisor helps you buy, sell or rent your home, land or commercial space in La Comarca Lagunera." },
  "/guia-del-comprador": { title: "Home buyer's guide (free PDF) | ACL Propiedades", description: "Budget, loans, paperwork and the step-by-step to buy your home in La Comarca Lagunera, in a PDF guide you can download for free." },
  "/aviso-de-privacidad": { title: "Privacy Notice | ACL Propiedades", description: "How we protect and use your personal data under Mexico's LFPDPPP, and how to exercise your ARCO rights." },
  "/carta-de-derechos": { title: "Consumer Rights Notice | ACL Propiedades", description: "Your rights as a consumer when buying a home with ACL Propiedades, under Mexico's Federal Consumer Protection Law and NOM-247-SE-2021." },
  "/terminos-y-condiciones": { title: "Terms and conditions of use | ACL Propiedades", description: "Terms of use for the ACL Propiedades website, a real estate agency in Torreón and La Comarca Lagunera: property information, prices, visits and data." },
};
