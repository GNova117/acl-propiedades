// Expediente para el notario o el banco (auditoría 1122). El navegador la llama con el token del enlace y el código de 6 números
// (sin sesión; se despliega con la verificación de JWT activada, con la llave pública de siempre). La base valida el código, lleva la
// cuenta de fallos y anota quién abrió; aquí solo se firman los archivos por 10 minutos. Ver handler.js.

import { handleShare, SIGNED_URL_SECONDS } from "./handler.js";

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
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const one = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
    if (error) throw new Error(error.message);
    return data;
  };

  try {
    const result = await handleShare(payload, {
      open: async (token: string, code: string) => one(await admin.rpc("client_share_open", { p_token: token, p_code: code, p_ip: ip })),
      getClient: async (id: string) => one(await admin.from("clients").select("name, deleted_at").eq("id", id).maybeSingle()),
      getDocuments: async (id: string) => one(await admin.from("client_documents").select("id, doc_type, file_path, captured_at").eq("client_id", id).order("captured_at")) || [],
      sign: async (paths: string[]) => (one(await admin.storage.from("client-documents").createSignedUrls(paths, SIGNED_URL_SECONDS)) || []).map((d: { signedUrl?: string }) => d.signedUrl || null),
    });
    return json(result.status, result.body);
  } catch {
    return json(500, { error: "server_error" });
  }
}

// deno-lint-ignore no-explicit-any
if (typeof (globalThis as any).Deno !== "undefined") {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).Deno.serve(handler);
}
