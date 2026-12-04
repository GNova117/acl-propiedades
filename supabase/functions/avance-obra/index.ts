// Avance de obra para el cliente (auditoría 451). El navegador del cliente la llama con el token de su enlace (sin sesión: va la llave
// anónima de siempre, así que se despliega con la verificación de JWT activada). Valida el enlace y devuelve URLs firmadas de las fotos
// de avance del bucket privado `remodel-progress`; ver handler.js para lo que sí y lo que nunca se comparte.

import { handleAvance, SIGNED_URL_SECONDS } from "./handler.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

  const { createClient } = await import("jsr:@supabase/supabase-js@2");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const payload = await req.json().catch(() => ({}));

  try {
    const result = await handleAvance(payload, {
      getLink: async (token: string) => {
        const { data, error } = await admin.from("remodel_share_links").select("token, remodel_project_id, expires_at, revoked_at").eq("token", token).maybeSingle();
        if (error) throw new Error(error.message);
        return data;
      },
      getProject: async (id: string) => {
        const { data, error } = await admin.from("remodel_projects").select("name").eq("id", id).maybeSingle();
        if (error) throw new Error(error.message);
        return data;
      },
      getEntries: async (projectId: string) => {
        const { data, error } = await admin.from("remodel_progress_entries").select("id, entry_type, file_path, note, created_at").eq("remodel_project_id", projectId);
        if (error) throw new Error(error.message);
        return data || [];
      },
      sign: async (paths: string[]) => {
        const { data, error } = await admin.storage.from("remodel-progress").createSignedUrls(paths, SIGNED_URL_SECONDS);
        if (error) throw new Error(error.message);
        return (data || []).map((d: { signedUrl?: string }) => d.signedUrl || null);
      },
    });
    return json(result.status, result.body);
  } catch {
    return json(500, { error: "server_error" });
  }
}

// Solo dentro de Deno (en las pruebas se importa handler.js y no se arranca el servidor).
// deno-lint-ignore no-explicit-any
if (typeof (globalThis as any).Deno !== "undefined") {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).Deno.serve(handler);
}
