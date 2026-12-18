import { describe, expect, it } from "vitest";
import { NAV, shownInMenu } from "./adminNav";
import { accessibleDestinations } from "./sectionSearch";
import { ICON_BY_PATH } from "./navIcons";

const entry = (to) => NAV.find((e) => e.to === to);

describe("Seguridad y Mis avisos para un asesor", () => {
  it("la oficina (sin asesor vinculado) los sigue viendo en el menú", () => {
    expect(shownInMenu(entry("/admin/seguridad"), null)).toBe(true);
    expect(shownInMenu(entry("/admin/mis-avisos"), null)).toBe(true);
  });

  it("con «Mi perfil» se abren desde ahí y no ocupan el menú; lo demás no cambia", () => {
    expect(shownInMenu(entry("/admin/seguridad"), "advisor-1")).toBe(false);
    expect(shownInMenu(entry("/admin/mis-avisos"), "advisor-1")).toBe(false);
    expect(shownInMenu(entry("/admin/mi-perfil"), "advisor-1")).toBe(true);
    expect(shownInMenu(entry("/admin/ayuda"), "advisor-1")).toBe(true);
  });

  it("la lupa de apartados los sigue encontrando", () => {
    const paths = accessibleDestinations(NAV, () => false, "advisor-1").map((d) => d.to);
    expect(paths).toContain("/admin/seguridad");
    expect(paths).toContain("/admin/mis-avisos");
  });
});

describe("iconos del menú", () => {
  it("«Mis avisos» y «Prospectos» ya no repiten el icono de otro renglón cercano", () => {
    expect(ICON_BY_PATH["/admin/mis-avisos"]).toBe("bell");
    expect(ICON_BY_PATH["/admin/mis-avisos"]).not.toBe(ICON_BY_PATH["/admin"]);
    expect(ICON_BY_PATH["/admin/prospectos"]).not.toBe(ICON_BY_PATH["/admin/mi-perfil"]);
  });
});
