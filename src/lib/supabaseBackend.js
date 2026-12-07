// Backend con Supabase. Antes era un solo archivo de miles de líneas; ahora cada tema vive en su módulo de src/lib/backend/supabase/ y aquí solo se juntan.
// Todos los módulos comparten el mismo objeto (los métodos se llaman entre sí con `this`), así que `db.método()` funciona igual.
//
// 519: el sitio público solo descarga lo que usa (propiedades, catálogo, contenido, agenda de visitas, casas abiertas y la
// sesión). Lo del panel (supabaseBackendPanel.js: cuentas, clientes, documentos, prospectos, ventas, operaciones…) se baja la
// primera vez que alguien llama a uno de sus métodos: cada uno está aquí desde el principio como un método `async` que espera
// esa descarga y luego hace lo mismo de siempre, con el mismo `this`. Antes eran ~46 kB comprimidos en cada página pública.
import { sessionMethods } from "./backend/supabase/session.js";
import { propertiesMethods } from "./backend/supabase/properties.js";
import { catalogMethods } from "./backend/supabase/catalog.js";
import { contentMethods } from "./backend/supabase/content.js";
import { agendaMethods } from "./backend/supabase/agenda.js";
import { openHousesMethods } from "./backend/supabase/openHouses.js";
import { PANEL_METHOD_NAMES } from "./backend/supabase/panelMethodNames.js";

let panel = null;
// Una sola descarga para todos; si falla (sin red), la próxima llamada lo vuelve a intentar.
export const loadPanelMethods = () =>
  (panel ||= import("./supabaseBackendPanel.js")
    .then((module) => module.panelMethods)
    .catch((err) => {
      panel = null;
      throw err;
    }));

const panelStubs = Object.fromEntries(
  PANEL_METHOD_NAMES.map((name) => [
    name,
    async function (...args) {
      const methods = await loadPanelMethods();
      return methods[name].apply(this, args);
    },
  ]),
);

export const supabaseBackend = {
  ...panelStubs,
  ...sessionMethods,
  ...propertiesMethods,
  ...catalogMethods,
  ...contentMethods,
  ...agendaMethods,
  ...openHousesMethods,
};
