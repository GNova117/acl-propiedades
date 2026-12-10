// @vitest-environment jsdom
// 558: una página que ya bajó se pinta sin pasar por «cargando»; una que no, como cualquier lazy.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { MemoryRouter, Route } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lazyRoute } from "./lazyRoute";
import { preloadRoute, publicPageFor, registerPublicRoutes } from "./publicRoutes";

afterEach(cleanup);

const page = (text) => ({ default: () => <p>{text}</p> });

describe("lazyRoute", () => {
  it("si ya bajó, la primera pintada es la página (sin «cargando»)", async () => {
    const Page = lazyRoute(() => Promise.resolve(page("La ficha")));
    await Page.preload();
    render(
      <Suspense fallback={<p>Cargando…</p>}>
        <Page />
      </Suspense>,
    );
    expect(screen.getByText("La ficha")).toBeInTheDocument();
    expect(screen.queryByText("Cargando…")).not.toBeInTheDocument();
  });

  it("si no ha bajado, muestra «cargando» y luego la página", async () => {
    const Page = lazyRoute(() => Promise.resolve(page("El inicio")));
    render(
      <Suspense fallback={<p>Cargando…</p>}>
        <Page />
      </Suspense>,
    );
    expect(screen.getByText("Cargando…")).toBeInTheDocument();
    expect(await screen.findByText("El inicio")).toBeInTheDocument();
  });

  it("baja una sola vez y, si falla, se puede reintentar", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("sin red")).mockResolvedValue(page("Ok"));
    const Page = lazyRoute(load);
    await expect(Page.preload()).rejects.toThrow("sin red");
    await Page.preload();
    await Page.preload();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("publicRoutes", () => {
  const Layout = ({ children }) => <main>{children}</main>;
  const Home = lazyRoute(() => Promise.resolve(page("Inicio")));
  const Detail = lazyRoute(() => Promise.resolve(page("Ficha")));
  const Zone = lazyRoute(() => Promise.resolve(page("Zona")));
  registerPublicRoutes(
    <>
      <Route path="/" element={<Layout><Home /></Layout>} />
      <Route path="/propiedades/zona/:zoneSlug" element={<Layout><Zone /></Layout>} />
      <Route path="/propiedades/:id" element={<Layout><Detail /></Layout>} />
    </>,
  );

  it("encuentra la página de cada dirección (la ruta más específica gana)", () => {
    expect(publicPageFor("/")).toBe(Home);
    expect(publicPageFor("/propiedades/casa-en-senderos-ACL-1001")).toBe(Detail);
    expect(publicPageFor("/propiedades/zona/torreon")).toBe(Zone);
    expect(publicPageFor("/admin")).toBeNull();
    expect(publicPageFor("/no-existe/aqui")).toBeNull();
  });

  it("preloadRoute baja la página y nunca falla", async () => {
    await preloadRoute("/propiedades/x");
    await expect(preloadRoute("/admin/propiedades")).resolves.toBeUndefined();
    render(
      <MemoryRouter initialEntries={["/propiedades/x"]}>
        <Suspense fallback={<p>Cargando…</p>}>
          <Detail />
        </Suspense>
      </MemoryRouter>,
    );
    expect(screen.getByText("Ficha")).toBeInTheDocument();
    expect(screen.queryByText("Cargando…")).not.toBeInTheDocument();
  });
});
