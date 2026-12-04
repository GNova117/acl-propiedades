import { describe, expect, it } from "vitest";
import { isMessageUnattended, messageAgeHours, unattendedAge, unattendedMessages } from "./messageFollowup";

const NOW = new Date("2026-12-02T18:00:00Z").getTime();
const hoursAgo = (h) => new Date(NOW - h * 3600000).toISOString();
const msg = (over = {}) => ({ id: "m", status: "nuevo", channel: "formulario", created_at: hoursAgo(3), ...over });

describe("isMessageUnattended", () => {
  it("un mensaje nuevo con 2 horas o más sin atender sí", () => {
    expect(isMessageUnattended(msg({ created_at: hoursAgo(2) }), NOW)).toBe(true);
    expect(isMessageUnattended(msg({ created_at: hoursAgo(30) }), NOW)).toBe(true);
  });
  it("con menos de 2 horas todavía no", () => expect(isMessageUnattended(msg({ created_at: hoursAgo(1.5) }), NOW)).toBe(false));
  it("uno atendido o spam no cuenta", () => {
    expect(isMessageUnattended(msg({ status: "atendido" }), NOW)).toBe(false);
    expect(isMessageUnattended(msg({ status: "spam" }), NOW)).toBe(false);
  });
  it("sin estado se toma como nuevo", () => expect(isMessageUnattended(msg({ status: undefined }), NOW)).toBe(true));
  it("las alertas y los avisos de visita no se contestan", () => {
    for (const channel of ["alerta", "visita", "visita_cambio"]) expect(isMessageUnattended(msg({ channel }), NOW)).toBe(false);
    expect(isMessageUnattended(msg({ channel: "visita_solicitud" }), NOW)).toBe(true);
  });
});

describe("edad", () => {
  it("las horas, sin salirse de 0", () => {
    expect(messageAgeHours(msg({ created_at: hoursAgo(5) }), NOW)).toBeCloseTo(5);
    expect(messageAgeHours(msg({ created_at: hoursAgo(-1) }), NOW)).toBe(0);
    expect(messageAgeHours({}, NOW)).toBe(0);
  });
  it("horas hasta 2 días y luego días", () => {
    expect(unattendedAge(msg({ created_at: hoursAgo(3.9) }), NOW)).toEqual({ unit: "hours", count: 3 });
    expect(unattendedAge(msg({ created_at: hoursAgo(50) }), NOW)).toEqual({ unit: "days", count: 2 });
  });
  it("unattendedMessages filtra la lista", () => {
    expect(unattendedMessages([msg({ id: "a" }), msg({ id: "b", created_at: hoursAgo(1) })], NOW).map((m) => m.id)).toEqual(["a"]);
  });
});
