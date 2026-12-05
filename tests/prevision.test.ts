import { describe, expect, it } from "vitest";
import type { Ajustes } from "../lib/db";
import { euros } from "../lib/fiscal";
import type { FacturaLista, GastoLista, Libro } from "../lib/libro";
import { prevision, resumenSupuestos } from "../lib/prevision";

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
  fecha: "2026-10-16",
  cliente: "Zapflow Oy",
  nif_cliente: "FI26899624",
  pais_cliente: "FI",
  concepto: "servicios",
  base: 3060,
  iva_pct: 0,
  iva: 0,
  retencion_pct: 0,
  retencion: 0,
  total: 3060,
  tipo: "ue",
  origen: "ivan",
  pdf_path: null,
  ...over,
});

const gasto = (over: Partial<GastoLista> = {}): GastoLista => ({
  id: "g1",
  fecha: "2026-10-05",
  proveedor: "Endesa",
  pais: "ES",
  nif: "A00000000",
  numero_factura: "1",
  concepto: "luz",
  tipo: "IVA soportado",
  base: 50,
  iva: 10.5,
  desglose: [],
  uso: null,
  manutencion_limite: null,
  periodo_iva: null,
  archivo_path: null,
  categoria: null,
  ...over,
});

const libro = (facturas: FacturaLista[], gastos: GastoLista[] = [], over: Partial<Libro> = {}): Libro => ({
  anio: 2026,
  ajustes: ajustes(),
  facturas,
  gastos,
  presentaciones: [],
  otrosIngresos: [],
  datos: {
    facturas,
    gastos,
    cuotaMes: () => 300,
    bienes: [],
    pagado130: () => null,
    ivaCompensarInicial: 0,
    afectacionVivienda: 0,
  },
  bienesAproximados: 0,
  cuotasRegistradas: 12,
  ...over,
});

describe("prevision", () => {
  it("un cliente con 2 de 3 meses facturados entra y uno con 1 de 3 no", () => {
    const l = libro([
      factura({ id: "f1", fecha: "2026-10-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
      factura({ id: "f2", fecha: "2026-11-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
      factura({ id: "f3", fecha: "2026-11-05", cliente: "Volta Cultural", nif_cliente: "00333", base: 900 }),
    ]);
    const { supuestos, datos } = prevision(l, "2026-12-31", "2026-12-05");
    expect(supuestos).toEqual([{ tipo: "factura", nombre: "Zapflow Oy", mes: "2026-12", base: 3060 }]);
    expect(datos.facturas).toHaveLength(4);
    const extra = datos.facturas.find((f) => f.fecha === "2026-12-31")!;
    expect(extra).toMatchObject({ base: 3060, cliente: "Zapflow Oy", nif_cliente: "FI26899624" });
  });

  it("un mes que ya tiene factura no se duplica", () => {
    const l = libro([
      factura({ id: "f1", fecha: "2026-10-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
      factura({ id: "f2", fecha: "2026-11-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
      factura({ id: "f3", fecha: "2026-12-02", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
    ]);
    const { supuestos, datos } = prevision(l, "2026-12-31", "2026-12-05");
    expect(supuestos).toEqual([]);
    expect(datos.facturas).toHaveLength(3);
  });

  it("un gasto con uso = \"vivienda\" conserva el uso", () => {
    const l = libro(
      [],
      [
        gasto({ id: "g1", fecha: "2026-09-04", proveedor: "Movistar", nif: "A00000001", base: 40, iva: 8.4, uso: "vivienda" }),
        gasto({ id: "g2", fecha: "2026-10-04", proveedor: "Movistar", nif: "A00000001", base: 40, iva: 8.4, uso: "vivienda" }),
        gasto({ id: "g3", fecha: "2026-11-04", proveedor: "Movistar", nif: "A00000001", base: 40, iva: 8.4, uso: "vivienda" }),
      ],
    );
    const { supuestos, datos } = prevision(l, "2026-12-31", "2026-12-05");
    expect(supuestos).toEqual([{ tipo: "gasto", nombre: "Movistar", mes: "2026-12", base: 40 }]);
    const extra = datos.gastos.find((g) => g.fecha === "2026-12-31")!;
    expect(extra).toMatchObject({ base: 40, iva: 8.4, uso: "vivienda", proveedor: "Movistar" });
  });

  it("una suscripción sin gasto en el último mes cerrado no se previsiona (es el aviso de recordatorios, no una activa)", () => {
    const l = libro(
      [],
      [
        gasto({ id: "g1", fecha: "2026-09-04", proveedor: "Cursor", nif: "A00000002", base: 20, iva: 4.2 }),
        gasto({ id: "g2", fecha: "2026-10-04", proveedor: "Cursor", nif: "A00000002", base: 20, iva: 4.2 }),
        // Sin gasto de Cursor en 2026-11 (m1): no está "activa" aunque sea recurrente.
      ],
    );
    const { supuestos, datos } = prevision(l, "2026-12-31", "2026-12-05");
    expect(supuestos).toEqual([]);
    expect(datos.gastos).toHaveLength(2);
  });

  it("con un trimestre cerrado no hay supuestos", () => {
    const l = libro([factura({ fecha: "2026-07-16" }), factura({ fecha: "2026-08-16" })]);
    const r = prevision(l, "2026-09-30", "2026-12-05");
    expect(r.supuestos).toEqual([]);
    expect(r.datos).toBe(l.datos);
  });

  it("la previsión al 31/12 suma los meses que faltan del año", () => {
    const l = libro([
      factura({ id: "f1", fecha: "2026-07-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
      factura({ id: "f2", fecha: "2026-08-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
      factura({ id: "f3", fecha: "2026-09-16", cliente: "Zapflow Oy", nif_cliente: "FI26899624", base: 3060 }),
    ]);
    // Hoy es octubre: faltan octubre, noviembre y diciembre hasta fin de año.
    const { supuestos, datos } = prevision(l, "2026-12-31", "2026-10-05");
    expect(supuestos).toHaveLength(3);
    expect(supuestos.map((s) => s.mes)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(datos.facturas).toHaveLength(6);
  });
});

describe("resumenSupuestos", () => {
  it("una factura y varias suscripciones, en una frase legible", () => {
    const supuestos = [
      { tipo: "factura" as const, nombre: "Zapflow Oy", mes: "2026-12", base: 3060 },
      { tipo: "gasto" as const, nombre: "Movistar", mes: "2026-12", base: 40 },
      { tipo: "gasto" as const, nombre: "Cursor", mes: "2026-12", base: 20 },
    ];
    expect(resumenSupuestos(supuestos)).toBe(`factura de diciembre a Zapflow Oy (${euros(3060)}) y 2 suscripciones (≈ ${euros(60)})`);
  });

  it("solo una suscripción: en singular", () => {
    expect(resumenSupuestos([{ tipo: "gasto", nombre: "Movistar", mes: "2026-12", base: 40 }])).toBe(`1 suscripción (≈ ${euros(40)})`);
  });
});
