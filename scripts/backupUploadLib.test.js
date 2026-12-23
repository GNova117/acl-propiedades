import { describe, expect, it } from "vitest";
import { chooseDestination, releasesToDelete } from "./backupUploadLib";

describe("dónde se guarda el respaldo", () => {
  it("con el repositorio público nunca como artefacto", () => {
    expect(chooseDestination({ isPrivate: false })).toMatchObject({ mode: "none", problem: expect.stringMatching(/PÚBLICO/) });
    expect(chooseDestination({ isPrivate: false, repo: "a/b", token: "x" }).mode).toBe("repo");
    expect(chooseDestination({ isPrivate: true }).mode).toBe("artifact");
  });
  it("avisa si falta el permiso o el nombre está mal", () => {
    expect(chooseDestination({ isPrivate: true, repo: "a/b" }).problem).toMatch(/BACKUP_REPO_TOKEN/);
    expect(chooseDestination({ isPrivate: true, repo: "https://github.com/a/b", token: "x" }).problem).toMatch(/usuario\/repositorio/);
  });
});

describe("releasesToDelete", () => {
  const now = Date.parse("2027-06-01");
  const r = (tag_name, draft = false) => ({ tag_name, draft });
  it("borra lo vencido, pero siempre deja los 4 completos más nuevos", () => {
    const viejos = ["01", "02", "03", "04", "05", "06"].map((d) => r(`respaldo-2027-01-${d}-1-1`));
    expect(releasesToDelete(viejos, { now, days: 60 }).map((x) => x.tag_name)).toEqual(["respaldo-2027-01-02-1-1", "respaldo-2027-01-01-1-1"]);
  });
  it("los incompletos y los borradores no cuentan entre los 4", () => {
    const lista = [r("respaldo-2027-02-02-1-1-incompleto"), r("respaldo-2027-02-01-1-1", true), r("respaldo-2027-01-01-1-1")];
    expect(releasesToDelete(lista, { now, days: 60 }).map((x) => x.tag_name)).toEqual(["respaldo-2027-02-02-1-1-incompleto", "respaldo-2027-02-01-1-1"]);
  });
  it("no toca lo reciente ni otras releases", () => {
    expect(releasesToDelete([r("respaldo-2027-05-30-1-1-incompleto"), r("v1.0")], { now, days: 60 })).toEqual([]);
  });
});
