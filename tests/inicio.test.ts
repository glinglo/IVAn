import { describe, expect, it } from "vitest";
import datos from "./fixtures/datos_2026.json";
import { avisosVisibles, cascada, clasificarAvisos, pygTrimestre } from "../lib/inicio";
import { pyg, type DatosCalc } from "../lib/calculo";
import type { Ajustes } from "../lib/db";
import type { Libro, Paso } from "../lib/libro";

const datosCalc = (cuota = 452): DatosCalc => ({
  facturas: datos.facturas as DatosCalc["facturas"],
  gastos: datos.gastos as DatosCalc["gastos"],
  cuotaMes: () => cuota,
  bienes: [{ fecha_compra: "2025-01-01", base: 2399.08, pct_anual: 26 }],
  pagado130: () => null,
  ivaCompensarInicial: 0,
  afectacionVivienda: 0,
});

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
  cuota_autonomo_mensual: 452,
  iva_compensar_inicial: 0,
  emitir_desde: null,
  afectacion_vivienda_pct: null,
  objetivo_neto_mensual: null,
  ...over,
});

const libro = (over: Partial<Libro> = {}): Libro => ({
  anio: 2026,
  ajustes: ajustes(),
  facturas: datos.facturas as Libro["facturas"],
  gastos: [],
  presentaciones: [],
  otrosIngresos: [],
  datos: datosCalc(),
  bienesAproximados: 0,
  cuotasRegistradas: 12,
  ...over,
});

describe("cascada", () => {
  it("el último valor es el rendimientoNeto de pyg", () => {
    const p = pyg(datosCalc(), "2026-12-31");
    const filas = cascada(p);
    expect(filas[filas.length - 1]).toMatchObject({ label: "Rendimiento neto", value: p.rendimientoNeto, kind: "result" });
  });
});

describe("pygTrimestre", () => {
  it("1T + 2T + 3T = el acumulado al 30/09, campo a campo", () => {
    const l = libro();
    const acumulado = pyg(l.datos, "2026-09-30");
    const t1 = pygTrimestre(l, 2026, 1, "2026-09-30");
    const t2 = pygTrimestre(l, 2026, 2, "2026-09-30");
    const t3 = pygTrimestre(l, 2026, 3, "2026-09-30");
    for (const campo of ["ingresos", "gastosFacturas", "seguridadSocial", "amortizaciones", "dificilJustificacion", "rendimientoNeto"] as const) {
      expect(Math.round((t1[campo] + t2[campo] + t3[campo]) * 100) / 100).toBeCloseTo(acumulado[campo], 2);
    }
  });

  it("el 1T es igual al acumulado al 31/03", () => {
    const l = libro();
    expect(pygTrimestre(l, 2026, 1, "2026-09-30")).toEqual(pyg(l.datos, "2026-03-31"));
  });
});

describe("clasificarAvisos", () => {
  const paso = (over: Partial<Paso>): Paso => ({ nivel: "info", clave: "mac", texto: "x", ...over });

  it("24/11 sin urgentes: destacado null", () => {
    const pasos = [paso({ clave: "iban", nivel: "pendiente" })];
    expect(clasificarAvisos(pasos, "2026-11-24").destacado).toBeNull();
  });

  it("28/11 con paso facturar: destacado", () => {
    const pasos = [paso({ clave: "iban", nivel: "pendiente" }), paso({ clave: "facturar", nivel: "info", texto: "Facturar" })];
    const { destacado } = clasificarAvisos(pasos, "2026-11-28");
    expect(destacado?.clave).toBe("facturar");
  });

  it("28/11 con gastos y sin facturar: destacado el de gastos", () => {
    const pasos = [paso({ clave: "gastos", nivel: "pendiente", texto: "Gastos" })];
    const { destacado } = clasificarAvisos(pasos, "2026-11-28");
    expect(destacado?.clave).toBe("gastos");
  });

  it("29/01 con un plazo urgente: destacado el urgente", () => {
    const pasos = [paso({ clave: "plazo", nivel: "urgente", texto: "Presentar" }), paso({ clave: "facturar", nivel: "info" })];
    const { destacado, resto } = clasificarAvisos(pasos, "2026-01-29");
    expect(destacado?.clave).toBe("plazo");
    expect(resto).toHaveLength(1);
  });
});

describe("avisosVisibles", () => {
  const paso = (over: Partial<Paso>): Paso => ({ nivel: "info", clave: "mac", texto: "x", ...over });

  it("destacado visible con resto: tarjeta y franja con el resto", () => {
    const destacado = paso({ clave: "facturar", nivel: "urgente" });
    const resto = [paso({ clave: "iban", nivel: "pendiente" })];
    const r = avisosVisibles({ destacado, resto, oculto: false });
    expect(r.tarjeta).toBe(destacado);
    expect(r.franja).toEqual(resto);
  });

  it("destacado oculto: sin tarjeta y franja con el destacado primero", () => {
    const destacado = paso({ clave: "facturar", nivel: "urgente" });
    const resto = [paso({ clave: "iban", nivel: "pendiente" })];
    const r = avisosVisibles({ destacado, resto, oculto: true });
    expect(r.tarjeta).toBeNull();
    expect(r.franja).toEqual([destacado, ...resto]);
  });

  it("sin nada: todo al día", () => {
    const r = avisosVisibles({ destacado: null, resto: [], oculto: false });
    expect(r.tarjeta).toBeNull();
    expect(r.franja).toHaveLength(0);
  });
});

describe("clasificarAvisos + avisosVisibles, 28/11", () => {
  it("tarjeta y franja a la vez", () => {
    const pasoFn = (over: Partial<Paso>): Paso => ({ nivel: "info", clave: "mac", texto: "x", ...over });
    const pasos = [pasoFn({ clave: "iban", nivel: "pendiente", texto: "IBAN" }), pasoFn({ clave: "facturar", nivel: "info", texto: "Facturar" })];
    const { destacado, resto } = clasificarAvisos(pasos, "2026-11-28");
    const r = avisosVisibles({ destacado, resto, oculto: false });
    expect(r.tarjeta?.clave).toBe("facturar");
    expect(r.franja).toHaveLength(1);
  });
});
