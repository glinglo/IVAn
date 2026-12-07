// Cálculo compartido de «cómo va un trimestre»: lo que antes calculaba solo el caso `resumen` de
// lib/agente.ts, para que lo usen también el bot y la vista del trimestre (lib/vistas.ts) sin
// poder dar cifras distintas. Pura: recibe el `Libro` ya cargado.

import { modelo130, modelo303, type Linea349, type Modelo130, type Modelo303 } from "./calculo";
import { rangoTrimestre, trimestreDe } from "./fiscal";
import { resumenTrimestre, type Libro } from "./libro";
import { prevision, type Supuesto } from "./prevision";

export interface PrevisionTrimestre {
  /** [71] previsto a fin de trimestre. */
  m303: number;
  /** [07] previsto a fin de trimestre, crudo (puede ser negativo). */
  m130: number;
  /** El [07] previsto, ya mostrado como se ingresa de verdad (nunca negativo). */
  m130AIngresar: number;
  supuestos: Supuesto[];
}

export interface TrimestreCompleto {
  anio: number;
  t: number;
  m303: Modelo303;
  m130: Modelo130;
  m349: Linea349[];
  presentado: (modelo: string) => boolean;
  /** El trimestre que se pregunta es el que está en curso hoy. */
  enCurso: boolean;
  /** Fin del rango con datos reales: hoy si está en curso, el último día del trimestre si no. */
  hasta: string;
  /** Previsión a fin de trimestre (lib/prevision.ts): solo si está en curso y hay algo que
   * previsionar (algún supuesto). */
  prevision?: PrevisionTrimestre;
}

/** Todo lo que hace falta para contestar «¿cómo va el trimestre?» (el bot) o componer su vista
 * (lib/vistas.ts): los tres modelos, lo presentado, si está en curso y la previsión a fin de
 * trimestre si toca. No calcula el texto ni las notas de saldo/devolución: eso sigue en
 * lib/textoBot.ts y lib/vistas.ts, cada uno con su formato. */
export function trimestreCompleto(libro: Libro, anio: number, t: number, hoy: string): TrimestreCompleto {
  const { m303, m130, m349, presentado } = resumenTrimestre(libro, t);
  const anioHoy = Number(hoy.slice(0, 4));
  const enCurso = anio === anioHoy && t === trimestreDe(hoy).t;
  const hasta = enCurso ? hoy : rangoTrimestre(anio, t).hasta;

  let previsionOut: PrevisionTrimestre | undefined;
  if (enCurso) {
    const { datos: datosPrevistos, supuestos } = prevision(libro, rangoTrimestre(anio, t).hasta, hoy);
    if (supuestos.length > 0) {
      const m303Previsto = modelo303(datosPrevistos, anio, t);
      const m130Previsto = modelo130(datosPrevistos, anio, t);
      previsionOut = { m303: m303Previsto.c71, m130: m130Previsto.c07, m130AIngresar: m130Previsto.aIngresar, supuestos };
    }
  }

  return { anio, t, m303, m130, m349, presentado, enCurso, hasta, prevision: previsionOut };
}
