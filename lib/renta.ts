// La Renta estimada: aplica las escalas del IRPF (estatal y catalana) y la del ahorro sobre el
// rendimiento de la actividad (con la previsión del año, lib/prevision.ts) y los otros ingresos
// que Jose apunte, y lo compara con lo ya pagado a cuenta. Es una estimación, no la Renta: los
// supuestos de abajo están siempre a la vista. Funciones puras: no tocan la base de datos.

import { modelo130, pyg } from "./calculo";
import { round2 } from "./fiscal";
import type { Libro } from "./libro";
import { prevision } from "./prevision";

export interface TramoEscala {
  /** Límite superior del tramo. `null` = sin límite (el último). */
  hasta: number | null;
  /** 0-1 */
  pct: number;
}

// Fuente: art. 63.1 LIRPF (estatal, 2026).
const ESCALA_ESTATAL: Record<number, TramoEscala[]> = {
  2026: [
    { hasta: 12_450, pct: 0.095 },
    { hasta: 20_200, pct: 0.12 },
    { hasta: 35_200, pct: 0.15 },
    { hasta: 60_000, pct: 0.185 },
    { hasta: 300_000, pct: 0.225 },
    { hasta: null, pct: 0.245 },
  ],
};

// Fuente: Decret-llei 5/2025 (Cataluña, 2025-2026).
const ESCALA_CATALANA: Record<number, TramoEscala[]> = {
  2026: [
    { hasta: 12_500, pct: 0.095 },
    { hasta: 22_000, pct: 0.125 },
    { hasta: 33_000, pct: 0.16 },
    { hasta: 53_000, pct: 0.19 },
    { hasta: 90_000, pct: 0.215 },
    { hasta: 120_000, pct: 0.235 },
    { hasta: 175_000, pct: 0.245 },
    { hasta: null, pct: 0.255 },
  ],
};

// La estatal y la autonómica juntas (2026): no varía por comunidad.
const ESCALA_AHORRO: Record<number, TramoEscala[]> = {
  2026: [
    { hasta: 6_000, pct: 0.19 },
    { hasta: 50_000, pct: 0.21 },
    { hasta: 200_000, pct: 0.23 },
    { hasta: 300_000, pct: 0.27 },
    { hasta: null, pct: 0.3 },
  ],
};

/** Igual en la escala estatal y en la catalana (2026). La comunidad es Cataluña, fija: si algún
 * día hay titulares de otras comunidades, esto (y las dos escalas de arriba) pasa a `ajustes`. */
export const MINIMO_PERSONAL = 5_550;

/** El año pedido si hay escala, o si no la más reciente que haya (y el año al que corresponde). */
function escalaDe<T>(porAnio: Record<number, T>, anio: number): { anioEscala: number; escala: T } {
  if (porAnio[anio]) return { anioEscala: anio, escala: porAnio[anio] };
  const anioEscala = Math.max(...Object.keys(porAnio).map(Number));
  return { anioEscala, escala: porAnio[anioEscala] };
}

/** La cuota de una escala por tramos sobre una base, desde 0 (sin mínimo: lo resta quien llama,
 * restando `cuotaEscala(mínimo, escala)`). Bases ≤ 0 no tributan. */
function cuotaEscala(base: number, escala: TramoEscala[]): number {
  if (base <= 0) return 0;
  let cuota = 0;
  let desde = 0;
  for (const tramo of escala) {
    const hasta = tramo.hasta ?? Infinity;
    if (base <= desde) break;
    cuota += (Math.min(base, hasta) - desde) * tramo.pct;
    desde = hasta;
  }
  return round2(cuota);
}

export interface EntradaRenta {
  anio: number;
  /** Rendimiento neto de la actividad (de `pyg`, con la previsión del año si no ha acabado). */
  rendimientoActividad: number;
  /** Otros ingresos que van a la base general (p. ej. un alquiler, ya en neto). */
  otrosGeneral: number;
  /** Otros ingresos que van a la base del ahorro (dividendos, intereses, ganancias patrimoniales:
   * la ganancia neta, no el precio de venta). Si es negativa, 0: las pérdidas no se compensan. */
  otrosAhorro: number;
  /** Lo ya pagado a cuenta: 130 del año + retenciones de facturas y de otros ingresos. */
  pagosACuenta: number;
}

