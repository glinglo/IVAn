// «Tu negocio en un vistazo» (Inicio v4): dinero real del bolsillo de Jose, mes a mes, y la salud
// del negocio. Funciones puras a partir de `Libro` y de `pyg`; no tocan `lib/calculo.ts`.

import type { ComparativaAnual, Dependencia, Libro } from "./libro";
import { meses, pyg } from "./calculo";
import { diaFin } from "./inicio";
import { eurosSinCentimos, nombreMes, pct, plazoTrimestral, rangoTrimestre, round2, sumarDias } from "./fiscal";
import { nombreCorto } from "./texto";
import type { Prevision } from "./prevision";

export interface MesPeriodo {
  mes: string;
  abierto: boolean;
}

/** Meses del periodo (año o trimestre) que ya han terminado. Si ninguno ha terminado todavía
 * (enero, o el trimestre recién empezado), el mes en curso, marcado `abierto`. */
export function mesesCerrados(anio: number, periodo: number | null, hoy: string): MesPeriodo[] {
  const { desde, hasta } = periodo === null ? { desde: `${anio}-01-01`, hasta: `${anio}-12-31` } : rangoTrimestre(anio, periodo);
  const todos = meses(desde, hasta);
  const mesHoy = hoy.slice(0, 7);
  const cerrados = todos.filter((m) => m < mesHoy);
  if (cerrados.length) return cerrados.map((mes) => ({ mes, abierto: false }));
  return todos.includes(mesHoy) ? [{ mes: mesHoy, abierto: true }] : [];
}

export interface BolsilloMes {
  mes: string;
  facturado: number;
  gastos: number;
  cuota: number;
  irpf: number;
  teQueda: number;
}

/** Dinero real de un mes: lo que entra menos lo que sale de la cuenta (gastos, cuota e IRPF a
 * cuenta del 20 % del beneficio del mes). Puede salir negativo. Con `prev` (lib/prevision.ts), un
 * mes sin facturas o gastos reales usa sus supuestos (una factura o un gasto previstos: el mismo
 * ajuste de vivienda que con datos reales) y el IRPF se calcula con `prev.datos`. Sin `prev`,
 * exactamente igual que antes. */
export function bolsilloMes(libro: Libro, mes: string, prev?: Prevision): BolsilloMes {
  const datos = prev ? prev.datos : libro.datos;
  const facturado = round2(datos.facturas.filter((f) => f.fecha.startsWith(mes)).reduce((s, f) => s + f.base, 0));

  const afectacion = datos.afectacionVivienda / 100;
  const gastos = round2(
    datos.gastos
      .filter((g) => g.fecha.startsWith(mes))
      .reduce((s, g) => s + (g.uso === "vivienda" ? round2(g.base * afectacion) : g.base), 0),
  );

  const cuota = datos.cuotaMes(mes);

  const finMes = diaFin(mes);
  const actual = pyg(datos, finMes);
  // pyg es anual: en enero no hay nada que restar (el acumulado anterior es 0), igual que hacía
  // seriesMensuales. Pedirle a pyg el 31/12 del año anterior daría el rendimiento de OTRO año (con
  // la cuota y la amortización de este, pero sin sus facturas), no un "mes cero".
  const rendimientoAnterior = mes.endsWith("-01") ? 0 : pyg(datos, sumarDias(`${mes}-01`, -1)).rendimientoNeto;
  const irpf = round2(Math.max(0, 0.2 * round2(actual.rendimientoNeto - rendimientoAnterior)));

  return { mes, facturado, gastos, cuota, irpf, teQueda: round2(facturado - gastos - cuota - irpf) };
}

export interface Bolsillo {
  facturado: number;
  gastos: number;
  cuota: number;
  irpf: number;
  teQueda: number;
  /** teQueda entre el número de meses del periodo. */
  alMes: number;
  meses: MesPeriodo[];
}

