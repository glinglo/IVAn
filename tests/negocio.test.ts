import { describe, expect, it } from "vitest";
import {
  bolsillo,
  bolsilloMes,
  facturacionParaObjetivo,
  mesesCerrados,
  reparto100,
  saludNegocio,
  type Bolsillo,
} from "../lib/negocio";
import type { Ajustes } from "../lib/db";
import { pyg, type DatosCalc, type FacturaCalc, type GastoCalc } from "../lib/calculo";
import type { FacturaLista, GastoLista, Libro } from "../lib/libro";
import { round2 } from "../lib/fiscal";

const ajustes = (over: Partial<Ajustes> = {}): Ajustes => ({
  nombre: "Jose",
  nif: "00000000A",
  direccion: "Calle Falsa 1",
  email: null,
  telefono: null,
  iban: "ES0000000000000000000000",
  serie: "2026",
  ultimo_numero: 1,
  digitos_numero: 5,
  cuota_autonomo_mensual: 300,
  iva_compensar_inicial: 0,
  emitir_desde: null,
  afectacion_vivienda_pct: null,
  objetivo_neto_mensual: null,
  ...over,
});

const factura = (over: Partial<FacturaLista> = {}): FacturaLista => ({
  id: "f1",
  numero: "00001",
  fecha: "2026-01-10",
  cliente: "Zapflow Oy",
  nif_cliente: "FI26899624",
  pais_cliente: "FI",
  concepto: "servicios",
  base: 1000,
  iva_pct: 0,
  iva: 0,
  retencion_pct: 0,
  retencion: 0,
  total: 1000,
  tipo: "ue",
  origen: "ivan",
  pdf_path: null,
  ...over,
});

const gasto = (over: Partial<GastoLista> = {}): GastoLista => ({
  id: "g1",
  fecha: "2026-01-15",
  proveedor: "Proveedor",
  pais: "ES",
  nif: "B00000000",
  numero_factura: "1",
  concepto: "gasto",
  tipo: "IVA soportado",
  base: 100,
  iva: 21,
  desglose: [],
  uso: null,
  manutencion_limite: null,
  periodo_iva: null,
  archivo_path: null,
  categoria: null,
  ...over,
});

function libroDe(opts: { facturas?: FacturaLista[]; gastos?: GastoLista[]; afectacionVivienda?: number; cuotaMensual?: number; presentaciones?: Libro["presentaciones"]; anio?: number; bienes?: DatosCalc["bienes"] }): Libro {
  const facturas = opts.facturas ?? [];
  const gastos = opts.gastos ?? [];
  const datos: DatosCalc = {
    facturas: facturas as unknown as FacturaCalc[],
    gastos: gastos as unknown as GastoCalc[],
    cuotaMes: () => opts.cuotaMensual ?? 0,
    bienes: opts.bienes ?? [],
    pagado130: () => null,
    ivaCompensarInicial: 0,
    afectacionVivienda: opts.afectacionVivienda ?? 0,
  };
  return {
    anio: opts.anio ?? 2026,
    ajustes: ajustes({ afectacion_vivienda_pct: opts.afectacionVivienda ?? null }),
    facturas,
    gastos,
    presentaciones: opts.presentaciones ?? [],
    otrosIngresos: [],
    datos,
    bienesAproximados: 0,
    cuotasRegistradas: 12,
  };
}

describe("mesesCerrados", () => {
  it("25/11/2026 con el año: enero a octubre", () => {
    const r = mesesCerrados(2026, null, "2026-11-25");
    expect(r.map((m) => m.mes)).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]);
    expect(r.every((m) => !m.abierto)).toBe(true);
  });

  it("25/11/2026 con el 4T: solo octubre", () => {
    const r = mesesCerrados(2026, 4, "2026-11-25");
    expect(r).toEqual([{ mes: "2026-10", abierto: false }]);
  });

  it("15/01/2027 con el año: enero de 2027, abierto", () => {
    const r = mesesCerrados(2027, null, "2027-01-15");
    expect(r).toEqual([{ mes: "2027-01", abierto: true }]);
  });
});

