import { describe, expect, it } from "vitest";
import { canonicalTipoSociedad, composeRazonSocial, splitRazonSocial } from "./razonSocial";

describe("splitRazonSocial", () => {
  it("separa el nombre del tipo de sociedad, aunque esté escrito sin puntos o en minúsculas", () => {
    expect(splitRazonSocial("AUTOMOTRIZ ELFER, S.A. DE C.V.")).toEqual({ nombre: "AUTOMOTRIZ ELFER", tipo: "S.A. de C.V." });
    expect(splitRazonSocial("Automotriz Elfer SA de CV")).toEqual({ nombre: "Automotriz Elfer", tipo: "S.A. de C.V." });
    expect(splitRazonSocial("Grupo Laguna S. de R.L. de C.V.")).toEqual({ nombre: "Grupo Laguna", tipo: "S. de R.L. de C.V." });
    expect(splitRazonSocial("Colegio Torreón, A.C.")).toEqual({ nombre: "Colegio Torreón", tipo: "A.C." });
    expect(splitRazonSocial("Constructora del Norte Sociedad Anónima de Capital Variable")).toEqual({ nombre: "Constructora del Norte", tipo: "S.A. de C.V." });
  });

  it("sin tipo reconocible todo es el nombre (así una razón social incompleta pide el tipo)", () => {
    expect(splitRazonSocial("AUTOMOTRIZ ELFER")).toEqual({ nombre: "AUTOMOTRIZ ELFER", tipo: "" });
    expect(splitRazonSocial("")).toEqual({ nombre: "", tipo: "" });
    expect(splitRazonSocial("Hernández, Juan")).toEqual({ nombre: "Hernández, Juan", tipo: "" });
  });

  it("un tipo escrito a mano que no está en la lista se reconoce después de la última coma", () => {
    expect(splitRazonSocial("DISTRIBUIDORA DEL NORTE, S. EN C.")).toEqual({ nombre: "DISTRIBUIDORA DEL NORTE", tipo: "S. EN C." });
  });
});

describe("composeRazonSocial", () => {
  it("junta nombre y tipo; si el nombre va en mayúsculas, el tipo también", () => {
    expect(composeRazonSocial("AUTOMOTRIZ ELFER", "S.A. de C.V.")).toBe("AUTOMOTRIZ ELFER, S.A. DE C.V.");
    expect(composeRazonSocial("Automotriz Elfer", "sa de cv")).toBe("Automotriz Elfer, S.A. de C.V.");
    expect(composeRazonSocial("Taller López ", "S. en C.")).toBe("Taller López, S. en C.");
  });

  it("persona física o sin tipo: solo el nombre; sin nombre: vacío", () => {
    expect(composeRazonSocial("JUAN PÉREZ", "Persona física")).toBe("JUAN PÉREZ");
    expect(composeRazonSocial("JUAN PÉREZ", "")).toBe("JUAN PÉREZ");
    expect(composeRazonSocial("", "S.A.")).toBe("");
  });

  it("ida y vuelta: lo que se guarda se vuelve a separar igual", () => {
    for (const [nombre, tipo] of [["AUTOMOTRIZ ELFER", "S.A. de C.V."], ["Grupo Laguna", "S. de R.L."], ["Escuela", "A.C."]]) {
      expect(splitRazonSocial(composeRazonSocial(nombre, tipo))).toEqual({ nombre, tipo });
    }
  });
});

describe("canonicalTipoSociedad", () => {
  it("lleva a la forma de la lista lo que se escribió distinto; lo desconocido queda tal cual", () => {
    expect(canonicalTipoSociedad("s de rl de cv")).toBe("S. de R.L. de C.V.");
    expect(canonicalTipoSociedad(" S. en C. ")).toBe("S. en C.");
  });
});
