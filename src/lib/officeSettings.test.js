import { afterEach, describe, expect, it } from "vitest";
import { OFFICE, OFFICE_DEFAULTS, OFFICE_WHATSAPP, getOfficeVersion, subscribeOffice } from "./office";
import { OFFICE_DAYS, OFFICE_SHIFTS, describeOfficeDays, formatClock, isOfficeOpen, officeHoursSummary, weekdayName } from "./officeHours";
import { applyOfficeSettings, clockToMinutes, normalizeFacebook, normalizeOfficeSettings, normalizePhone, normalizeShifts, officeFormValues, validateOfficeSettings } from "./officeSettings";

afterEach(() => applyOfficeSettings(null));

const valid = {
  phone: "871 555 0100",
  email: "contacto@ejemplo.mx",
  addressShort: "Calle Uno 5, Plaza Dos",
  streetAddress: "Calle Uno 5, Plaza Dos, Colonia Tres",
  postalCode: "27000",
  facebook: "https://www.facebook.com/ejemplo",
  days: [1, 2, 3, 4, 5, 6],
  shifts: [["09:00", "13:00"], ["15:00", "19:00"]],
};

describe("normalizePhone", () => {
  it("acepta formatos comunes y devuelve los 10 dígitos", () => {
    expect(normalizePhone("871 555 0100")).toBe("8715550100");
    expect(normalizePhone("+52 871-555-0100")).toBe("8715550100");
    expect(normalizePhone("52 1 871 555 0100")).toBe("8715550100");
    expect(normalizePhone("(871) 555 0100")).toBe("8715550100");
  });
  it("rechaza lo que no son 10 dígitos", () => {
    expect(normalizePhone("555 0100")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("87155501001")).toBeNull();
  });
});

describe("normalizeFacebook", () => {
  it("solo acepta https de Facebook (o vacío para ocultarlo)", () => {
    expect(normalizeFacebook("")).toBe("");
    expect(normalizeFacebook("https://www.facebook.com/ejemplo")).toBe("https://www.facebook.com/ejemplo");
    expect(normalizeFacebook("https://fb.me/ejemplo")).toBe("https://fb.me/ejemplo");
    expect(normalizeFacebook("http://www.facebook.com/ejemplo")).toBeNull();
    expect(normalizeFacebook("javascript:alert(1)")).toBeNull();
    expect(normalizeFacebook("https://evil.example.com/facebook.com")).toBeNull();
    expect(normalizeFacebook("https://notfacebook.com/x")).toBeNull();
  });
});

describe("turnos", () => {
  it("clockToMinutes", () => {
    expect(clockToMinutes("08:30")).toBe(510);
    expect(clockToMinutes("8:05")).toBe(485);
    expect(clockToMinutes("24:00")).toBeNull();
    expect(clockToMinutes("abc")).toBeNull();
  });
  it("normalizeShifts ordena y rechaza traslapes, inicio ≥ fin y más de 3", () => {
    expect(normalizeShifts([["16:00", "18:00"], ["08:00", "14:00"]])).toEqual([[480, 840], [960, 1080]]);
    expect(normalizeShifts([["08:00", "14:00"], ["13:00", "18:00"]])).toBeNull();
    expect(normalizeShifts([["14:00", "08:00"]])).toBeNull();
    expect(normalizeShifts([["08:00", "09:00"], ["10:00", "11:00"], ["12:00", "13:00"], ["14:00", "15:00"]])).toBeNull();
    expect(normalizeShifts([])).toBeNull();
  });
});

describe("validateOfficeSettings", () => {
  it("acepta datos válidos y deja el teléfono en 10 dígitos y los turnos ordenados", () => {
    const r = validateOfficeSettings(valid);
    expect(r.ok).toBe(true);
    expect(r.value.phone).toBe("8715550100");
    expect(r.value.shifts).toEqual([["09:00", "13:00"], ["15:00", "19:00"]]);
  });
  it("marca cada campo malo sin guardar nada", () => {
    const r = validateOfficeSettings({ ...valid, phone: "123", email: "x", postalCode: "12", facebook: "http://x.com", days: [], shifts: [] });
    expect(r.ok).toBe(false);
    expect(Object.keys(r.errors).sort()).toEqual(["days", "email", "facebook", "phone", "postalCode", "shifts"]);
    expect(r.value).toBeNull();
  });
});

describe("normalizeOfficeSettings", () => {
  it("ignora solo el dato dañado y conserva los demás", () => {
    const v = normalizeOfficeSettings({ phone: "mal", email: "ok@ejemplo.mx", postalCode: "999", days: [1], shifts: [["09:00", "10:00"]] });
    expect(v).toEqual({ email: "ok@ejemplo.mx", days: [1], shifts: [[540, 600]] });
  });
  it("lo que no es objeto no rompe", () => {
    expect(normalizeOfficeSettings(null)).toEqual({});
    expect(normalizeOfficeSettings("hola")).toEqual({});
  });
});