describe("bolsilloMes", () => {
  it("un mes normal", () => {
    const libro = libroDe({
      facturas: [factura({ fecha: "2026-03-10", base: 3000 })],
      gastos: [gasto({ fecha: "2026-03-05", base: 200, iva: 42 })],
      cuotaMensual: 300,
    });
    const b = bolsilloMes(libro, "2026-03");
    expect(b.facturado).toBe(3000);
    expect(b.gastos).toBe(200);
    expect(b.cuota).toBe(300);
    expect(b.teQueda).toBe(round2(3000 - 200 - 300 - b.irpf));
  });

  it("un mes sin facturas: teQueda negativo", () => {
    const libro = libroDe({ facturas: [], gastos: [], cuotaMensual: 300 });
    const b = bolsilloMes(libro, "2026-03");
    expect(b.facturado).toBe(0);
    expect(b.teQueda).toBeLessThan(0);
    expect(b.teQueda).toBe(-300);
  });

  it("una comida por encima del límite diario cuenta entera (sin el límite de limitesRestauracion)", () => {
    const libro = libroDe({
      facturas: [factura({ fecha: "2026-03-10", base: 1000 })],
      gastos: [gasto({ fecha: "2026-03-12", base: 80, iva: 8, uso: "manutencion", manutencion_limite: 26.67 })],
      cuotaMensual: 0,
    });
    const b = bolsilloMes(libro, "2026-03");
    expect(b.gastos).toBe(80);
  });

  it("suministro de casa: solo la parte del despacho (afectación 20,15 %)", () => {
    const libro = libroDe({
      facturas: [],
      gastos: [gasto({ fecha: "2026-12-15", base: 82.64, iva: 17.36, uso: "vivienda", categoria: "suministros" })],
      afectacionVivienda: 20.15,
      cuotaMensual: 0,
    });
    const b = bolsilloMes(libro, "2026-12");
    expect(b.gastos).toBe(16.65);
  });

  it("suministro de casa sin % en ajustes: no cuenta", () => {
    const libro = libroDe({
      gastos: [gasto({ fecha: "2026-12-15", base: 82.64, iva: 17.36, uso: "vivienda", categoria: "suministros" })],
      afectacionVivienda: 0,
      cuotaMensual: 0,
    });
    const b = bolsilloMes(libro, "2026-12");
    expect(b.gastos).toBe(0);
  });

  it("enero: el IRPF es el 20 % del rendimiento de enero, no del delta con un diciembre de otro año", () => {
    // Cuota por defecto y un bien que ya se amortizaba desde el año anterior: antes del arreglo,
    // pyg(datos, "2025-12-31") se calculaba DENTRO de 2025 (12 cuotas, amortización de 2025 entera,
    // sin ninguna factura de 2025) y daba un rendimiento muy negativo, inflando el IRPF de enero.
    const libro = libroDe({
      facturas: [factura({ fecha: "2026-01-15", base: 2000 })],
      cuotaMensual: 300,
      bienes: [{ fecha_compra: "2025-06-01", base: 2400, pct_anual: 24 }],
    });
    const b = bolsilloMes(libro, "2026-01");
    const enero = pyg(libro.datos, "2026-01-31");
    expect(b.irpf).toBe(round2(0.2 * enero.rendimientoNeto));
    expect(b.irpf).toBeLessThan(400); // antes del arreglo salía por encima de 1.100 €
  });
});

describe("bolsilloMes: la suma anual de los IRPF mensuales", () => {
  it("no es mayor que el 20 % del rendimiento del año (sin meses negativos que se corten a 0)", () => {
    const meses = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);
    const libro = libroDe({
      facturas: meses.map((m, i) => factura({ id: `f${i}`, fecha: `${m}-10`, base: 1000 })),
      cuotaMensual: 300,
    });
    const sumaIrpf = round2(meses.reduce((s, m) => s + bolsilloMes(libro, m).irpf, 0));
    const anual = pyg(libro.datos, "2026-12-31");
    expect(sumaIrpf).toBe(round2(0.2 * anual.rendimientoNeto));
  });
});

describe("bolsillo", () => {
  it("la suma de los bolsilloMes de un año es igual al bolsillo del año", () => {
    const meses = ["2026-01", "2026-02", "2026-03"];
    const libro = libroDe({
      facturas: meses.map((m, i) => factura({ id: `f${i}`, fecha: `${m}-10`, base: 1000 * (i + 1) })),
      gastos: meses.map((m, i) => gasto({ id: `g${i}`, fecha: `${m}-05`, base: 50 * (i + 1), iva: 10 })),
      cuotaMensual: 300,
    });
    const periodo = meses.map((mes) => ({ mes, abierto: false }));
    const b = bolsillo(libro, periodo);
    const sumaManual = periodo.reduce(
      (s, m) => {
        const x = bolsilloMes(libro, m.mes);
        return { facturado: s.facturado + x.facturado, gastos: s.gastos + x.gastos, cuota: s.cuota + x.cuota, irpf: s.irpf + x.irpf, teQueda: s.teQueda + x.teQueda };
      },
      { facturado: 0, gastos: 0, cuota: 0, irpf: 0, teQueda: 0 },
    );
    expect(b.facturado).toBe(round2(sumaManual.facturado));
    expect(b.gastos).toBe(round2(sumaManual.gastos));
    expect(b.cuota).toBe(round2(sumaManual.cuota));
    expect(b.irpf).toBe(round2(sumaManual.irpf));
    expect(b.teQueda).toBe(round2(sumaManual.teQueda));
  });
});

