import { describe, expect, it } from "vitest";
import { encryptBackup, inspectBackup } from "./backupCrypto";

const backup = JSON.stringify({ meta: { created_at: "2026-12-29T00:00:00Z", errors: {} }, tables: { clients: [{ id: 1 }, { id: 2 }], zones: [] } });

describe("respaldo con contraseña", () => {
  it("cifra y, con la contraseña, cuenta lo que trae", async () => {
    const sealed = await encryptBackup(backup, "secreta-123");
    expect(sealed).not.toContain("clients");
    const report = await inspectBackup(sealed, "secreta-123");
    expect(report.counts).toEqual({ clients: 2, zones: 0 });
    expect(report.rows).toBe(2);
  });

  it("avisa si falta la contraseña, si no es la correcta o si no es un respaldo", async () => {
    const sealed = await encryptBackup(backup, "secreta-123");
    await expect(inspectBackup(sealed)).rejects.toMatchObject({ code: "need_password" });
    await expect(inspectBackup(sealed, "otra")).rejects.toMatchObject({ code: "bad_password" });
    await expect(inspectBackup("hola")).rejects.toMatchObject({ code: "not_backup" });
  });
});