/** Suma los `bolsilloMes` de un periodo. */
export function bolsillo(libro: Libro, periodo: MesPeriodo[]): Bolsillo {
  const porMes = periodo.map((m) => bolsilloMes(libro, m.mes));
  const suma = (f: (b: BolsilloMes) => number) => round2(porMes.reduce((s, b) => s + f(b), 0));
  const facturado = suma((b) => b.facturado);
  const gastos = suma((b) => b.gastos);
  const cuota = suma((b) => b.cuota);
  const irpf = suma((b) => b.irpf);
  const teQueda = round2(facturado - gastos - cuota - irpf);
  return { facturado, gastos, cuota, irpf, teQueda, alMes: round2(teQueda / Math.max(1, periodo.length)), meses: periodo };
}

export interface Reparto100 {
  paraTi: number;
  autonomo: number;
  irpf: number;
  gastos: number;
}

/** Reparte un total en euros enteros que suman 100, por el método del resto mayor. */
function repartoRestoMayor(pesos: number[]): number[] {
  const total = pesos.reduce((s, p) => s + Math.max(0, p), 0) || 1;
  const exactos = pesos.map((p) => (Math.max(0, p) / total) * 100);
  const enteros = exactos.map(Math.floor);
  const resto = 100 - enteros.reduce((s, n) => s + n, 0);
  const orden = exactos
    .map((e, i) => ({ i, frac: e - Math.floor(e) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < resto && k < orden.length; k++) enteros[orden[k].i]++;
  return enteros;
}

/** «De cada 100 € que facturas»: para ti, autónomo, IRPF y gastos, en euros enteros que suman 100.
 * Si `teQueda` no es positivo, no hay nada «para ti»: el 100 se reparte entre los otros tres. */
export function reparto100(b: Bolsillo): Reparto100 {
  if (b.teQueda <= 0) {
    const [autonomo, irpf, gastos] = repartoRestoMayor([b.cuota, b.irpf, b.gastos]);
    return { paraTi: 0, autonomo, irpf, gastos };
  }
  const [paraTi, autonomo, irpf, gastos] = repartoRestoMayor([b.teQueda, b.cuota, b.irpf, b.gastos]);
  return { paraTi, autonomo, irpf, gastos };
}

/** Facturación mensual aproximada para llegar a `objetivo` € limpios al mes: ignora que la
 * amortización y el 5 % de difícil justificación bajan algo el IRPF (se queda del lado prudente). */
export function facturacionParaObjetivo(b: Bolsillo, objetivo: number): number {
  const n = Math.max(1, b.meses.length);
  const bruto = objetivo / 0.8 + (b.gastos + b.cuota) / n;
  return Math.round(bruto / 10) * 10;
}

/** «Te queda» al mes si facturas `deltaFacturacionMensual` € más al mes, con la misma
 * aproximación que `facturacionParaObjetivo` (IRPF al 20 % del beneficio, gastos y cuota
 * iguales): el 80 % del delta queda libre (lo demás es el 20 % de IRPF a cuenta). */
export function escenarioObjetivo(b: Bolsillo, deltaFacturacionMensual: number): number {
  return round2(b.alMes + 0.8 * deltaFacturacionMensual);
}

export interface IndicadorNegocio {
  clave: "objetivo" | "ritmo" | "dependencia" | "gastos" | "impuestos";
  estado: "bien" | "atencion" | "riesgo" | "info";
  titulo: string;
  detalle?: string;
  enlace?: { texto: string; href: string };
}

function joinEs(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

/** Indicadores de salud del negocio para Inicio, ordenados de más a menos urgente: riesgo,
 * atención, info y bien. */
export function saludNegocio(opts: {
  libro: Libro;
  bolsillo: Bolsillo;
  objetivo: number | null;
  comparativa: ComparativaAnual | null;
  dependencia: Dependencia | null;
  hoy: string;
}): IndicadorNegocio[] {
  const { libro, bolsillo: b, objetivo, comparativa, dependencia: dep, hoy } = opts;
  const out: IndicadorNegocio[] = [];

  if (objetivo === null) {
    out.push({ clave: "objetivo", estado: "info", titulo: "Ponte un objetivo", detalle: "Dile al bot: /ajustes objetivo: 3000" });
  } else if (b.alMes < objetivo) {
    const facturacionNecesaria = facturacionParaObjetivo(b, objetivo);
    const facturadoAlMes = round2(b.facturado / Math.max(1, b.meses.length));
    out.push({
      clave: "objetivo",
      estado: "atencion",
      titulo: `Te faltan ${eurosSinCentimos(round2(objetivo - b.alMes))} al mes para tu objetivo`,
      detalle: `Para quedarte ${eurosSinCentimos(objetivo)} limpios, tendrías que facturar ≈ ${eurosSinCentimos(facturacionNecesaria)} al mes. Hoy facturas ${eurosSinCentimos(facturadoAlMes)}.`,
      enlace: { texto: "Ver ventas", href: "/ventas" },
    });
  } else {
    out.push({ clave: "objetivo", estado: "bien", titulo: "Llegas a tu objetivo" });
  }

  if (comparativa && comparativa.pctFrenteAnterior !== null) {
    const p = comparativa.pctFrenteAnterior;
    const estado = p >= 0 ? "bien" : p < -10 ? "riesgo" : "atencion";
    const anioActualC = Math.max(...comparativa.anios.map((a) => a.anio));
    const actual = comparativa.anios.find((a) => a.anio === anioActualC)!;
    const anteriores = comparativa.anios.filter((a) => a.anio !== anioActualC).sort((a, b2) => b2.anio - a.anio);
    const desdeMes = nombreMes(`${anioActualC}-01-01`);
    const hastaMes = nombreMes(rangoTrimestre(anioActualC, comparativa.tCerrado).hasta);
    out.push({
      clave: "ritmo",
      estado,
      titulo: `Facturas un ${pct(Math.abs(p))} ${p >= 0 ? "más" : "menos"} que en ${anteriores[0]?.anio}`,
      detalle: `De ${desdeMes} a ${hastaMes}: ${eurosSinCentimos(actual.valor)}, frente a ${joinEs(anteriores.map((a) => `${eurosSinCentimos(a.valor)} en ${a.anio}`))}.`,
      enlace: { texto: "Ver la comparativa", href: "/ventas" },
    });
  }

  if (dep) {
    out.push({
      clave: "dependencia",
      estado: dep.riesgo ? "riesgo" : "bien",
      titulo: `${nombreCorto(dep.cliente)} es el ${pct(Math.round(dep.pct * 100))} de lo que facturas`,
      detalle: "Si se va, te quedas casi sin ingresos. A partir del 70 % lo marcamos como riesgo.",
      enlace: { texto: "Ver clientes", href: "/ventas" },
    });
  }

  const gastosSobreFacturado = b.facturado > 0 ? b.gastos / b.facturado : 0;
  out.push({
    clave: "gastos",
    estado: gastosSobreFacturado <= 0.2 ? "bien" : "atencion",
    titulo: `Gastos: ${pct(Math.round(gastosSobreFacturado * 100))} de lo facturado`,
  });

  const faltan: string[] = [];
  for (let t = 1; t <= 4; t++) {
    if (plazoTrimestral(libro.anio, t).fin >= hoy) continue;
    for (const modelo of ["303", "130"]) {
      if (!libro.presentaciones.some((p) => p.modelo === modelo && p.trimestre === t)) faltan.push(`${modelo} del ${t}T`);
    }
  }
  out.push({
    clave: "impuestos",
    estado: faltan.length === 0 ? "bien" : "riesgo",
    titulo: faltan.length === 0 ? "Impuestos presentados al día" : `Falta presentar ${joinEs(faltan)}`,
    enlace: faltan.length ? { texto: "Ver impuestos", href: "/impuestos" } : undefined,
  });

  const orden = { riesgo: 0, atencion: 1, info: 2, bien: 3 } as const;
  return out.sort((a, b2) => orden[a.estado] - orden[b2.estado]);
}
