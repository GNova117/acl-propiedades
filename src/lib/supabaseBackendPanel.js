// 519: lo del backend de Supabase que solo usa el panel (o una página con enlace privado: firma, expediente, selección…).
// supabaseBackend.js lo baja la primera vez que alguien llama a uno de estos métodos; el sitio público no lo descarga.
import { adminMethods } from "./backend/supabase/admin.js";
import { clientsMethods } from "./backend/supabase/clients.js";
import { documentsMethods } from "./backend/supabase/documents.js";
import { prospectsMethods } from "./backend/supabase/prospects.js";
import { salesMethods } from "./backend/supabase/sales.js";
import { operationsMethods } from "./backend/supabase/operations.js";
import { construccionMethods } from "./backend/supabase/construccion.js";
import { sharedOperationsMethods } from "./backend/supabase/sharedOperations.js";

export const panelMethods = {
  ...adminMethods,
  ...clientsMethods,
  ...documentsMethods,
  ...prospectsMethods,
  ...salesMethods,
  ...operationsMethods,
  ...construccionMethods,
  ...sharedOperationsMethods,
};
