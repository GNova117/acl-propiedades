import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Migración «Aviso push cuando una propiedad le encaja a un prospecto». Estas pruebas vigilan que el SQL no pierda piezas; la lógica de
// qué avisar se prueba en supabase/functions/_shared/prospectMatchPush.test.js.
const dir = new URL("./migrations/", import.meta.url);
const file = readFileSync(new URL("0161_aviso_push_cuando_una_propiedad_le_encaja_a_un_prospecto.sql", dir), "utf8");

describe("migración 0161: aviso push de «le encaja»", () => {
  it("recuerda qué novedad ya se avisó (una por propiedad, tipo e instante) y nadie más que la función la lee", () => {
    expect(file).toContain("create table if not exists property_match_pushes");
    expect(file).toContain("primary key (property_id, kind, event_at)");
    expect(file).toContain("check (kind in ('new', 'priceDrop'))");
    expect(file).toContain("alter table property_match_pushes enable row level security");
    // Solo políticas restrictivas (las de solo lectura, migración 0118): ninguna permisiva que le abra la tabla a alguien más.
    for (const policy of file.match(/create policy[^;]*property_match_pushes[^;]*;/g) || []) expect(policy).toContain("as restrictive");
    expect(file.match(/create policy "Solo lectura: [^"]+" on property_match_pushes/g)).toHaveLength(3);
  });

  it("programa la función cada hora con el secreto de cron, como las demás", () => {
    expect(file).toContain("'prospecto-coincidencias'");
    expect(file).toContain("'15 * * * *'");
    expect(file).toContain("/functions/v1/prospecto-coincidencias");
    expect(file).toContain("'x-cron-secret'");
    // Un secreto por función (migración 0124): nunca el maestro tal cual.
    expect(file).toContain("cron_secret_for('prospecto-coincidencias')");
    expect(file).not.toContain("name = 'agenda_cron_secret'");
  });
});