export interface Renta {
  anio: number;
  baseGeneral: number;
  baseAhorro: number;
  cuotaGeneral: number;
  cuotaAhorro: number;
  cuotaTotal: number;
  pagosACuenta: number;
  /** cuotaTotal − pagosACuenta. Positivo = a pagar en la Renta; negativo = a devolver. */
  resultado: number;
  /** max(0, resultado): lo que conviene ir apartando durante el año. */
  apartar: number;
  /** Tipo efectivo de la cuota general sobre la base general (0 si la base general es ≤ 0). */
  tipoEfectivo: number;
  /** El año de las escalas usadas: `anio` si hay, o la más reciente si no (ver `supuestos`). */
  anioEscala: number;
  /** Siempre a la vista: lo que esta estimación no tiene en cuenta. */
  supuestos: string[];
}

const SUPUESTOS_BASE = [
  "declaración individual",
  "sin hijos ni familiares a cargo",
  "sin plan de pensiones",
  "sin deducciones autonómicas",
  "sin reducciones del art. 32.2",
  "es una estimación, no la Renta",
];

/**
 * Estima la Renta de `e.anio`: aplica el mínimo personal primero a la base general y, si esta no
 * lo agota, lo que sobra a la base del ahorro (con su propia escala).
 */
export function estimarRenta(e: EntradaRenta): Renta {
  const { anioEscala, escala: estatal } = escalaDe(ESCALA_ESTATAL, e.anio);
  const { escala: catalana } = escalaDe(ESCALA_CATALANA, e.anio);
  const { escala: ahorro } = escalaDe(ESCALA_AHORRO, e.anio);

  const baseGeneral = round2(e.rendimientoActividad + e.otrosGeneral);
  const baseAhorro = round2(Math.max(0, e.otrosAhorro));

  const minimoGeneral = Math.min(Math.max(baseGeneral, 0), MINIMO_PERSONAL);
  const minimoAhorro = Math.min(baseAhorro, MINIMO_PERSONAL - minimoGeneral);

  const cuotaGeneral = round2(
    cuotaEscala(baseGeneral, estatal) - cuotaEscala(minimoGeneral, estatal) + cuotaEscala(baseGeneral, catalana) - cuotaEscala(minimoGeneral, catalana),
  );
  const cuotaAhorro = round2(cuotaEscala(baseAhorro, ahorro) - cuotaEscala(minimoAhorro, ahorro));
  const cuotaTotal = round2(cuotaGeneral + cuotaAhorro);
  const resultado = round2(cuotaTotal - e.pagosACuenta);

  const supuestos = anioEscala !== e.anio ? [`con las escalas de ${anioEscala}`, ...SUPUESTOS_BASE] : SUPUESTOS_BASE;

  return {
    anio: e.anio,
    baseGeneral,
    baseAhorro,
    cuotaGeneral,
    cuotaAhorro,
    cuotaTotal,
    pagosACuenta: round2(e.pagosACuenta),
    resultado,
    apartar: Math.max(0, resultado),
    tipoEfectivo: baseGeneral > 0 ? round2((cuotaGeneral / baseGeneral) * 100) : 0,
    anioEscala,
    supuestos,
  };
}

/**
 * Junta lo que hace falta de un `Libro` (ya cargado, con `otrosIngresos`) para estimar la Renta de
 * su año: el rendimiento de la actividad con la previsión al 31/12 (lib/prevision.ts) y los pagos
 * a cuenta (130 presentados y, para el resto, los de esa misma previsión, más las retenciones de
 * las facturas —reales y previstas— y de los otros ingresos).
 */
export function rentaDelAnio(libro: Libro, hoy: string): Renta {
  const hasta = `${libro.anio}-12-31`;
  const { datos: datosPrevistos } = prevision(libro, hasta, hoy);
  const rendimientoActividad = pyg(datosPrevistos, hasta).rendimientoNeto;

  let pagosACuenta = 0;
  for (let t = 1; t <= 4; t++) {
    const presentado = libro.presentaciones.find((p) => p.modelo === "130" && p.anio === libro.anio && p.trimestre === t);
    pagosACuenta += presentado?.importe ?? modelo130(datosPrevistos, libro.anio, t).aIngresar;
  }
  pagosACuenta = round2(
    pagosACuenta +
      datosPrevistos.facturas.reduce((s, f) => s + f.retencion, 0) +
      libro.otrosIngresos.reduce((s, o) => s + o.retencion, 0),
  );

  const otrosGeneral = round2(libro.otrosIngresos.filter((o) => o.tipo === "general").reduce((s, o) => s + o.importe, 0));
  const otrosAhorro = round2(libro.otrosIngresos.filter((o) => o.tipo === "ahorro").reduce((s, o) => s + o.importe, 0));

  return estimarRenta({ anio: libro.anio, rendimientoActividad, otrosGeneral, otrosAhorro, pagosACuenta });
}
