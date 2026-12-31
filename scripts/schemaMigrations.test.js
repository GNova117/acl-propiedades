import { describe, expect, it } from "vitest";
import { automaticProblem, claimsReexecutable, createdObjects, migrationFileName, nameConflicts, parseMigrationFileName, planBaseline, planMigrations, probePending, safeDbError, slugify, splitSchema } from "./schemaMigrations";

const RULE = "-- ─────────────────────────────────────────────";
const sample = ["-- Esquema", "create table a (id int);", "", RULE, "-- Segundo bloque (2026-11-18)", "-- (bloque re-ejecutable)", RULE, "create table b (id int);", "", RULE, "-- Tercero", RULE, "create table c (id int);", ""].join("\n");

describe("splitSchema", () => {
  it("parte en bloques por encabezado y al unirlos devuelve el texto exacto", () => {
    const parts = splitSchema(sample);
    expect(parts.map((p) => p.title)).toEqual(["Esquema base", "Segundo bloque (2026-11-18)", "Tercero"]);
    expect(parts.map((p) => p.sql).join("")).toBe(sample);
    expect(parts[1].sql).toContain("create table b");
    expect(parts[1].sql).not.toContain("create table c");
  });
  it("una línea suelta de ─── que no abre un encabezado no parte nada", () => {
    const text = ["create table a (id int);", RULE, "select 1;", ""].join("\n");
    expect(splitSchema(text)).toHaveLength(1);
  });
  it("sin encabezados es un solo bloque", () => {
    expect(splitSchema("select 1;\n")).toHaveLength(1);
  });
});

describe("nombres", () => {
  it("slugify quita acentos, fechas y signos", () => {
    expect(slugify("Verificación en dos pasos y dispositivos del panel (2026-11-18)")).toBe("verificacion_en_dos_pasos_y_dispositivos_del_panel");
    expect(slugify("")).toBe("");
    expect(slugify("x".repeat(100)).length).toBeLessThanOrEqual(60);
  });
  it("numera con cuatro dígitos y se puede leer de vuelta", () => {
    expect(migrationFileName(6, "Catálogo de materiales")).toBe("0007_catalogo_de_materiales.sql");
    expect(parseMigrationFileName("0007_catalogo_de_materiales.sql")).toEqual({ version: "0007", name: "catalogo_de_materiales" });
    expect(parseMigrationFileName("README.md")).toBeNull();
    expect(parseMigrationFileName("7_x.sql")).toBeNull();
  });
  it("reconoce los bloques que se declaran re-ejecutables", () => {
    expect(claimsReexecutable("-- (bloque re-ejecutable: puede copiarse...)")).toBe(true);
    expect(claimsReexecutable("create table x ();")).toBe(false);
  });
});

describe("planMigrations", () => {
  const files = ["0001_a.sql", "0002_b.sql", "0003_c.sql", "0004_d.sql", "LEEME.md"];
  it("devuelve lo pendiente en orden, o hasta un tope", () => {
    expect(planMigrations(files, []).map((m) => m.version)).toEqual(["0001", "0002", "0003", "0004"]);
    expect(planMigrations(files, ["0001", "0002"]).map((m) => m.version)).toEqual(["0003", "0004"]);
    expect(planMigrations(files, ["0001"], { to: "0003" }).map((m) => m.version)).toEqual(["0002", "0003"]);
    expect(planMigrations(files, ["0001", "0002", "0003", "0004"])).toEqual([]);
  });
  it("se niega a aplicar si hay un hueco o la base trae algo desconocido", () => {
    expect(() => planMigrations(files, ["0001", "0003"])).toThrow(/después de una pendiente/);
    expect(() => planMigrations(files, ["0001", "0099"])).toThrow(/no existen en el repositorio/);
  });
});

describe("publicación automática", () => {
  const files = ["0001_a.sql", "0002_b.sql", "0003_c.sql"];

  it("marcar hasta una versión llena los huecos", () => {
    expect(planBaseline(files, ["0002"], "0002").map((m) => m.version)).toEqual(["0001"]);
    expect(() => planBaseline(files, [], "0009")).toThrow("0009");
  });

  it("detecta un número usado por otra migración (sin nombre no se compara)", () => {
    expect(nameConflicts(files, [{ version: "0001", name: "a" }, { version: "0002", name: "otra" }, { version: "0003", name: "" }])).toEqual([{ version: "0002", inDatabase: "otra", inRepository: "b" }]);
  });

  it("no toca una base de la que no se sabe qué tiene", () => {
    expect(automaticProblem([], [])).toBe("");
    expect(automaticProblem([], ["x"])).toContain("no tiene anotada");
    expect(automaticProblem(["0001"], ["x"])).toBe("");
    expect(automaticProblem(["0001"], ["x", "y"], { max: 1 })).toContain("Faltan 2");
  });

  it("los errores no llevan datos de las filas ni la conexión", () => {
    const out = safeDbError("psql:a.sql:3: ERROR:  duplicate key\nDETAIL:  Key (email)=(ana@correo.mx) already exists.\nLINE 1: insert into x values ('Ana')\nFATAL: postgresql://u:clave@h/db");
    expect(out).toContain("duplicate key");
    expect(out).not.toMatch(/ana@correo|'Ana'|clave/);
    expect(safeDbError("")).toBe("Error de la base (sin detalle).");
  });

  it("adivina si una migración sin anotar ya se corrió", () => {
    const sql = "-- create table comentada (id int);\ncreate table if not exists citas (id int);\nalter table t add column if not exists uno int, add column dos int;\ncreate or replace function f(a int) returns int";
    expect(createdObjects(sql)).toEqual(["tabla citas", "columna t.uno", "columna t.dos", "función f"]);
    const [one, two] = probePending([{ version: "0001", file: "a", sql }, { version: "0002", file: "b", sql: "update t set uno = 1;" }], ["tabla citas", "columna t.uno", "función f"]);
    expect(one).toMatchObject({ missing: ["columna t.dos"], unknown: false });
    expect(two).toMatchObject({ missing: [], unknown: true });
  });
});
