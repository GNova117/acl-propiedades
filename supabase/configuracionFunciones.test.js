import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// supabase/config.toml decide si cada función exige sesión (verify_jwt). Una función pública sin su secreto quedaría abierta a cualquiera.
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const config = Object.fromEntries([...read("./config.toml").matchAll(/^\[functions\.([\w-]+)\]\nverify_jwt = (true|false)$/gm)].map((m) => [m[1], m[2] === "true"]));
const functions = readdirSync(new URL("./functions/", import.meta.url)).filter((name) => existsSync(new URL(`./functions/${name}/index.ts`, import.meta.url)));

describe("supabase/config.toml", () => {
  it("tiene todas las funciones y ninguna de más", () => {
    expect(Object.keys(config).sort()).toEqual([...functions].sort());
  });

  it.each(functions)("%s: sin verificación de sesión solo si comprueba su propio secreto", (name) => {
    const checksSecret = read(`./functions/${name}/index.ts`).includes(`isCronAuthorized(req, "${name}")`);
    expect(config[name], checksSecret ? "la llama la base: verify_jwt = false" : "no comprueba x-cron-secret: verify_jwt = true").toBe(!checksSecret);
  });
});
