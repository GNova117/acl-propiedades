// @vitest-environment jsdom
// 493: la tarjeta «¿Te interesa esta propiedad?» de la ficha (nombre y teléfono → mensaje a Mensajes con la propiedad).
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensurePagesLocale } from "../i18n";
import { resetSharedContact } from "../lib/sharedContact";

const submitContactMessage = vi.fn();
vi.mock("../lib/dataStore", () => ({ db: { submitContactMessage: (...args) => submitContactMessage(...args) } }));
vi.mock("../lib/conversions", () => ({ trackConversion: vi.fn() }));

const { default: ContactRequestCard } = await import("./ContactRequestCard");
// La tarjeta vive en la ficha (página diferida): sus textos van en la parte «páginas» de las traducciones (548).
await ensurePagesLocale();

const property = { id: "p1", code: "ACL-1001", title: "Casa en Senderos", slug: "casa-en-senderos" };

const renderCard = () =>
  render(
    <MemoryRouter>
      <ContactRequestCard property={property} />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  resetSharedContact(); // lo compartido entre formularios vive en memoria del módulo: cada prueba parte de cero
  submitContactMessage.mockReset();
  submitContactMessage.mockResolvedValue({});
});
afterEach(cleanup);

describe("ContactRequestCard", () => {
  it("pide nombre y un teléfono de al menos 10 dígitos antes de enviar", async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(screen.getByRole("button", { name: "Quiero que me contacten" }));
    expect(submitContactMessage).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Nombre completo"), "Ana");
    await user.type(screen.getByLabelText("Teléfono"), "12345");
    await user.click(screen.getByRole("button", { name: "Quiero que me contacten" }));
    expect(submitContactMessage).not.toHaveBeenCalled();
    expect(screen.getByText("Escribe un teléfono de al menos 10 dígitos")).toBeInTheDocument();
  });

  it("con datos válidos manda la solicitud ligada a la propiedad y agradece", async () => {
    const user = userEvent.setup();
    renderCard();
    await user.type(screen.getByLabelText("Nombre completo"), "Ana López");
    await user.type(screen.getByLabelText("Teléfono"), "871 123 4567");
    await user.click(screen.getByRole("button", { name: "Quiero que me contacten" }));
    await waitFor(() => expect(submitContactMessage).toHaveBeenCalledTimes(1));
    const payload = submitContactMessage.mock.calls[0][0];
    expect(payload).toMatchObject({ name: "Ana López", phone: "871 123 4567", property_id: "p1" });
    expect(payload.message).toContain("ACL-1001");
    expect(await screen.findByText("¡Listo! Un asesor te contactará muy pronto.")).toBeInTheDocument();
  });

  // 507: WhatsApp y Llamar, directos y sin llenar nada (la tarjeta va en la barra lateral fija de la ficha).
  it("ofrece WhatsApp y Llamar directos, sin pedir datos", async () => {
    renderCard();
    const whatsapp = screen.getByRole("link", { name: "WhatsApp" });
    expect(whatsapp).toHaveAttribute("href", expect.stringMatching(/^https:\/\/wa\.me\/\d+\?text=/));
    expect(decodeURIComponent(whatsapp.getAttribute("href"))).toContain("Casa en Senderos (ACL-1001)");
    expect(screen.getByRole("link", { name: /Llamar a la oficina/ })).toHaveAttribute("href", expect.stringMatching(/^tel:\+52\d{10}$/));
  });

  it("si ya escribió nombre y teléfono, el clic en WhatsApp también queda en Mensajes", async () => {
    const user = userEvent.setup();
    renderCard();
    const whatsapp = screen.getByRole("link", { name: "WhatsApp" });
    whatsapp.addEventListener("click", (event) => event.preventDefault()); // jsdom no navega
    await user.click(whatsapp);
    expect(submitContactMessage).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Nombre completo"), "Ana López");
    await user.type(screen.getByLabelText("Teléfono"), "871 123 4567");
    expect(decodeURIComponent(whatsapp.getAttribute("href"))).toContain("Hola, soy Ana López.");
    await user.click(whatsapp);
    await waitFor(() => expect(submitContactMessage).toHaveBeenCalledTimes(1));
    expect(submitContactMessage.mock.calls[0][0]).toMatchObject({ name: "Ana López", channel: "whatsapp", property_id: "p1" });
  });
});
