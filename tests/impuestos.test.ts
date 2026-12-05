import { describe, expect, it } from "vitest";
import datos from "./fixtures/datos_2026.json";
import { filasPresentaciones, filtrarPresentaciones, frase130, frase303, pagadoDelAnio, resultado130Mostrado, saldoIvaCompensar, type FilaPresentacion } from "../lib/impuestos";
import type { DatosCalc } from "../lib/calculo";
import type { Ajustes } from "../lib/db";
import type { Libro, Presentacion } from "../lib/libro";

describe("frase303", () => {
  it("resultado cero", () => {
    expect(frase303(0)).toBe("Lo que cobras de IVA y lo que deduces se compensan");
  });
  it("a ingresar", () => {
    expect(frase303(207.46)).toBe("IVA cobrado menos el deducible");
  });
  it("a compensar", () => {
    expect(frase303(-26.1)).toBe("Te sale a favor: queda para compensar");
  });
});

describe("frase130", () => {
  it("1T con gastos que superan el 20 %", () => {
    expect(frase130(-10, 1)).toBe("Tus gastos superan el 20 % de tu rendimiento del 1T");
  });
  it("4T ya cubierto por los pagos anteriores", () => {
    expect(frase130(0, 4)).toBe("Lo pagado de 1T a 3T ya cubre el 20 % de tu rendimiento del año");
  });
  it("a ingresar", () => {
    expect(frase130(1216.02, 1)).toBe("20 % del rendimiento menos lo ya pagado y las retenciones");
  });
});

describe("saldoIvaCompensar", () => {
  it("con la serie completa (2023 a 3T de 2026): falta en el 2T de 2026, 752,97 €", () => {
    const presentaciones = [
      { anio: 2023, trimestre: 1, casillas: { "110": 459.04, "78": 0, "87": 459.04, "71": -32.38 } },
      { anio: 2023, trimestre: 2, casillas: { "110": 491.42, "78": 0, "87": 491.42, "71": -56.44 } },
      { anio: 2023, trimestre: 3, casillas: { "110": 547.86, "78": 0, "87": 547.86, "71": -3.27 } },
      { anio: 2023, trimestre: 4, casillas: { "110": 551.13, "78": 0, "87": 551.13, "71": -26.1 } },
      { anio: 2024, trimestre: 1, casillas: { "110": 577.23, "78": 0, "87": 577.23, "71": -89.5 } },
      { anio: 2024, trimestre: 2, casillas: { "110": 666.73, "78": 462.21, "87": 204.52, "71": 0 } },
      { anio: 2024, trimestre: 3, casillas: { "110": 204.52, "78": 204.52, "87": 0, "71": 471.87 } },
      { anio: 2024, trimestre: 4, casillas: { "110": 0, "78": 0, "87": 0, "71": 644.97 } },
      { anio: 2025, trimestre: 1, casillas: { "110": 0, "78": 0, "87": 0, "71": -26.1 } },
      { anio: 2025, trimestre: 2, casillas: { "110": 26.1, "78": 0, "87": 26.1, "71": -274.6 } },
      { anio: 2025, trimestre: 3, casillas: { "110": 300.7, "78": 0, "87": 300.7, "71": -376.67 } },
      // El 3T de 2025 dejaba un esperado de 677,37 €, pero este 4T trajo 679,93 € (2,56 € de más sin
      // explicar): no se arrastra el exceso a los trimestres siguientes.
      { anio: 2025, trimestre: 4, casillas: { "110": 679.93, "78": 0, "87": 679.93, "71": -75.6 } },
      { anio: 2026, trimestre: 1, casillas: { "110": 755.53, "78": 0, "87": 755.53, "71": -2.42 } },
      { anio: 2026, trimestre: 2, casillas: { "110": 2.42, "78": 0, "87": 2.42, "71": -0.42 } },
      { anio: 2026, trimestre: 3, casillas: { "110": 2.84, "78": 2.84, "87": 0, "71": 207.46 } },
    ];
    const r = saldoIvaCompensar(presentaciones)!;
    expect(r.anio).toBe(2026);
    expect(r.trimestre).toBe(2);
    expect(r.esperado).toBe(755.39);
    expect(r.presentado).toBe(2.42);
    expect(r.falta).toBe(752.97);
  });

  it("una serie sin excesos da lo mismo que la regla anterior", () => {
    const presentaciones = [
      { anio: 2026, trimestre: 1, casillas: { "110": 755.53, "78": 0, "87": 755.53, "71": -2.42 } },
      { anio: 2026, trimestre: 2, casillas: { "110": 2.42, "78": 0, "87": 2.42, "71": -0.42 } },
      { anio: 2026, trimestre: 3, casillas: { "110": 2.84, "78": 2.84, "87": 0, "71": 207.46 } },
    ];
    const r = saldoIvaCompensar(presentaciones)!;
    expect(r.esperado).toBe(757.95);
    expect(r.presentado).toBe(2.42);
    expect(r.falta).toBe(755.53);
  });

  it("la [78] aplicada en 2024 (462,21 € y 204,52 €) no provoca aviso", () => {
    const presentaciones = [
      { anio: 2024, trimestre: 1, casillas: { "110": 577.23, "78": 0, "87": 577.23, "71": -89.5 } },
      { anio: 2024, trimestre: 2, casillas: { "110": 666.73, "78": 462.21, "87": 204.52, "71": 0 } },
      { anio: 2024, trimestre: 3, casillas: { "110": 204.52, "78": 204.52, "87": 0, "71": 471.87 } },
      { anio: 2024, trimestre: 4, casillas: { "110": 0, "78": 0, "87": 0, "71": 644.97 } },
    ];
    expect(saldoIvaCompensar(presentaciones)).toBeNull();
  });

  it("un [110] mayor de lo esperado (a favor) no se avisa", () => {
    const presentaciones = [
      { anio: 2025, trimestre: 3, casillas: { "110": 300.7, "78": 0, "87": 300.7, "71": -376.67 } },
      { anio: 2025, trimestre: 4, casillas: { "110": 679.93, "78": 0, "87": 679.93, "71": -75.6 } },
    ];
    expect(saldoIvaCompensar(presentaciones)).toBeNull();
  });

  it("todo cuadra: null", () => {
    const presentaciones = [
      { anio: 2023, trimestre: 1, casillas: { "110": 459.04, "78": 0, "87": 459.04, "71": -32.38 } },
      { anio: 2023, trimestre: 2, casillas: { "110": 491.42, "78": 0, "87": 491.42, "71": -56.44 } },
    ];
    expect(saldoIvaCompensar(presentaciones)).toBeNull();
  });

  it("trimestres sin casillas (sin presentar todavía) se ignoran en la cadena", () => {
    const presentaciones = [
      { anio: 2026, trimestre: 1, casillas: { "110": 755.53, "78": 0, "87": 755.53, "71": -2.42 } },
      { anio: 2026, trimestre: 2, casillas: null },
    ];
    expect(saldoIvaCompensar(presentaciones)).toBeNull();
  });

  it("sin presentaciones, null", () => {
    expect(saldoIvaCompensar([])).toBeNull();
  });
});

