// @vitest-environment jsdom
// La lista de zonas con buscador: lo escrito deja solo las que coinciden, Enter elige la primera y la elegida no desaparece.
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ensurePagesLocale } from "../i18n";
import ZoneSelect from "./ZoneSelect";

await ensurePagesLocale(); // los textos de las zonas van con las páginas, no con la carga inicial

afterEach(cleanup);

const ZONES = [
  { id: "z1", name: "Torreón" },
  { id: "z2", name: "Torreón - La Rosita" },
  { id: "z3", name: "Torreón - Las Villas" },
  { id: "z4", name: "Gómez Palacio - Filadelfia" },
  { id: "z5", name: "Lerdo - Las Villas" },
];

function Harness({ valueKey = "name", initial = "", onPick = () => {}, ...rest }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="zona">Zona</label>
      <ZoneSelect
        id="zona"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          onPick(e.target.value);
        }}
        zones={ZONES}
        valueKey={valueKey}
        emptyLabel="—"
        {...rest}
      />
    </>
  );
}

const optionTexts = () => [...screen.getByLabelText("Zona").querySelectorAll("option")].map((o) => o.textContent);

describe("ZoneSelect", () => {
  it("sin buscar muestra todas, agrupadas por ciudad", () => {
    render(<Harness />);
    expect(optionTexts()).toEqual(["—", "Torreón", "La Rosita", "Las Villas", "Filadelfia", "Las Villas"]);
    expect([...screen.getByLabelText("Zona").querySelectorAll("optgroup")].map((g) => g.label)).toEqual(["Torreón", "Gómez Palacio", "Lerdo"]);
  });

  it("lo escrito filtra la lista sin importar acentos ni orden de palabras", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "villas lerdo" } });
    expect(optionTexts()).toEqual(["—", "Las Villas"]);
    expect(screen.getByText(/1 zona coincide/)).toBeInTheDocument();
  });

  it("Enter elige la primera que coincide", () => {
    const onPick = vi.fn();
    render(<Harness valueKey="id" onPick={onPick} />);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "filadelfia" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(onPick).toHaveBeenCalledWith("z4");
    expect(screen.getByLabelText("Zona")).toHaveValue("z4");
  });

  it("la zona elegida se queda en la lista aunque no coincida con lo escrito", () => {
    render(<Harness initial="Torreón - La Rosita" />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "filadelfia" } });
    expect(optionTexts()).toEqual(["—", "La Rosita", "Filadelfia"]);
    expect(screen.getByLabelText("Zona")).toHaveValue("Torreón - La Rosita");
  });

  it("sin coincidencias lo dice", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByText("Ninguna zona coincide con «zzz».")).toBeInTheDocument();
    expect(optionTexts()).toEqual(["—"]); // el aviso va debajo, no como opción que no se puede elegir
  });

  it("clearOnPick limpia el buscador al elegir con Enter", () => {
    render(<Harness clearOnPick />);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "rosita" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(search).toHaveValue("");
  });
});