describe("reparto100", () => {
  const b = (over: Partial<Bolsillo>): Bolsillo => ({ facturado: 0, gastos: 0, cuota: 0, irpf: 0, teQueda: 0, alMes: 0, meses: [], ...over });

  it("suma 100 con teQueda positivo", () => {
    const r = reparto100(b({ teQueda: 630, cuota: 150, irpf: 140, gastos: 80 }));
    expect(r.paraTi + r.autonomo + r.irpf + r.gastos).toBe(100);
    expect(r.paraTi).toBeGreaterThan(0);
  });

  it("suma 100 con teQueda negativo: paraTi = 0", () => {
    const r = reparto100(b({ teQueda: -50, cuota: 150, irpf: 140, gastos: 80 }));
    expect(r.paraTi).toBe(0);
    expect(r.autonomo + r.irpf + r.gastos).toBe(100);
  });

  it("suma 100 incluso sin ningún gasto", () => {
    const r = reparto100(b({ teQueda: 1000, cuota: 0, irpf: 0, gastos: 0 }));
    expect(r.paraTi + r.autonomo + r.irpf + r.gastos).toBe(100);
  });
});

describe("facturacionParaObjetivo", () => {
  it("3.000 € de objetivo, 2.251 € de gastos, 4.529,30 € de cuota, 10 meses", () => {
    const b: Bolsillo = { facturado: 0, gastos: 2251, cuota: 4529.3, irpf: 0, teQueda: 0, alMes: 0, meses: Array.from({ length: 10 }, (_, i) => ({ mes: `2026-${i + 1}`, abierto: false })) };
    expect(facturacionParaObjetivo(b, 3000)).toBe(4430);
  });
});

describe("saludNegocio", () => {
  const bolsilloBase: Bolsillo = { facturado: 3000, gastos: 240, cuota: 300, irpf: 400, teQueda: 2060, alMes: 2060, meses: [{ mes: "2026-11", abierto: false }] };

  it("sin objetivo, el indicador de objetivo es 'info'", () => {
    const r = saludNegocio({ libro: libroDe({}), bolsillo: bolsilloBase, objetivo: null, comparativa: null, dependencia: null, hoy: "2026-11-25" });
    const objetivo = r.find((i) => i.clave === "objetivo")!;
    expect(objetivo.estado).toBe("info");
  });

  it("ritmo: −10 % es atención y −10,1 % (redondeado a −10) sigue siendo atención; −11 % es riesgo", () => {
    const comparativaAtencion = { tCerrado: 3, anios: [{ anio: 2025, valor: 1000 }, { anio: 2026, valor: 900 }], pctFrenteAnterior: -10 };
    const atencion = saludNegocio({ libro: libroDe({}), bolsillo: bolsilloBase, objetivo: 3000, comparativa: comparativaAtencion, dependencia: null, hoy: "2026-11-25" });
    expect(atencion.find((i) => i.clave === "ritmo")!.estado).toBe("atencion");

    const comparativaRiesgo = { tCerrado: 3, anios: [{ anio: 2025, valor: 1000 }, { anio: 2026, valor: 889 }], pctFrenteAnterior: -11 };
    const riesgo = saludNegocio({ libro: libroDe({}), bolsillo: bolsilloBase, objetivo: 3000, comparativa: comparativaRiesgo, dependencia: null, hoy: "2026-11-25" });
    expect(riesgo.find((i) => i.clave === "ritmo")!.estado).toBe("riesgo");
  });

  it("ordena riesgo, atención, info y bien", () => {
    const comparativaRiesgo = { tCerrado: 3, anios: [{ anio: 2025, valor: 1000 }, { anio: 2026, valor: 800 }], pctFrenteAnterior: -20 };
    const r = saludNegocio({
      libro: libroDe({}),
      bolsillo: bolsilloBase,
      objetivo: null,
      comparativa: comparativaRiesgo,
      dependencia: { cliente: "Zapflow", pct: 0.97, riesgo: true },
      hoy: "2026-11-25",
    });
    const orden = { riesgo: 0, atencion: 1, info: 2, bien: 3 } as const;
    for (let i = 1; i < r.length; i++) expect(orden[r[i - 1].estado]).toBeLessThanOrEqual(orden[r[i].estado]);
  });
});
