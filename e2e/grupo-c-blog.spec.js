import { test, expect } from "./fixtures.js";

// Grupo C, tanda 5 (migración 0137): categoría, etiquetas, autor, dirección editable, SEO, versión en inglés, publicación programada,
// vista previa y paginación del blog.

const unDiaDespues = () => {
  const d = new Date(Date.now() + 86400000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`;
};

const llenar = async (page, { titulo, categoria = "", etiquetas = "", autor = "", cuerpo = "Texto del artículo de prueba." }) => {
  await page.fill("#blog-title", titulo);
  await page.fill("#blog-body", cuerpo);
  if (categoria) await page.fill("#blog-category", categoria);
  if (etiquetas) await page.fill("#blog-tags", etiquetas);
  if (autor) await page.fill("#blog-author", autor);
};

test.describe("Grupo C · blog", () => {
  test("categoría, etiquetas, autor, dirección y versión en inglés salen en el sitio (200, 418)", async ({ page, seedAdminSession, go, press, abrirMenuSitio }) => {
    await seedAdminSession();
    await go("/admin/blog/nuevo");
    await llenar(page, { titulo: "Cómo pedir un crédito QA", categoria: "Comprar QA", etiquetas: "Crédito, infonavit, crédito", autor: "Ana QA" });
    // La dirección se arma sola con el título.
    await expect(page.locator("#blog-slug")).toHaveValue("como-pedir-un-credito-qa");
    // Versión en inglés.
    await page.locator(".blog-english summary").click();
    await page.fill("#blog-title-en", "How to get a mortgage QA");
    await page.fill("#blog-body-en", "English body of the test article.");
    await page.locator("form input[type=checkbox]").first().check();
    await press(page.locator("form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/blog");

    const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_blog_posts") || "[]").find((p) => p.slug === "como-pedir-un-credito-qa"));
    expect(guardado).toMatchObject({ category: "Comprar QA", tags: ["crédito", "infonavit"], author_name: "Ana QA", title_en: "How to get a mortgage QA" });

    await go("/blog");
    const tarjeta = page.locator(".blog-card", { hasText: "Cómo pedir un crédito QA" });
    await expect(tarjeta).toContainText("Comprar QA");
    await expect(tarjeta).toContainText("Por Ana QA");
    // Filtrar por categoría.
    await press(page.getByRole("link", { name: "Comprar QA", exact: true }));
    await expect(page).toHaveURL(/categoria=Comprar/);
    await expect(page.locator(".blog-card")).toHaveCount(1);
    await press(page.getByRole("link", { name: "Todas", exact: true }));
    await expect(page.locator(".blog-card").first()).toBeVisible();

    // El artículo muestra categoría y etiquetas, y en inglés sale su versión en inglés.
    await go("/blog/como-pedir-un-credito-qa");
    await expect(page.locator(".blog-post__labels")).toContainText("Comprar QA");
    await expect(page.locator(".blog-post__labels")).toContainText("#infonavit");
    await expect(page.locator("h1")).toHaveText("Cómo pedir un crédito QA");
    await abrirMenuSitio();
    await press(page.locator(".lang-toggle"));
    await expect(page.locator("h1")).toHaveText("How to get a mortgage QA");
    await expect(page.locator(".blog-post__body")).toContainText("English body of the test article.");
  });

  test("un artículo programado no se ve hasta su fecha y el panel lo marca como programado (418)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/blog/nuevo");
    await llenar(page, { titulo: "Artículo programado QA" });
    await page.locator("form input[type=checkbox]").first().check();
    await page.fill("#blog-publish-at", unDiaDespues());
    await expect(page.getByTestId("blog-scheduled")).toBeVisible();
    await press(page.locator("form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/blog");
    await expect(page.locator(".admin-zone-card", { hasText: "Artículo programado QA" })).toContainText("Programado");

    await go("/blog");
    await expect(page.locator(".blog-card", { hasText: "Artículo programado QA" })).toHaveCount(0);
    await go("/blog/articulo-programado-qa");
    await expect(page.getByText("No encontramos ese artículo").first()).toBeVisible();
    await expect(page.locator("h1", { hasText: "Artículo programado QA" })).toHaveCount(0);

    // Al quitar la fecha futura (publicar ahora) ya se ve.
    await go("/admin/blog");
    await press(page.locator(".admin-zone-card", { hasText: "Artículo programado QA" }).getByRole("link", { name: "Editar" }));
    await page.fill("#blog-publish-at", "2020-01-01T10:00");
    await press(page.locator("form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/blog");
    await go("/blog");
    await expect(page.locator(".blog-card", { hasText: "Artículo programado QA" })).toHaveCount(1);
  });

  test("la dirección es editable, no se repite entre artículos y la vista previa muestra el texto armado (418)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/blog/nuevo");
    await llenar(page, { titulo: "Primer artículo de direcciones QA", cuerpo: "## Subtítulo de prueba\n\nPárrafo con **negritas**." });
    await page.fill("#blog-slug", "Mi Dirección Propia!");
    await page.locator("#blog-slug").blur();
    await expect(page.locator("#blog-slug")).toHaveValue("mi-direccion-propia");
    // Vista previa: el texto ya armado.
    await press(page.getByTestId("blog-preview-toggle"));
    const vista = page.getByTestId("blog-preview");
    await expect(vista.locator("h3, h2").filter({ hasText: "Subtítulo de prueba" })).toBeVisible();
    await expect(vista.locator("strong")).toHaveText("negritas");
    await page.locator("form input[type=checkbox]").first().check();
    await press(page.locator("form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/blog");
    await go("/blog/mi-direccion-propia");
    await expect(page.locator("h1")).toHaveText("Primer artículo de direcciones QA");

    // Otro artículo no puede quedarse con esa dirección al editarlo.
    await go("/admin/blog/nuevo");
    await llenar(page, { titulo: "Segundo artículo de direcciones QA" });
    await press(page.locator("form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/blog");
    await press(page.locator(".admin-zone-card", { hasText: "Segundo artículo de direcciones QA" }).getByRole("link", { name: "Editar" }));
    await page.fill("#blog-slug", "mi-direccion-propia");
    await press(page.locator("form button[type=submit]").last());
    await expect(page).toHaveURL(/\/admin\/blog\/[^/]+$/); // sigue en el formulario
  });

  test("el listado pagina de 9 en 9 (200)", async ({ page, go, press }) => {
    await go("/");
    await page.evaluate(() => {
      const posts = Array.from({ length: 12 }, (_, i) => ({
        id: `qa-${i}`, title: `Artículo QA ${i + 1}`, slug: `articulo-qa-${i + 1}`, excerpt: "x", body: "texto", published: true,
        published_at: new Date(Date.now() - i * 86400000).toISOString(), created_at: new Date(Date.now() - i * 86400000).toISOString(), updated_at: new Date().toISOString(),
      }));
      localStorage.setItem("acl_local_blog_posts", JSON.stringify(posts));
    });
    await go("/blog");
    await expect(page.locator(".blog-card")).toHaveCount(9);
    await expect(page.getByText("Página 1 de 2")).toBeVisible();
    await press(page.getByRole("link", { name: "Siguiente" }));
    await expect(page.locator(".blog-card")).toHaveCount(3);
    await expect(page).toHaveURL(/pagina=2/);
    await expect(page.getByRole("link", { name: "Siguiente" })).toHaveCount(0); // en la última página no hay a dónde seguir
  });
});
