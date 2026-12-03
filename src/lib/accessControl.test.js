import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_ROLE_SLUG } from "./accessControl";

describe("rol de solo lectura", () => {
  it("la base de datos solo impide que el administrador sea de solo lectura (migración 0119)", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/0119_rol_de_visita_con_cualquier_apartado.sql", import.meta.url), "utf8");
    expect(sql).toContain(`check (not read_only or slug <> '${ADMIN_ROLE_SLUG}')`);
    // Ya no limita los apartados que puede tener
    expect(sql).not.toMatch(/sections <@/);
  });
});
