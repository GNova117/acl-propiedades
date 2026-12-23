// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getZoneNames = vi.hoisted(() => vi.fn());
vi.mock("./dataStore", () => ({ db: { getZoneNames } }));
const { useZoneNames } = await import("./useZoneNames");

describe("useZoneNames", () => {
  beforeEach(() => getZoneNames.mockReset());

  it("no pide nada al abrir la página; la primera vez que hacen falta las pide, una sola vez", async () => {
    getZoneNames.mockResolvedValue([{ name: "Lerdo" }]);
    const { result } = renderHook(() => useZoneNames());
    expect(getZoneNames).not.toHaveBeenCalled();
    act(() => {
      result.current[1]();
      result.current[1]();
    });
    await waitFor(() => expect(result.current[0]).toEqual([{ name: "Lerdo" }]));
    expect(getZoneNames).toHaveBeenCalledTimes(1);
  });

  it("si falló (sin red), el siguiente intento las vuelve a pedir", async () => {
    getZoneNames.mockRejectedValueOnce(new Error("sin red")).mockResolvedValueOnce([{ name: "Lerdo" }]);
    const { result } = renderHook(() => useZoneNames());
    await act(async () => result.current[1]());
    expect(result.current[0]).toEqual([]);
    await act(async () => result.current[1]());
    expect(result.current[0]).toEqual([{ name: "Lerdo" }]);
  });
});
