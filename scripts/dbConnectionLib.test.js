import { describe, expect, it } from "vitest";
import { explainDumpError, parseConnection, toShellExports } from "./dbConnectionLib";

const pooler = (password, port = 5432, user = "postgres.abcdef") => `postgresql://${user}:${password}@aws-0-us-east-1.pooler.supabase.com:${port}/postgres`;

describe("parseConnection", () => {
  it("separa la cadena «Session pooler» y exige cifrado", () => {
    expect(parseConnection(pooler("secreta123")).env).toEqual({
      PGHOST: "aws-0-us-east-1.pooler.supabase.com", PGPORT: "5432", PGUSER: "postgres.abcdef", PGPASSWORD: "secreta123", PGDATABASE: "postgres", PGSSLMODE: "require",
    });
  });
  it("acepta contraseñas con símbolos, codificadas o tal cual", () => {
    for (const raw of ["a@b#c/d?e:f", "100%real", "con espacio", "p'q\"$x`"]) {
      expect(parseConnection(pooler(raw)).env.PGPASSWORD, raw).toBe(raw);
      expect(parseConnection(pooler(encodeURIComponent(raw).replaceAll("'", "%27"))).env.PGPASSWORD, raw).toBe(raw);
    }
  });
  it("la contraseña aparte manda y se usa sin interpretar", () => {
    expect(parseConnection(pooler("[YOUR-PASSWORD]"), "nu%41va@1\n").env.PGPASSWORD).toBe("nu%41va@1");
  });
  it("explica cada cadena que no sirve, sin repetir la contraseña", () => {
    const casos = [
      ["", /Falta el secreto SUPABASE_DB_URL/],
      ["https://abc.supabase.co", /no es una cadena/],
      [pooler("[YOUR-PASSWORD]"), /Falta la contraseña/],
      [pooler(""), /Falta la contraseña/],
      [pooler("clave-secreta", 6543), /Transaction pooler/],
      [pooler("clave-secreta", 5432, "postgres"), /le falta el proyecto/],
      ["postgresql://postgres:clave-secreta@db.abcdef.supabase.co:5432/postgres", /conexión directa/],
    ];
    for (const [url, mensaje] of casos) {
      const { env, problem } = parseConnection(url);
      expect(env).toBeNull();
      expect(problem).toMatch(mensaje);
      expect(problem).not.toContain("clave-secreta");
    }
  });
  it("una base local sigue funcionando, sin exigir cifrado", () => {
    expect(parseConnection("postgresql://postgres:x@localhost/pruebas").env).toEqual({ PGHOST: "localhost", PGPORT: "5432", PGUSER: "postgres", PGPASSWORD: "x", PGDATABASE: "pruebas" });
  });
});

describe("mensajes y comillas", () => {
  it("protege las comillas para bash", () => {
    expect(toShellExports({ PGPASSWORD: "a'b" })).toBe("export PGPASSWORD='a'\\''b'");
  });
  it("traduce los errores conocidos de pg_dump", () => {
    expect(explainDumpError('FATAL:  password authentication failed for user "postgres"')).toMatch(/SUPABASE_DB_PASSWORD/);
    expect(explainDumpError("FATAL:  Tenant or user not found")).toMatch(/región/);
    expect(explainDumpError("aborting because of server version mismatch")).toMatch(/versión/);
    expect(explainDumpError("otra cosa")).toBe("");
  });
});
