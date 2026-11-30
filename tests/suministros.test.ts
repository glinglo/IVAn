import { describe, expect, it } from "vitest";
import { gastosAjustados, modelo303, pyg, type DatosCalc, type GastoCalc } from "../lib/calculo";

const SIN_GASTOS: DatosCalc = {
  facturas: [],
  gastos: [],
  cuotaMes: () => 0,
  bienes: [],
  pagado130: () => null,
  ivaCompensarInicial: 0,
  afectacionVivienda: 0,
};

const facturaLuz: GastoCalc = {
  fecha: "2026-12-15",
  base: 82.64,
  iva: 17.36,
  tipo: "IVA soportado",
  uso: "vivienda",
};

describe("suministros de la vivienda habitual", () => {
  it("con afectación 20,15 %: 30 % en el IRPF y 20,15 % de la cuota en el IVA", () => {
    const d: DatosCalc = { ...SIN_GASTOS, gastos: [facturaLuz], afectacionVivienda: 20.15 };

    const p = pyg(d, "2026-12-31");
    expect(p.gastosFacturas).toBe(5);

    const m4 = modelo303(d, 2026, 4);
    expect(m4.c28).toBe(16.65);
    expect(m4.c29).toBe(3.5);
  });

  it("con afectación 0 (sin % en ajustes): no cuenta ni en el IRPF ni en el IVA", () => {
    const d: DatosCalc = { ...SIN_GASTOS, gastos: [facturaLuz], afectacionVivienda: 0 };

    expect(pyg(d, "2026-12-31").gastosFacturas).toBe(0);
    const m4 = modelo303(d, 2026, 4);
    expect(m4.c28).toBe(0);
    expect(m4.c29).toBe(0);

    const [ajustado] = gastosAjustados(d, "2026-12-31").gastos;
    expect(ajustado.base).toBe(0);
    expect(ajustado.iva).toBe(0);
    expect(ajustado.baseIrpf).toBe(0);
  });

  it("gasto con periodo_iva: su IVA entra en el trimestre indicado, no en el de su fecha", () => {
    const gastoCursor: GastoCalc = {
      fecha: "2026-03-15",
      base: 100,
      iva: 21,
      tipo: "IVA soportado",
      periodo_iva: "2026-10-01",
    };
    const d: DatosCalc = { ...SIN_GASTOS, gastos: [gastoCursor] };

    const m1 = modelo303(d, 2026, 1);
    expect(m1.c28).toBe(0);
    expect(m1.c29).toBe(0);

    const m4 = modelo303(d, 2026, 4);
    expect(m4.c28).toBe(100);
    expect(m4.c29).toBe(21);

    // El IRPF sigue contando por la fecha de la factura, no por periodo_iva.
    expect(pyg(d, "2026-03-31").gastosFacturas).toBe(100);
  });

  it("un gasto sin uso ni periodo_iva da lo mismo que antes de esta fase", () => {
    const gasto: GastoCalc = { fecha: "2026-05-10", base: 50, iva: 10.5, tipo: "IVA soportado" };
    const d: DatosCalc = { ...SIN_GASTOS, gastos: [gasto] };
    const [ajustado] = gastosAjustados(d, "2026-12-31").gastos;
    expect(ajustado).toEqual(gasto);
  });
});
