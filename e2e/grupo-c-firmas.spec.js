import { test, expect } from "./fixtures.js";

// Grupo C, tanda 11 (migración 0143): firmas con «visto / abierto» y recordatorios registrados (439) y documentos del expediente por
// actualizar (438).

const diasAtras = (d) => new Date(Date.now() - d * 86400000).toISOString();
const sembrar = (page, clave, valor) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [clave, valor]);
const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

const TOKEN = "a".repeat(64);
const firma = (over = {}) => ({
  id: "sign-t11", token: TOKEN, client_id: null, property_id: null, title: "Contrato de promesa", signer_name: "Marta Ruiz",
  document_b64: "JVBERi0xLjQKJSVFT0YK", doc_sha256: "0".repeat(64), code: "123456", failed_attempts: 0, status: "pendiente",
  expires_at: new Date(Date.now() + 5 * 86400000).toISOString(), created_by: "demo@acl.mx", created_at: diasAtras(4), ...over,
});

test.describe("Grupo C · firmas y documentos por actualizar", () => {
  test("la firma pasa de «sin abrir» a «abrió el enlace» y a «abrió el documento» (439)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin");
    await sembrar(page, "acl_local_signing_requests", [firma()]);
    await go("/admin/firmas");
    await expect(page.getByTestId("signing-progress-unseen")).toContainText("Aún sin abrir el enlace");

    // El cliente abre el enlace…
    await go(`/firmar/${TOKEN}`);
    await expect(page.locator("#sign-code")).toBeVisible();
    await go("/admin/firmas");
    await expect(page.getByTestId("signing-progress-viewed")).toContainText("Abrió el enlace, no el documento");

    // …y después pone el código y abre el documento.
    await go(`/firmar/${TOKEN}`);
    await page.locator("#sign-code").fill("123456");
    await page.getByRole("button", { name: "Abrir documento" }).click();
    await expect.poll(async () => (await leer(page, "acl_local_signing_requests"))[0].opened_at).toBeTruthy();
    await go("/admin/firmas");
    await expect(page.getByTestId("signing-progress-opened")).toContainText("Abrió el documento, falta firmar");
  });

  test("recordar anota cuándo y cuántas veces, y la firma sale de los pendientes de hoy (439)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    // Sin teléfono completo ya no se abre WhatsApp ni se anota: el firmante necesita su número (1102).
    await sembrar(page, "acl_local_clients", [{ id: "cli-firma", name: "Marta Ruiz", type: "comprador", phone: "8711234567", active: true, created_at: diasAtras(10), updated_at: diasAtras(10) }]);
    await sembrar(page, "acl_local_signing_requests", [firma({ client_id: "cli-firma" })]);
    await go("/admin");
    await expect(page.getByText("Firmas sin completar (3 días o más)")).toBeVisible();

    await go("/admin/firmas");
    await page.evaluate(() => { window.open = () => null; }); // sin abrir WhatsApp de verdad
    await press(page.getByRole("button", { name: "Recordar por WhatsApp" }));
    await expect(page.getByTestId("signing-reminded")).toContainText("Recordado hace 0 días (1 vez)");
    const guardada = (await leer(page, "acl_local_signing_requests"))[0];
    expect(guardada.reminder_count).toBe(1);
    expect(guardada.last_reminder_at).toBeTruthy();

    // Ya se le recordó hoy: no se vuelve a listar como pendiente de hoy.
    await go("/admin");
    await expect(page.getByText("Firmas sin completar (3 días o más)")).toHaveCount(0);

    // Con un recordatorio de hace 3 días vuelve a tocar.
    await sembrar(page, "acl_local_signing_requests", [{ ...guardada, last_reminder_at: diasAtras(3) }]);
    await go("/admin");
    await expect(page.getByText("Firmas sin completar (3 días o más)")).toBeVisible();
  });

  test("el expediente avisa de los comprobantes con más de 3 meses y de los que están por cumplirlos (438)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin");
    const doc = (id, doc_type, dias) => ({ id, client_id: "cli-t11", doc_type, file_path: "data:application/pdf;base64,JVBERi0=", captured_at: diasAtras(dias), quality_metrics: {} });
    await sembrar(page, "acl_local_clients", [{ id: "cli-t11", name: "Rosa Expediente", type: "comprador", email: null, phone: null, notes: null, active: true, financiamiento: null, created_at: diasAtras(200), updated_at: diasAtras(200) }]);
    await sembrar(page, "acl_local_client_documents", [
      doc("d-agua-vieja", "agua", 200), doc("d-agua", "agua", 120), // el reciente es el de 120 días: vencido
      doc("d-fiscal", "cedula_fiscal", 80), // por vencer
      doc("d-luz", "luz", 20), // vigente
      doc("d-ine", "ine", 900), // la INE no caduca por antigüedad aquí
    ]);
    await go("/admin/clientes/cli-t11/documentos");
    const aviso = page.getByTestId("docs-renew");
    await expect(aviso).toContainText("2 documentos por actualizar");
    await expect(aviso).toContainText("Agua — tiene 120 días");
    await expect(aviso).toContainText("RFC (Cédula fiscal) — tiene 80 días");
    await expect(aviso).not.toContainText("Luz");
    await expect(aviso).not.toContainText("INE");
    // La marca en la tarjeta solo va en el documento más reciente de cada tipo.
    await expect(page.getByTestId("doc-fresh")).toHaveCount(2);
  });
});
