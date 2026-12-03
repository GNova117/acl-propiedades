import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_ROLE_SLUG, READ_ONLY_SECTION_KEYS, SECTION_KEYS, onlyReadOnlySections, sectionsFor } from "./accessControl";

describe("rol de solo lectura", () => {
  it("solo puede tener apartados sin información de clientes ni de dinero", () => {
    const forbidden = ["clientes", "prospectos", "mensajes", "liquidaciones", "gastos", "reportes", "documentos_legales", "roles", "agenda", "visitas", "secretaria", "bitacora", "valuacion", "credito_infonavit", "inspecciones", "remodelaciones", "materiales", "construccion", "novedades"];
    for (const key of forbidden) expect(READ_ONLY_SECTION_KEYS, key).not.toContain(key);
    for (const key of READ_ONLY_SECTION_KEYS) expect(SECTION_KEYS, key).toContain(key);
  });

  it("sectionsFor y onlyReadOnlySections filtran a la lista permitida", () => {
    expect(sectionsFor(false)).toBe(SECTION_KEYS);
    expect(sectionsFor(true)).toBe(READ_ONLY_SECTION_KEYS);
    expect(onlyReadOnlySections(["propiedades", "clientes", "liquidaciones", "zonas"])).toEqual(["propiedades", "zonas"]);
    expect(onlyReadOnlySections(undefined)).toEqual([]);
  });

  it("la lista coincide con el check de la base de datos (migración 0118)", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/0118_rol_de_visita_solo_lectura.sql", import.meta.url), "utf8");
    const match = sql.match(/sections <@ array\[([^\]]+)\]/);
    expect(match, "no se encontró el check de apartados en la migración").toBeTruthy();
    const inSql = [...match[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...inSql].sort()).toEqual([...READ_ONLY_SECTION_KEYS].sort());
    expect(sql).toContain(`slug <> '${ADMIN_ROLE_SLUG}'`);
  });
});
