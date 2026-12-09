// @vitest-environment jsdom
// 558: la pantalla de marca dura lo que le queda (main.jsx la cuenta desde que llegan las traducciones, no desde que se monta).
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoadingScreen from "./LoadingScreen";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key) => key }) }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const screenEl = (container) => container.querySelector(".loading-screen");

describe("LoadingScreen", () => {
  it("por omisión: 1.1 s quieta, 0.4 s desvaneciéndose y se quita a los 1.5 s", () => {
    const { container } = render(<LoadingScreen />);
    act(() => vi.advanceTimersByTime(1099));
    expect(screenEl(container)).not.toHaveClass("loading-screen--out");
    act(() => vi.advanceTimersByTime(1));
    expect(screenEl(container)).toHaveClass("loading-screen--out");
    act(() => vi.advanceTimersByTime(400));
    expect(screenEl(container)).toBeNull();
  });

  it("con poco tiempo restante solo se desvanece", () => {
    const { container } = render(<LoadingScreen continued duration={400} fadeMs={400} />);
    expect(screenEl(container)).toHaveClass("loading-screen--continued");
    act(() => vi.advanceTimersByTime(0));
    expect(screenEl(container)).toHaveClass("loading-screen--out");
    act(() => vi.advanceTimersByTime(400));
    expect(screenEl(container)).toBeNull();
  });
});