describe("resultado130Mostrado", () => {
  it("resultado negativo: a ingresar 0, adelantado de más con el valor absoluto", () => {
    expect(resultado130Mostrado(-150.32)).toEqual({ aIngresar: 0, adelantadoDeMas: 150.32 });
  });
  it("resultado positivo: a ingresar tal cual, sin adelantado", () => {
    expect(resultado130Mostrado(1216.02)).toEqual({ aIngresar: 1216.02, adelantadoDeMas: null });
  });
  it("resultado cero: a ingresar 0, sin adelantado", () => {
    expect(resultado130Mostrado(0)).toEqual({ aIngresar: 0, adelantadoDeMas: null });
  });
});

// ---------- filasPresentaciones / filtrarPresentaciones, con la serie real de 2026 ----------

const ajustes = (over: Partial<Ajustes> = {}): Ajustes => ({
  nombre: "Jose", nif: "00000000A", direccion: "x", email: null, telefono: null, iban: null,
  serie: "", ultimo_numero: 0, digitos_numero: 5, cuota_autonomo_mensual: 452.93, iva_compensar_inicial: 0,
  emitir_desde: null, afectacion_vivienda_pct: null, objetivo_neto_mensual: null,
  ...over,
});

function libro2026(): Libro {
  const datosCalc: DatosCalc = {
    facturas: datos.facturas as DatosCalc["facturas"],
    gastos: datos.gastos as DatosCalc["gastos"],
    cuotaMes: () => 452.93,
    bienes: [{ fecha_compra: "2025-01-01", base: 2399.08, pct_anual: 26 }],
    pagado130: () => null,
    ivaCompensarInicial: 0,
    afectacionVivienda: 0,
  };
  return {
    anio: 2026,
    ajustes: ajustes(),
    facturas: datos.facturas as Libro["facturas"],
    gastos: datos.gastos as Libro["gastos"],
    presentaciones: [],
    otrosIngresos: [],
    datos: datosCalc,
    bienesAproximados: 0,
    cuotasRegistradas: 10,
  };
}

