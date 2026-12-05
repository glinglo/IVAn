import { describe, expect, it } from "vitest";
import { euros } from "../lib/fiscal";
import { textoTrimestre, type DatosTextoTrimestre } from "../lib/textoBot";

// Plazo del 4T de 2026 (lib/fiscal.ts plazoTrimestral): se presenta hasta el lunes 1/02/2027,
// domiciliación hasta el 27/01/2027 (excepción de ese año).
const plazo4T2026 = { apertura: "2027-01-01", fin: "2027-02-01", finDomiciliacion: "2027-01-27" };

const base4T: DatosTextoTrimestre = {
  anio: 2026,
  t: 4,
  enCurso: true,
  hoy: "2026-12-05",
  m303: { c71: -785, devolucion: true, saldoRecuperado: { importe: 752.97, trimestreOrigen: 2 } },
  m130: { c07: 21.07, adelantadoAnteriores: { importe: 802.96, rango: "1T-3T" } },
  m349: { tieneLineas: true },
  m390: {},
  plazo: plazo4T2026,
};

describe("textoTrimestre", () => {
  it("el 4T de hoy (05/12/2026): devolución con el saldo del 2T, 130 con lo adelantado de 1T-3T", () => {
    const texto = textoTrimestre(base4T);
    expect(texto).toBe(
      [
        "4T de 2026 · hasta hoy",
        `🟢 303 (IVA): te devuelven ${euros(785)} (incluye ${euros(752.97)} del 2T)`,
        `🔴 130 (IRPF): pagas ${euros(21.07)} (en 1T-3T adelantaste ${euros(802.96)} de más; se descuentan aquí)`,
        "⚪ 349: informativo, sin pago",
        "⚪ 390: resumen del año, sin pago",
        "Se presenta del 1 de enero al 1 de febrero. Domiciliación hasta el 27/01.",
        "¿Quieres el detalle con las casillas?",
      ].join("\n"),
    );
  });

  it("un 3T ya presentado: sin emoji, con lo que de verdad se pagó", () => {
    const texto = textoTrimestre({
      anio: 2026,
      t: 3,
      enCurso: false,
      hoy: "2026-12-05",
      m303: { c71: 207.46, devolucion: false, presentado: { fecha: "2026-10-15", importe: 207.46 } },
      m130: { c07: 1141.5, presentado: { fecha: "2026-10-15", importe: 1399.14 } },
      m349: { tieneLineas: true, presentado: { fecha: "2026-10-15" } },
      plazo: { apertura: "2026-10-01", fin: "2026-10-20", finDomiciliacion: "2026-10-15" },
    });
    expect(texto).toContain("3T de 2026\n");
    expect(texto).toContain(`303 (IVA): presentado el 15/10: pagaste ${euros(207.46)}`);
    expect(texto).toContain(`130 (IRPF): presentado el 15/10: pagaste ${euros(1399.14)}`);
    expect(texto).not.toMatch(/[🔴🟢🟡⚪] 303/);
    expect(texto).not.toMatch(/[🔴🟢🟡⚪] 130/);
    // Todo presentado (303, 130 y 349): sin líneas de plazo.
    expect(texto).not.toMatch(/Se presenta|Quedan/);
  });

  it("303 a compensar (no es el 4T con devolución): 🟡 y la nota de que se descuenta en el siguiente", () => {
    const texto = textoTrimestre({ ...base4T, t: 2, enCurso: false, m303: { c71: -2.42, devolucion: false }, m130: { c07: 1272.9 }, m390: undefined });
    expect(texto).toContain(`🟡 303 (IVA): a compensar ${euros(2.42)} (se descuenta en el siguiente)`);
  });

  it("sin líneas en el 349: no aparece", () => {
    const texto = textoTrimestre({ ...base4T, m349: { tieneLineas: false } });
    expect(texto).not.toContain("349");
  });

  it("1T de 2026 presentado a compensar (−2,42 €): nunca «te devuelven» sin devolución", () => {
    const texto = textoTrimestre({
      anio: 2026,
      t: 1,
      enCurso: false,
      hoy: "2026-12-05",
      m303: { c71: -2.42, devolucion: false, presentado: { fecha: "2026-04-20", importe: -2.42 } },
      m130: { c07: 1216.02, presentado: { fecha: "2026-04-20", importe: 1216.02 } },
      m349: { tieneLineas: true, presentado: { fecha: "2026-04-20" } },
      plazo: { apertura: "2026-04-01", fin: "2026-04-20", finDomiciliacion: "2026-04-15" },
    });
    expect(texto).toContain(`303 (IVA): presentado el 20/04: a compensar ${euros(2.42)}`);
    expect(texto).not.toContain("te devuelven");
  });

  it("con previsión: la línea de fin de trimestre solo en el modelo que cambia más de 5 €", () => {
    const texto = textoTrimestre({
      ...base4T,
      prevision: { m130: 568.78, resumen: "factura de diciembre a Zapflow Oy (3.060,00 €)" },
    });
    const lineas = texto.split("\n");
    expect(lineas[1]).toBe(`🟢 303 (IVA): te devuelven ${euros(785)} (incluye ${euros(752.97)} del 2T)`);
    expect(lineas[2]).toBe(`🔴 130 (IRPF): pagas ${euros(21.07)} (en 1T-3T adelantaste ${euros(802.96)} de más; se descuentan aquí)`);
    expect(lineas[3]).toBe(`   → a fin de trimestre, pagas ≈ ${euros(568.78)}`);
    expect(texto).toContain("Previsión: supone factura de diciembre a Zapflow Oy (3.060,00 €).");
  });

  it("la línea de previsión del 303 usa las mismas palabras que la suya (te devuelven / a compensar / sin pago)", () => {
    // 303 a devolver (como en base4T): «te devuelven», con «≈» y sin signo.
    const conDevolucion = textoTrimestre({ ...base4T, prevision: { m303: -790, resumen: "2 suscripciones (≈ 60,00 €)" } });
    expect(conDevolucion.split("\n")[2]).toBe(`   → a fin de trimestre, te devuelven ≈ ${euros(790)}`);

    // 303 a compensar (sin devolución): «a compensar».
    const aCompensar = textoTrimestre({
      ...base4T,
      m303: { c71: -2.42, devolucion: false },
      prevision: { m303: -10, resumen: "2 suscripciones (≈ 60,00 €)" },
    });
    expect(aCompensar.split("\n")[2]).toBe(`   → a fin de trimestre, a compensar ≈ ${euros(10)}`);

    // 303 sin pago: «sin pago», sin importe.
    const sinPago = textoTrimestre({ ...base4T, m303: { c71: 0, devolucion: true }, prevision: { m303: 0, resumen: "2 suscripciones (≈ 60,00 €)" } });
    expect(sinPago.split("\n")[2]).toBe("   → a fin de trimestre, sin pago");
  });

  it("sin previsión (trimestre cerrado o sin supuestos): ninguna línea de más", () => {
    const texto = textoTrimestre(base4T);
    expect(texto).not.toContain("a fin de trimestre");
    expect(texto).not.toContain("Previsión:");
  });

  it("la Renta estimada, antes del plazo: a pagar con «aparta», o a devolver", () => {
    const aPagar = textoTrimestre({ ...base4T, renta: { anio: 2026, resultado: 500, apartar: 500 } });
    const lineaRenta = `Renta 2026 (estimada): ≈ ${euros(500)} a pagar en junio → aparta ≈ ${euros(500)}`;
    expect(aPagar).toContain(lineaRenta);
    // Antes del plazo y de la última línea de cierre.
    expect(aPagar.indexOf(lineaRenta)).toBeLessThan(aPagar.indexOf("Se presenta del"));
    expect(aPagar.indexOf(lineaRenta)).toBeLessThan(aPagar.lastIndexOf("¿Quieres el detalle"));

    const aDevolver = textoTrimestre({ ...base4T, renta: { anio: 2026, resultado: -281.37, apartar: 0 } });
    expect(aDevolver).toContain(`Renta 2026 (estimada): te devuelven ≈ ${euros(281.37)}`);
  });

  it("sin renta: no añade esa línea", () => {
    const texto = textoTrimestre(base4T);
    expect(texto).not.toContain("Renta");
  });

  it("4T presentado con devolución: el resultado negativo sí es «te devuelven»", () => {
    const texto = textoTrimestre({
      ...base4T,
      m303: { c71: -752.97, devolucion: true, presentado: { fecha: "2027-01-20", importe: -752.97 } },
    });
    expect(texto).toContain(`303 (IVA): presentado el 20/01: te devuelven ${euros(752.97)}`);
    expect(texto).not.toContain("a compensar");
  });
});
