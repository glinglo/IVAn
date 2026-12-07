// El mensaje que ve Jose cuando pregunta cómo va o cómo queda un trimestre: lenguaje llano, sin
// jerga ni casillas (eso solo si lo pide), con el euro ya calculado por lib/calculo.ts y lib/libro.ts.
// Función pura: recibe las cifras ya calculadas y devuelve el texto. Sin negrita (**): en Telegram
// la pone el agente si quiere remarcar algo, pero este mensaje se manda tal cual.

import { diasEntre, euros, fechaCorta, fechaLarga } from "./fiscal";
import { resultado130Mostrado } from "./impuestos";

export interface PresentadoInfo {
  /** YYYY-MM-DD */
  fecha: string;
  importe: number;
}

export interface DatosTextoTrimestre303 {
  c71: number;
  /** true si, cuando [71] sea negativo, se pide la devolución en vez de compensar (solo tiene
   * sentido en el 4T, con ajustes.iva_ultimo_periodo = "devolver"). */
  devolucion: boolean;
  /** El saldo de IVA que un 303 ya presentado no arrastró y que se recupera en este trimestre
   * (ivaSaldoRecuperadoDe), con el trimestre del que viene. */
  saldoRecuperado?: { importe: number; trimestreOrigen: number };
  presentado?: PresentadoInfo;
}

export interface DatosTextoTrimestre130 {
  /** El [07] sin limitar a 0 (puede ser negativo: se ha adelantado de más). */
  c07: number;
  /** Lo que los 130 de los trimestres anteriores (presentados de verdad, o calculados si no hay
   * más remedio) suman por encima de lo que IVAn calcularía sin usar esos pagos reales. */
  adelantadoAnteriores?: { importe: number; rango: string };
  presentado?: PresentadoInfo;
}

export interface DatosTextoTrimestre349 {
  tieneLineas: boolean;
  presentado?: Pick<PresentadoInfo, "fecha">;
}

export interface DatosTextoTrimestre390 {
  presentado?: Pick<PresentadoInfo, "fecha">;
}

export interface DatosTextoTrimestrePlazo {
  apertura: string;
  fin: string;
  finDomiciliacion: string;
}

export interface DatosTextoTrimestrePrevision {
  /** Resultado del 303 (c71) a fin de trimestre. Sin definir si la diferencia con lo de hoy no
   * pasa de 5 €: entonces no se añade la línea de ese modelo. */
  m303?: number;
  /** Resultado del 130 (c07) a fin de trimestre. Mismo criterio que `m303`. */
  m130?: number;
  /** Lo que supone la previsión, ya en una frase («factura de diciembre a Zapflow (3.060,00 €)
   * y 2 suscripciones (≈ 45,00 €)»): ver `resumenSupuestos` en lib/prevision.ts. */
  resumen: string;
}

export interface DatosTextoTrimestreRenta {
  anio: number;
  /** cuotaTotal − pagosACuenta de `estimarRenta` (lib/renta.ts): positivo = a pagar en junio. */
  resultado: number;
  /** max(0, resultado): lo que conviene ir apartando. */
  apartar: number;
}

export interface DatosTextoTrimestre {
  anio: number;
  t: number;
  /** El trimestre que se pregunta es el que está en curso hoy (si no, ya está cerrado). */
  enCurso: boolean;
  /** YYYY-MM-DD de hoy, para el plazo. */
  hoy: string;
  m303: DatosTextoTrimestre303;
  m130: DatosTextoTrimestre130;
  m349: DatosTextoTrimestre349;
  /** Solo en el 4T: resumen anual de IVA. */
  m390?: DatosTextoTrimestre390;
  plazo: DatosTextoTrimestrePlazo;
  /** Previsión a fin de trimestre (lib/prevision.ts), solo si el trimestre está en curso y al
   * menos uno de los dos modelos cambia más de 5 €. */
  prevision?: DatosTextoTrimestrePrevision;
  /** La Renta estimada del año (lib/renta.ts). */
  renta?: DatosTextoTrimestreRenta;
}

function pagoOCobro(importe: number): string {
  if (importe > 0) return `pagaste ${euros(importe)}`;
  if (importe < 0) return `te devuelven ${euros(-importe)}`;
  return "sin pago";
}

/** Lo mismo que `pagoOCobro`, pero para el 303: un resultado negativo solo es «te devuelven» si
 * se pidió la devolución (`devolucion`); si no, queda a compensar (nunca se devuelve de oficio). */
function pagoOCobro303(importe: number, devolucion: boolean): string {
  if (importe > 0) return `pagaste ${euros(importe)}`;
  if (importe < 0) return devolucion ? `te devuelven ${euros(-importe)}` : `a compensar ${euros(-importe)}`;
  return "sin pago";
}

/** «pagas X» / «te devuelven X» / «a compensar X» / «sin pago», en presente: las mismas palabras
 * de `linea303`, para reutilizar en la línea de previsión (`aproximado`: con «≈» delante del
 * importe). Un resultado negativo solo es «te devuelven» si se pidió la devolución. */
export function fraseResultado303(c71: number, devolucion: boolean, aproximado = false): string {
  const marca = aproximado ? "≈ " : "";
  if (c71 > 0) return `pagas ${marca}${euros(c71)}`;
  if (c71 < 0) return devolucion ? `te devuelven ${marca}${euros(-c71)}` : `a compensar ${marca}${euros(-c71)}`;
  return "sin pago";
}

