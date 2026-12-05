import { describe, expect, it } from "vitest";
import type { Ajustes } from "../lib/db";
import type { FacturaLista, Libro, OtroIngreso } from "../lib/libro";
import { estimarRenta, rentaDelAnio } from "../lib/renta";

describe("estimarRenta", () => {
  it("rendimiento 25.776,21 € y nada más: cuota estatal 2.421,93 €, catalana 2.451,94 €, total 4.873,87 € (18,91 %); con 5.155,24 € a cuenta, resultado −281,37 € y apartar 0", () => {
    const r = estimarRenta({ anio: 2026, rendimientoActividad: 25776.21, otrosGeneral: 0, otrosAhorro: 0, pagosACuenta: 5155.24 });
    expect(r.baseGeneral).toBe(25776.21);
    expect(r.cuotaGeneral).toBe(4873.87);
    expect(r.cuotaAhorro).toBe(0);
    expect(r.cuotaTotal).toBe(4873.87);
    expect(r.tipoEfectivo).toBe(18.91);
    expect(r.resultado).toBe(-281.37);
    expect(r.apartar).toBe(0);
    expect(r.anioEscala).toBe(2026);
    expect(r.supuestos.some((s) => s.includes("escalas de"))).toBe(false);
  });

  it("38.000 € de ahorro sin retención (el caso de la Renta 2025): cuota del ahorro 7.860 €", () => {
    // Rendimiento muy por encima del mínimo, para que todo el mínimo se aplique a la base general.
    const r = estimarRenta({ anio: 2026, rendimientoActividad: 25776.21, otrosGeneral: 0, otrosAhorro: 38000, pagosACuenta: 0 });
    expect(r.baseAhorro).toBe(38000);
    expect(r.cuotaAhorro).toBe(7860);
  });

  it("base general por debajo del mínimo (5.550 €): lo que sobra se aplica a la base del ahorro", () => {
    const r = estimarRenta({ anio: 2026, rendimientoActividad: 2000, otrosGeneral: 0, otrosAhorro: 10000, pagosACuenta: 0 });
    // El mínimo (5.550 €) agota la base general (2.000 €): sin cuota general.
    expect(r.cuotaGeneral).toBe(0);
    // Los 3.550 € de mínimo que sobran se aplican a la base del ahorro.
    expect(r.cuotaAhorro).toBe(1305.5);
  });

  it("año sin escala: usa la más reciente y lo dice en los supuestos", () => {
    const r = estimarRenta({ anio: 2030, rendimientoActividad: 10000, otrosGeneral: 0, otrosAhorro: 0, pagosACuenta: 0 });
    expect(r.anioEscala).toBe(2026);
    expect(r.supuestos).toContain("con las escalas de 2026");
    expect(r.cuotaGeneral).toBe(845.5);
  });

  it("pérdidas en el ahorro no se compensan: la base del ahorro nunca es negativa", () => {
    const r = estimarRenta({ anio: 2026, rendimientoActividad: 0, otrosGeneral: 0, otrosAhorro: -5000, pagosACuenta: 0 });
    expect(r.baseAhorro).toBe(0);
    expect(r.cuotaAhorro).toBe(0);
  });
});

describe("rentaDelAnio", () => {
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
    cuota_autonomo_mensual: 0,
    iva_compensar_inicial: 0,
    emitir_desde: null,
    afectacion_vivienda_pct: null,
    objetivo_neto_mensual: null,
    ...over,
  });

  const factura = (over: Partial<FacturaLista> = {}): FacturaLista => ({
    id: "f1",
    numero: "00001",
    fecha: "2026-01-16",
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

  function libroDe(facturas: FacturaLista[], otrosIngresos: OtroIngreso[] = []): Libro {
    return {
      anio: 2026,
      ajustes: ajustes(),
      facturas,
      gastos: [],
      presentaciones: [],
      otrosIngresos,
      datos: {
        facturas,
        gastos: [],
        cuotaMes: () => 0,
        bienes: [],
        pagado130: () => null,
        ivaCompensarInicial: 0,
        afectacionVivienda: 0,
      },
      bienesAproximados: 0,
      cuotasRegistradas: 12,
    };
  }

  it("una sola factura en enero, sin recurrencia: el 130 del año (190 €, el 20 % en el 1T) es el único pago a cuenta", () => {
    const libro = libroDe([factura()]);
    const r = rentaDelAnio(libro, "2026-12-05");
    // Rendimiento: 1.000 € de ingresos − 50 € de difícil justificación (5 %) = 950 €.
    expect(r.baseGeneral).toBe(950);
    expect(r.pagosACuenta).toBe(190);
    expect(r.resultado).toBe(-190);
    expect(r.apartar).toBe(0);
  });

  it("con retención en la factura, cuenta como pago a cuenta además del 130", () => {
    const libro = libroDe([factura({ retencion_pct: 15, retencion: 150, tipo: "nacional", iva_pct: 21, iva: 210 })]);
    const r = rentaDelAnio(libro, "2026-12-05");
    expect(r.pagosACuenta).toBeGreaterThan(150);
  });

  it("suma los otros ingresos del año a la base general o a la del ahorro según su tipo", () => {
    const otros: OtroIngreso[] = [
      { id: "o1", fecha: "2026-03-01", concepto: "dividendos", tipo: "ahorro", importe: 1000, retencion: 0 },
      { id: "o2", fecha: "2026-03-01", concepto: "alquiler", tipo: "general", importe: 500, retencion: 0 },
    ];
    const libro = libroDe([factura()], otros);
    const r = rentaDelAnio(libro, "2026-12-05");
    expect(r.baseGeneral).toBe(1450); // 950 de la actividad + 500 del alquiler
    expect(r.baseAhorro).toBe(1000);
  });
});
