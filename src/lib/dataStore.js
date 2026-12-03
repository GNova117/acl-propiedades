import { isSupabaseConfigured } from "./supabaseClient";
import { localBackend } from "./localBackend";
import { supabaseBackend } from "./supabaseBackend";
import { TYPE_FACTORS } from "./seedData";

import { guardBackend } from "./readOnlyMode";

export const db = guardBackend(isSupabaseConfigured ? supabaseBackend : localBackend);
export { TYPE_FACTORS };
