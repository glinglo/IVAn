// Previsión de lo que falta de un trimestre o de un año, a partir de lo que se repite: clientes
// recurrentes (facturas) y suscripciones activas (gastos). Pura: no toca la base de datos, solo
// añade filas estimadas a los datos ya cargados por `cargarLibro`. Un trimestre o año ya cerrado
// (su fin anterior al mes en curso) se devuelve tal cual, sin supuestos.

import { meses, type DatosCalc, type FacturaCalc, type GastoCalc } from "./calculo";
import { euros, mesAnterior, nombreMes, round2, sumarDias } from "./fiscal";
import type { Libro } from "./libro";
import { claveProveedor } from "./recordatorios";

export interface Supuesto {
  tipo: "factura" | "gasto";
  nombre: string;
  mes: string; // "YYYY-MM"
  base: number;
}

export interface Prevision {
  datos: DatosCalc;
  supuestos: Supuesto[];
}

function ultimoDiaDelMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  const siguiente = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return sumarDias(siguiente, -1);
}

/** NIF normalizado del cliente, o si no hay, su nombre normalizado: para agrupar las facturas de
 * un mismo cliente aunque el nombre varíe ligeramente de una factura a otra. */
function claveCliente(f: { cliente: string; nif_cliente: string | null }): string {
  return f.nif_cliente ? f.nif_cliente.toUpperCase().replace(/[^A-Z0-9]/g, "") : f.cliente.toUpperCase().trim();
}

/**
 * `prevision(libro, hasta, hoy)`: los datos del libro más una factura o un gasto estimados por
 * cada mes que falta (desde el mes en curso, incluido, hasta el mes de `hasta`) sin uno real:
 * - **Clientes recurrentes** (facturados en al menos 2 de los 3 meses anteriores al mes en
 *   curso): una factura con la base, el tipo, el IVA y la retención de su última factura, con
 *   fecha el último día del mes.
 * - **Suscripciones activas** (mismo criterio, y además con gasto confirmado en el último mes
 *   cerrado, como `suscripciones` de `lib/recordatorios.ts`): un gasto que copia el último de ese
 *   proveedor (base, tipo, IVA, desglose y `uso`), con fecha en ese mes.
 * - La cuota de autónomo ya sale de `d.cuotaMes` para cualquier mes, incluidos los que faltan.
 *
 * Si `hasta` cae en un mes anterior al mes en curso (trimestre o año ya cerrados), no añade nada.
 */
export function prevision(libro: Libro, hasta: string, hoy: string): Prevision {
  const mesActual = hoy.slice(0, 7);
  const mesHasta = hasta.slice(0, 7);
  if (mesHasta < mesActual) return { datos: libro.datos, supuestos: [] };

  const mesesFaltan = meses(mesActual, mesHasta);
  const m1 = mesAnterior(mesActual);
  const m2 = mesAnterior(m1);
  const m3 = mesAnterior(m2);

  const facturasExtra: FacturaCalc[] = [];
  const gastosExtra: GastoCalc[] = [];
  const supuestos: Supuesto[] = [];

  // --- Clientes recurrentes: facturas ---
  const porCliente = new Map<string, typeof libro.facturas>();
  for (const f of libro.facturas) {
    const clave = claveCliente(f);
    const lista = porCliente.get(clave);
    if (lista) lista.push(f);
    else porCliente.set(clave, [f]);
  }
  for (const fs of porCliente.values()) {
    const mesesConFactura = new Set(fs.map((f) => f.fecha.slice(0, 7)));
    const recurrente = [m1, m2, m3].filter((mes) => mesesConFactura.has(mes)).length >= 2;
    if (!recurrente) continue;
    const ultima = fs.reduce((a, b) => (b.fecha > a.fecha ? b : a));
    for (const mes of mesesFaltan) {
      if (mesesConFactura.has(mes)) continue;
      facturasExtra.push({
        fecha: ultimoDiaDelMes(mes),
        base: ultima.base,
        iva_pct: ultima.iva_pct,
        iva: ultima.iva,
        retencion: ultima.retencion,
        tipo: ultima.tipo,
        cliente: ultima.cliente,
        nif_cliente: ultima.nif_cliente,
      });
      supuestos.push({ tipo: "factura", nombre: ultima.cliente, mes, base: ultima.base });
    }
  }

  // --- Suscripciones activas: gastos ---
  const porProveedor = new Map<string, typeof libro.gastos>();
  for (const g of libro.gastos) {
    const clave = claveProveedor(g);
    if (!clave) continue;
    const lista = porProveedor.get(clave);
    if (lista) lista.push(g);
    else porProveedor.set(clave, [g]);
  }
  for (const gs of porProveedor.values()) {
    const mesesConGasto = new Set(gs.map((g) => g.fecha.slice(0, 7)));
    // Activa: recurrente (2 de los 3 meses anteriores) y con gasto confirmado en el último mes
    // cerrado (m1). Si falta en m1, es "sin factura del último mes" (aviso de lib/recordatorios.ts),
    // no una suscripción activa que previsionar.
    const activa = mesesConGasto.has(m1) && [m1, m2, m3].filter((mes) => mesesConGasto.has(mes)).length >= 2;
    if (!activa) continue;
    const ultimo = gs.reduce((a, b) => (b.fecha > a.fecha ? b : a));
    for (const mes of mesesFaltan) {
      if (mesesConGasto.has(mes)) continue;
      gastosExtra.push({
        fecha: ultimoDiaDelMes(mes),
        base: ultimo.base,
        iva: ultimo.iva,
        tipo: ultimo.tipo,
        proveedor: ultimo.proveedor,
        nif: ultimo.nif,
        pais: ultimo.pais,
        desglose: ultimo.desglose,
        uso: ultimo.uso,
      });
      supuestos.push({ tipo: "gasto", nombre: ultimo.proveedor ?? "proveedor", mes, base: ultimo.base });
    }
  }

  return {
    datos: {
      ...libro.datos,
      facturas: [...libro.datos.facturas, ...facturasExtra],
      gastos: [...libro.datos.gastos, ...gastosExtra],
    },
    supuestos,
  };
}

/** Resumen legible de los supuestos, para la línea «Previsión: supone …» de `textoTrimestre` y
 * para la ⓘ de la página del trimestre: «factura de diciembre a Zapflow Oy (3.060,00 €) y 2
 * suscripciones (≈ 45,00 €)». */
export function resumenSupuestos(supuestos: Supuesto[]): string {
  const facturas = supuestos.filter((s) => s.tipo === "factura");
  const gastos = supuestos.filter((s) => s.tipo === "gasto");
  const partes: string[] = facturas.map((f) => `factura de ${nombreMes(`${f.mes}-01`)} a ${f.nombre} (${euros(f.base)})`);
  if (gastos.length > 0) {
    const total = round2(gastos.reduce((s, g) => s + g.base, 0));
    partes.push(`${gastos.length} suscripci${gastos.length === 1 ? "ón" : "ones"} (≈ ${euros(total)})`);
  }
  return partes.join(" y ");
}
