import { describe, expect, it } from "vitest";
import { FOV_MAX, FOV_MIN, PITCH_LIMIT, dragView, initialView, uvForPixel, zoomView } from "./panoramaView";

describe("visor 360°: la vista", () => {
  it("al inicio el centro del visor muestra el centro de la foto", () => {
    const { u, v } = uvForPixel(initialView(), 16 / 9, 0, 0);
    expect(u).toBeCloseTo(0.5, 6);
    expect(v).toBeCloseTo(0.5, 6);
  });

  it("no queda en espejo: lo de la derecha del visor es lo de la derecha de la foto, y lo de arriba es lo de arriba", () => {
    const view = initialView();
    expect(uvForPixel(view, 1, 0.8, 0).u).toBeGreaterThan(0.5);
    expect(uvForPixel(view, 1, -0.8, 0).u).toBeLessThan(0.5);
    expect(uvForPixel(view, 1, 0, 0.8).v).toBeGreaterThan(0.5);
    expect(uvForPixel(view, 1, 0, -0.8).v).toBeLessThan(0.5);
  });

  it("el borde del visor está a medio campo de visión del centro", () => {
    const { v } = uvForPixel({ yaw: 0, pitch: 0, fov: 90 }, 1, 0, 1);
    expect(v).toBeCloseTo(0.5 + 45 / 180, 6);
  });

  it("girar a la derecha la vista recorre la foto hacia la derecha (el centro se va al lado derecho de la foto)", () => {
    const { u } = uvForPixel({ yaw: Math.PI / 2, pitch: 0, fov: 75 }, 1, 0, 0);
    expect(u).toBeCloseTo(0.75, 6);
  });

  it("arrastrar hacia la derecha gira a la izquierda (se «agarra» la foto) y el cabeceo no pasa de los polos", () => {
    const moved = dragView(initialView(), 100, 0, 500);
    expect(moved.yaw).toBeLessThan(0);
    expect(dragView(initialView(), 0, 1e6, 500).pitch).toBe(PITCH_LIMIT);
    expect(dragView(initialView(), 0, -1e6, 500).pitch).toBe(-PITCH_LIMIT);
  });

  it("un arrastre del alto del visor recorre exactamente el campo de visión", () => {
    const moved = dragView({ yaw: 0, pitch: 0, fov: 60 }, 0, 400, 400);
    expect(moved.pitch).toBeCloseTo((60 * Math.PI) / 180, 6);
  });

  it("el giro se mantiene entre -π y π", () => {
    let view = initialView();
    for (let i = 0; i < 40; i++) view = dragView(view, 300, 0, 500);
    expect(Math.abs(view.yaw)).toBeLessThanOrEqual(Math.PI);
  });

  it("el zoom respeta los límites", () => {
    expect(zoomView(initialView(), 0.01).fov).toBe(FOV_MIN);
    expect(zoomView(initialView(), 100).fov).toBe(FOV_MAX);
    expect(zoomView({ yaw: 0, pitch: 0, fov: 60 }, 1.1).fov).toBeCloseTo(66, 6);
  });
});