// La serie histórica completa de 303 (2023 a 2025), igual que en saldoIvaCompensar: hace falta
// para que el aviso del 2T de 2026 dé los 752,97 € reales (con solo los tres trimestres de 2026
// de por sí, el esperado parte de cero y da 755,53 €, como en "una serie sin excesos" de arriba).
const historico303: Presentacion[] = (
  [
    { anio: 2023, trimestre: 1, casillas: { "110": 459.04, "78": 0, "87": 459.04, "71": -32.38 } },
    { anio: 2023, trimestre: 2, casillas: { "110": 491.42, "78": 0, "87": 491.42, "71": -56.44 } },
    { anio: 2023, trimestre: 3, casillas: { "110": 547.86, "78": 0, "87": 547.86, "71": -3.27 } },
    { anio: 2023, trimestre: 4, casillas: { "110": 551.13, "78": 0, "87": 551.13, "71": -26.1 } },
    { anio: 2024, trimestre: 1, casillas: { "110": 577.23, "78": 0, "87": 577.23, "71": -89.5 } },
    { anio: 2024, trimestre: 2, casillas: { "110": 666.73, "78": 462.21, "87": 204.52, "71": 0 } },
    { anio: 2024, trimestre: 3, casillas: { "110": 204.52, "78": 204.52, "87": 0, "71": 471.87 } },
    { anio: 2024, trimestre: 4, casillas: { "110": 0, "78": 0, "87": 0, "71": 644.97 } },
    { anio: 2025, trimestre: 1, casillas: { "110": 0, "78": 0, "87": 0, "71": -26.1 } },
    { anio: 2025, trimestre: 2, casillas: { "110": 26.1, "78": 0, "87": 26.1, "71": -274.6 } },
    { anio: 2025, trimestre: 3, casillas: { "110": 300.7, "78": 0, "87": 300.7, "71": -376.67 } },
    { anio: 2025, trimestre: 4, casillas: { "110": 679.93, "78": 0, "87": 679.93, "71": -75.6 } },
  ] as const
).map((p) => ({ modelo: "303" as const, importe: p.casillas["71"], fecha: `${p.anio}-${String(p.trimestre * 3).padStart(2, "0")}-20`, ...p }));

// Los 303 y 130 presentados de 1T a 3T de 2026 (de verdad, como los presentó la gestoría): el 303
// da la misma serie que saldoIvaCompensar (-2,42 / -0,42 / 207,46 €, con el aviso de los 752,97 €
// del 2T, una vez se tiene en cuenta todo el histórico de arriba), y el 349 llega siempre sin
// importe (IVAn lo calcula con sus propias facturas y gastos).
const presentacionesReales2026: Presentacion[] = [
  ...historico303,
  { modelo: "303", anio: 2026, trimestre: 1, importe: -2.42, fecha: "2026-04-20", casillas: { "110": 755.53, "78": 0, "87": 755.53, "71": -2.42 } },
  { modelo: "303", anio: 2026, trimestre: 2, importe: -0.42, fecha: "2026-07-20", casillas: { "110": 2.42, "78": 0, "87": 2.42, "71": -0.42 } },
  { modelo: "303", anio: 2026, trimestre: 3, importe: 207.46, fecha: "2026-10-20", casillas: { "110": 2.84, "78": 2.84, "87": 0, "71": 207.46 } },
  { modelo: "130", anio: 2026, trimestre: 1, importe: 1399.14, fecha: "2026-04-20", casillas: null },
  { modelo: "130", anio: 2026, trimestre: 2, importe: 1530.54, fecha: "2026-07-20", casillas: null },
  { modelo: "130", anio: 2026, trimestre: 3, importe: 1503.78, fecha: "2026-10-20", casillas: null },
  { modelo: "349", anio: 2026, trimestre: 1, importe: null, fecha: "2026-04-20", casillas: null },
  { modelo: "349", anio: 2026, trimestre: 2, importe: null, fecha: "2026-07-20", casillas: null },
  { modelo: "349", anio: 2026, trimestre: 3, importe: null, fecha: "2026-10-20", casillas: null },
];