describe("applyOfficeSettings", () => {
  it("cambia OFFICE, OFFICE_WHATSAPP y el horario, y avisa a quien escucha", () => {
    let calls = 0;
    const unsubscribe = subscribeOffice(() => (calls += 1));
    const before = getOfficeVersion();
    applyOfficeSettings(validateOfficeSettings(valid).value);
    expect(OFFICE.phoneDisplay).toBe("871 555 0100");
    expect(OFFICE.phoneTel).toBe("+528715550100");
    expect(OFFICE.whatsappUrl).toBe("https://wa.me/528715550100");
    expect(OFFICE_WHATSAPP).toBe("528715550100");
    expect(OFFICE.email).toBe("contacto@ejemplo.mx");
    expect(OFFICE.postalCode).toBe("27000");
    expect(OFFICE.facebook).toBe("https://www.facebook.com/ejemplo");
    expect(OFFICE_DAYS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(OFFICE_SHIFTS).toEqual([[540, 780], [900, 1140]]);
    expect(getOfficeVersion()).toBeGreaterThan(before);
    expect(calls).toBe(1);
    unsubscribe();
  });
  it("lo que no se cambió se queda con el valor de fábrica", () => {
    applyOfficeSettings({ email: "nuevo@ejemplo.mx" });
    expect(OFFICE.email).toBe("nuevo@ejemplo.mx");
    expect(OFFICE.phoneDisplay).toBe(OFFICE_DEFAULTS.phoneDisplay);
    expect(OFFICE.streetAddress).toBe(OFFICE_DEFAULTS.streetAddress);
  });
  it("{} o null vuelve a los valores de fábrica", () => {
    applyOfficeSettings(validateOfficeSettings(valid).value);
    applyOfficeSettings({});
    expect(OFFICE.phoneDisplay).toBe(OFFICE_DEFAULTS.phoneDisplay);
    expect(OFFICE_WHATSAPP).toBe(OFFICE_DEFAULTS.whatsapp);
    expect(OFFICE_DAYS).toEqual([1, 2, 3, 4, 5]);
    expect(OFFICE_SHIFTS).toEqual([[480, 840], [960, 1080]]);
  });
  it("un Facebook vacío guardado oculta el enlace", () => {
    applyOfficeSettings({ facebook: "" });
    expect(OFFICE.facebook).toBe("");
  });
  it("«abierto ahora» sigue el horario nuevo", () => {
    const sabado10 = new Date("2026-11-28T16:00:00Z"); // sábado 10:00 en Torreón
    expect(isOfficeOpen(sabado10)).toBe(false);
    applyOfficeSettings(validateOfficeSettings(valid).value);
    expect(isOfficeOpen(sabado10)).toBe(true);
  });
});

describe("officeFormValues", () => {
  it("sin nada guardado muestra los valores de fábrica en el formato del formulario", () => {
    const f = officeFormValues(null);
    expect(f.phone).toBe(OFFICE_DEFAULTS.phoneTel.slice(3));
    expect(f.days).toEqual([1, 2, 3, 4, 5]);
    expect(f.shifts).toEqual([["08:00", "14:00"], ["16:00", "18:00"]]);
  });
});

describe("horario como texto", () => {
  const range = (a, b) => `${a} a ${b}`;
  it("el de fábrica dice lo mismo que decía el texto fijo", () => {
    // 555: un solo renglón, sin repetir los días; cada turno no se parte (espacios de no separación).
    const plain = ({ days, hours }) => ({ days, hours: hours.replace(/\u00a0/g, " ") });
    expect(plain(officeHoursSummary("es", range))).toEqual({ days: "Lunes a viernes", hours: "8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM" });
    expect(plain(officeHoursSummary("en", (a, b) => `${a} to ${b}`))).toEqual({ days: "Monday to Friday", hours: "8:00 AM – 2:00 PM and 4:00 PM – 6:00 PM" });
    expect(plain(officeHoursSummary("es", range, [6], [[600, 840]]))).toEqual({ days: "Sábado", hours: "10:00 AM – 2:00 PM" });
    expect(officeHoursSummary("es", range).hours.split(" ")).toEqual(["8:00\u00a0AM\u00a0–\u00a02:00\u00a0PM", "y", "4:00\u00a0PM\u00a0–\u00a06:00\u00a0PM"]);
  });
  it("describe rangos, listas y un solo día", () => {
    expect(describeOfficeDays([1, 2, 3, 4, 5, 6], "es", range)).toBe("Lunes a sábado");
    expect(describeOfficeDays([1, 3, 5], "es", range)).toBe("Lunes, miércoles y viernes");
    expect(describeOfficeDays([6], "es", range)).toBe("Sábado");
    expect(describeOfficeDays([1, 2], "es", range)).toBe("Lunes y martes");
    expect(describeOfficeDays([], "es", range)).toBe("");
  });
  it("formatClock y weekdayName", () => {
    expect(formatClock(0)).toBe("12:00 AM");
    expect(formatClock(12 * 60 + 5)).toBe("12:05 PM");
    expect(formatClock(18 * 60)).toBe("6:00 PM");
    expect(weekdayName(0, "es")).toBe("Domingo");
    expect(weekdayName(3, "en")).toBe("Wednesday");
  });
});
