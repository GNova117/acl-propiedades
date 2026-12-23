import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isBackupStale, lastBackupAt, ORDER_BY, TABLES, TABLES_LEFT_OUT } from "./backup";
import { STORAGE_BUCKETS } from "./backupFiles";

const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
const unique = (values) => [...new Set(values)].sort();

describe("el respaldo del panel no se queda atrás de la base", () => {
  it("cada tabla está en el respaldo o en la lista de las que se dejan fuera", () => {
    const real = unique([...schema.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_0-9]+)\s*\(/gi)].map((m) => m[1]));
    expect(real.length).toBeGreaterThan(100);
    expect(unique([...TABLES, ...TABLES_LEFT_OUT])).toEqual(real);
    expect(TABLES.filter((t) => TABLES_LEFT_OUT.includes(t))).toEqual([]);
    expect(Object.keys(ORDER_BY).filter((t) => !TABLES.includes(t))).toEqual([]);
  });
  it("trae todos los grupos de archivos", () => {
    const inserts = [...schema.matchAll(/insert into storage\.buckets[^;]*;/gi)].map((m) => m[0]).join("\n");
    const real = unique([...inserts.matchAll(/\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]));
    expect(real.length).toBeGreaterThan(10);
    expect(unique(STORAGE_BUCKETS.map((b) => b.id))).toEqual(real);
  });
});

describe("lastBackupAt / isBackupStale sin almacenamiento disponible", () => {
  it("no revientan y se quedan del lado seguro (se asume que el respaldo está vencido)", () => {
    expect(lastBackupAt()).toBeNull();
    expect(isBackupStale()).toBe(true);
  });
});