describe("filasPresentaciones", () => {
  it("2026 da 13 filas y 4 pendientes (303, 130, 349 y 390 del 4T), a 25/11/2026", () => {
    const todas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    const filas = todas.filter((f) => f.anio === 2026);
    expect(filas).toHaveLength(13);
    const pendientes = filas.filter((f) => f.calculado);
    expect(pendientes).toHaveLength(4);
    expect(pendientes.map((f) => f.modelo).sort()).toEqual(["130", "303", "349", "390"]);
    expect(pendientes.every((f) => f.periodo === 4 || f.periodo === 0)).toBe(true);
  });

  it("el 349 llega sin importe presentado: lo calcula con modelo349", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    const f349_1t = filas.find((f) => f.modelo === "349" && f.anio === 2026 && f.periodo === 1)!;
    expect(f349_1t.resultado).toBe(9711); // 215.91+180+132.7+81.6+40.79+9060
    expect(f349_1t.estado).toBe("informativa");
  });

  it("la nota del 303 del 2T dice 752,97 €, con todo el histórico de arriba", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    const f = filas.find((f) => f.modelo === "303" && f.anio === 2026 && f.periodo === 2)!;
    expect(f.nota).toContain("752,97");
  });

  it("modelo=irpf da 4 filas (130 de 1T a 3T presentadas, más la del 4T pendiente), en 2026", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    expect(filtrarPresentaciones(filas, { anio: 2026, modelo: "irpf" })).toHaveLength(4);
  });

  it("estado=compensar da el 303 del 1T y el del 2T de 2026 (negativos)", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    const compensar = filtrarPresentaciones(filas, { anio: 2026, estado: "compensar" });
    expect(compensar).toHaveLength(2);
    expect(compensar.map((f) => f.periodo).sort()).toEqual([1, 2]);
  });

  it("en enero de 2027, el 4T de 2026 sale como pendiente", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2027-01-15");
    const t4 = filas.find((f) => f.modelo === "303" && f.anio === 2026 && f.periodo === 4);
    expect(t4?.calculado).toBe(true);
    expect(t4?.estado).toBe("pendiente");
  });

  it("orden: año y periodo de más reciente a más antiguo, y el 390 va con el 4T de su año", () => {
    const presentaciones: Presentacion[] = [
      { modelo: "303", anio: 2025, trimestre: 4, importe: 10, fecha: "2026-01-20", casillas: null },
      { modelo: "390", anio: 2025, trimestre: 0, importe: 100, fecha: "2026-01-30", casillas: null },
      { modelo: "303", anio: 2025, trimestre: 1, importe: 5, fecha: "2025-04-20", casillas: null },
    ];
    const filas = filasPresentaciones(presentaciones, new Map(), "2026-02-01");
    expect(filas.map((f) => `${f.modelo}-${f.anio}-${f.periodo}`)).toEqual(["303-2025-4", "390-2025-0", "303-2025-1"]);
  });

  it("sin el libro de ese año, solo se muestra lo presentado (años sin datos en IVAn)", () => {
    const presentaciones: Presentacion[] = [{ modelo: "303", anio: 2023, trimestre: 1, importe: -32.38, fecha: "2023-04-20", casillas: null }];
    const filas = filasPresentaciones(presentaciones, new Map(), "2026-11-25");
    expect(filas).toEqual<FilaPresentacion[]>([
      { modelo: "303", anio: 2023, periodo: 1, fecha: "2023-04-20", resultado: -32.38, calculado: false, estado: "compensar", nota: undefined, href: "/impuestos/2023/1" },
    ]);
  });
});

describe("pagadoDelAnio", () => {
  it("2026 da 4.640,92 € (solo lo presentado: 130 de 1T a 3T y el 303 positivo del 3T, sin el 4T pendiente)", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    const { irpf, iva } = pagadoDelAnio(filas, 2026);
    expect(irpf).toBe(4433.46); // 1.399,14 + 1.530,54 + 1.503,78
    expect(iva).toBe(207.46); // solo el 3T (positivo); el 1T y el 2T son a compensar, no pagados
    expect(Math.round((irpf + iva) * 100) / 100).toBe(4640.92);
  });

  it("no cuenta el 4T pendiente (calculado), aunque IVAn ya sepa estimarlo", () => {
    const filas = filasPresentaciones(presentacionesReales2026, new Map([[2026, libro2026()]]), "2026-11-25");
    const t4 = filas.find((f) => f.modelo === "130" && f.anio === 2026 && f.periodo === 4)!;
    expect(t4.calculado).toBe(true);
    expect(t4.resultado).not.toBe(0); // IVAn sí lo estima…
    const { irpf } = pagadoDelAnio(filas, 2026);
    expect(irpf).toBe(4433.46); // …pero pagadoDelAnio no lo suma
  });
});
