// Datos para la pantalla de Inicio (resultados): cascada, avisos y la serie por trimestre. Las
// series mensuales y los indicadores de salud viven ahora en `lib/negocio.ts` (Inicio v4). Funciones
// puras: usan `pyg` de `lib/calculo.ts` sin modificarlo.

import type { Libro, Paso } from "./libro";
import { pyg, type PyG } from "./calculo";
import { rangoTrimestre, round2 } from "./fiscal";

/** `pyg` de un solo trimestre: la diferencia entre el acumulado a su fin (o a `hasta`, si está en
 * curso) y el acumulado al fin del trimestre anterior. Para el 1T no hay nada que restar. */
export function pygTrimestre(libro: Libro, anio: number, t: number, hasta: string): PyG {
  const rango = rangoTrimestre(anio, t);
  const fin = rango.hasta < hasta ? rango.hasta : hasta;
  const actual = pyg(libro.datos, fin);
  if (t <= 1) return { ...actual, desde: rango.desde };
  const anterior = pyg(libro.datos, rangoTrimestre(anio, t - 1).hasta);
  const out = { ...actual, desde: rango.desde };
  for (const k of Object.keys(actual) as (keyof PyG)[]) {
    if (k === "desde" || k === "hasta") continue;
    (out[k] as number) = round2((actual[k] as number) - (anterior[k] as number));
  }
  return out;
}

/** "2026-03" → "2026-03-31" */
export function diaFin(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

export interface FilaCascada {
  label: string;
  labelCorta: string;
  value: number;
  kind: "total" | "minus" | "result";
}

/** Filas de la cascada «de lo facturado al rendimiento», a partir del resultado de `pyg`. */
export function cascada(p: ReturnType<typeof pyg>): FilaCascada[] {
  return [
    { label: "Ingresos", labelCorta: "Ingresos", value: p.ingresos, kind: "total" },
    { label: "Gastos con factura", labelCorta: "Gastos con factura", value: p.gastosFacturas, kind: "minus" },
    { label: "Cuota de autónomo", labelCorta: "Cuota de autónomo", value: p.seguridadSocial, kind: "minus" },
    { label: "Amortización", labelCorta: "Amortización", value: p.amortizaciones, kind: "minus" },
    { label: "Difícil justificación (5 %)", labelCorta: "5 % difícil justif.", value: p.dificilJustificacion, kind: "minus" },
    { label: "Rendimiento neto", labelCorta: "Rendimiento neto", value: p.rendimientoNeto, kind: "result" },
  ];
}

export interface Avisos {
  destacado: Paso | null;
  resto: Paso[];
}

/** Separa el aviso destacado (tarjeta grande) del resto (franja), según la urgencia y el día. */
export function clasificarAvisos(pasos: Paso[], hoy: string): Avisos {
  let destacado = pasos.find((p) => p.nivel === "urgente") ?? null;
  if (!destacado && Number(hoy.slice(8, 10)) >= 28) {
    destacado = pasos.find((p) => p.clave === "facturar") ?? pasos.find((p) => p.clave === "gastos") ?? null;
  }
  const resto = destacado ? pasos.filter((p) => p !== destacado) : pasos;
  return { destacado, resto };
}

export interface AvisosVisibles {
  tarjeta: Paso | null;
  franja: Paso[];
}

/** Qué se pinta en Inicio: la tarjeta (si hay destacado y no está oculto) y la franja (el resto,
 * más el destacado al principio si el usuario lo ha ocultado). Ocultar la tarjeta no borra la tarea. */
export function avisosVisibles({ destacado, resto, oculto }: { destacado: Paso | null; resto: Paso[]; oculto: boolean }): AvisosVisibles {
  if (destacado && !oculto) {
    return { tarjeta: destacado, franja: resto };
  }
  return { tarjeta: null, franja: destacado ? [destacado, ...resto] : resto };
}
