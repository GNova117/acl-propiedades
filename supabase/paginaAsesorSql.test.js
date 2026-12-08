import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Migración «Página y tarjeta digital del asesor». Se probó contra un Postgres 16 real (supabase/testdb/tests/46_pagina_del_asesor.sql):
// slug único y estable, el asesor no lo cambia pero la oficina sí, y lo que escriben en la página llega a ese asesor. Estas pruebas
// vigilan que el SQL no pierda piezas.
const dir = new URL("./migrations/", import.meta.url);
const file = readFileSync(new URL("0160_pagina_y_tarjeta_digital_del_asesor.sql", dir), "utf8");

describe("migración 0160: página y tarjeta digital del asesor", () => {
  it("agrega el slug único y se rellena a los asesores que ya existían", () => {
    expect(file).toContain("add column if not exists slug text");
    expect(file).toContain("create unique index if not exists advisors_slug_key on advisors (slug)");
    expect(file).toContain("update advisors set name = name where slug is null");
  });

  it("el slug solo se genera si falta (no cambia con el nombre) y el asesor no lo puede editar", () => {
    expect(file).toMatch(/if new\.slug is not null and btrim\(new\.slug\) <> '' then\s+return new;/);
    expect(file).toContain("new.slug := old.slug");
    expect(file).toContain("if not has_admin_section('asesores')");
  });

  it("el guard sigue protegiendo lo que ya protegía (activo y visible en el equipo)", () => {
    expect(file).toContain("new.active := old.active");
    expect(file).toContain("new.show_in_team := old.show_in_team");
  });

  it("los mensajes de la página guardan su asesor y avisan por WhatsApp, push y prospecto", () => {
    expect(file).toContain("add column if not exists advisor_id uuid references advisors(id)");
    expect(file).toContain("create or replace function notify_new_contact_message()");
    expect(file).toContain("new.advisor_id is not null");
    expect(file).toContain("'advisorId', new.advisor_id");
    expect(file).toContain("create or replace function advisor_message_to_prospect()");
    expect(file).toContain("new.channel <> 'asesor'");
    expect(file).toContain("on conflict (message_id) do nothing");
  });

  it("conserva lo que ya hacía el aviso de WhatsApp (asesores de la propiedad y de la cita)", () => {
    expect(file).toContain("from property_advisors pa");
    expect(file).toContain("new.details ->> 'advisor_id'");
  });
  it("el público lee la tarjeta por función (ya no lee teléfono ni correo de advisors directo) y solo de quien está visible", () => {
    expect(file).toContain("grant select (slug) on advisors to anon");
    expect(file).toContain("create function team_advisors()");
    expect(file).toContain("create or replace function advisor_by_slug(p_slug text)");
    expect(file).toContain("a.active = true");
    expect(file).toContain("a.show_in_team = true");
    expect(file).toContain("grant execute on function advisor_by_slug(text) to anon, authenticated");
  });

  it("los avisos usan el secreto de su función, nunca el maestro", () => {
    expect(file).toContain("cron_secret_for('mensaje-contacto-whatsapp')");
    expect(file).toContain("cron_secret_for('enviar-push')");
    expect(file).not.toContain("name = 'agenda_cron_secret'");
  });
});