function linea303(m: DatosTextoTrimestre303): string {
  if (m.presentado) return `303 (IVA): presentado el ${fechaCorta(m.presentado.fecha)}: ${pagoOCobro303(m.presentado.importe, m.devolucion)}`;
  const emoji = m.c71 > 0 ? "🔴" : m.c71 < 0 && m.devolucion ? "🟢" : m.c71 < 0 ? "🟡" : "⚪";
  let linea = `${emoji} 303 (IVA): ${fraseResultado303(m.c71, m.devolucion)}`;
  if (m.c71 < 0 && !m.devolucion) linea += " (se descuenta en el siguiente)";
  if (m.saldoRecuperado && m.saldoRecuperado.importe > 0) {
    linea += ` (incluye ${euros(m.saldoRecuperado.importe)} del ${m.saldoRecuperado.trimestreOrigen}T)`;
  }
  return linea;
}

/** «pagas X» / «sin pago», en presente: las mismas palabras de `linea130`, con el importe de
 * `resultado130Mostrado` (nunca negativo). Para reutilizar en la línea de previsión. */
export function fraseResultado130(c07: number, aproximado = false): string {
  const mostrado = resultado130Mostrado(c07);
  return mostrado.aIngresar > 0 ? `pagas ${aproximado ? "≈ " : ""}${euros(mostrado.aIngresar)}` : "sin pago";
}

function linea130(m: DatosTextoTrimestre130): string {
  if (m.presentado) return `130 (IRPF): presentado el ${fechaCorta(m.presentado.fecha)}: ${pagoOCobro(m.presentado.importe)}`;
  const mostrado = resultado130Mostrado(m.c07);
  const emoji = mostrado.aIngresar > 0 ? "🔴" : "⚪";
  let linea = `${emoji} 130 (IRPF): ${fraseResultado130(m.c07)}`;
  if (mostrado.adelantadoDeMas !== null) {
    linea += ` (adelantaste ${euros(mostrado.adelantadoDeMas)} de más: se recupera en la Renta)`;
  } else if (m.adelantadoAnteriores) {
    linea += ` (en ${m.adelantadoAnteriores.rango} adelantaste ${euros(m.adelantadoAnteriores.importe)} de más; se descuentan aquí)`;
  }
  return linea;
}

function linea349(m: DatosTextoTrimestre349): string | null {
  if (m.presentado) return `349: presentado el ${fechaCorta(m.presentado.fecha)}`;
  return m.tieneLineas ? "⚪ 349: informativo, sin pago" : null;
}

function linea390(m: DatosTextoTrimestre390): string {
  if (m.presentado) return `390: presentado el ${fechaCorta(m.presentado.fecha)}`;
  return "⚪ 390: resumen del año, sin pago";
}

/** «Renta {año} (estimada): te devuelven ≈ X €» o «… ≈ X € a pagar en junio → aparta ≈ X €». */
/** «Quedan N días.» si el plazo ya está abierto hoy, o «Se presenta del X al Y.» si no, con la
 * domiciliación si queda algo por presentar que se vaya a pagar. El mismo texto para el bot
 * (`textoTrimestre`) y para la vista del trimestre (lib/vistas.ts), para que no se contradigan. */
export function frasePlazo(hoy: string, plazo: DatosTextoTrimestrePlazo, algoAPagar: boolean): string {
  const abierto = hoy >= plazo.apertura && hoy <= plazo.fin;
  let linea = abierto ? `Quedan ${diasEntre(hoy, plazo.fin)} días.` : `Se presenta del ${fechaLarga(plazo.apertura)} al ${fechaLarga(plazo.fin)}.`;
  if (algoAPagar) linea += ` Domiciliación hasta el ${fechaCorta(plazo.finDomiciliacion)}.`;
  return linea;
}

export function lineaRenta(r: DatosTextoTrimestreRenta): string {
  if (r.resultado <= 0) return `Renta ${r.anio} (estimada): te devuelven ≈ ${euros(-r.resultado)}`;
  return `Renta ${r.anio} (estimada): ≈ ${euros(r.resultado)} a pagar en junio → aparta ≈ ${euros(r.apartar)}`;
}

export function textoTrimestre(r: DatosTextoTrimestre): string {
  const lineas: string[] = [`${r.t}T de ${r.anio}${r.enCurso ? " · hasta hoy" : ""}`];
  lineas.push(linea303(r.m303));
  if (r.prevision?.m303 !== undefined) lineas.push(`   → a fin de trimestre, ${fraseResultado303(r.prevision.m303, r.m303.devolucion, true)}`);
  lineas.push(linea130(r.m130));
  if (r.prevision?.m130 !== undefined) lineas.push(`   → a fin de trimestre, ${fraseResultado130(r.prevision.m130, true)}`);
  const l349 = linea349(r.m349);
  if (l349) lineas.push(l349);
  if (r.m390) lineas.push(linea390(r.m390));
  if (r.prevision) lineas.push(`Previsión: supone ${r.prevision.resumen}.`);
  if (r.renta) lineas.push(lineaRenta(r.renta));

  const todoPresentado =
    !!r.m303.presentado &&
    !!r.m130.presentado &&
    (!r.m349.tieneLineas || !!r.m349.presentado) &&
    (!r.m390 || !!r.m390.presentado);

  if (!todoPresentado) {
    const algoAPagar =
      (!r.m303.presentado && r.m303.c71 > 0) || (!r.m130.presentado && resultado130Mostrado(r.m130.c07).aIngresar > 0);
    lineas.push(frasePlazo(r.hoy, r.plazo, algoAPagar));
  }

  lineas.push("¿Quieres el detalle con las casillas?");
  return lineas.join("\n");
}
