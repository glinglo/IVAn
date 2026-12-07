// Vistas que crea el bot al responder una pregunta de Jose: una página del panel montada para esa
// pregunta (trimestre, previsión del año u objetivo), con un catálogo pequeño de bloques. Se guarda
// la pregunta y sus parámetros (tabla `vistas`, migración 015), no las cifras: se recalculan cada
// vez que se abre. Las frases de impuestos salen de los mismos textos que usa el bot
// (lib/textoBot.ts, lib/impuestos.ts), para que la vista y el texto del bot nunca se contradigan.

import { db } from "./db";
import { meses } from "./calculo";
import { euros, eurosSinCentimos, nombreMes, pct, plazoTrimestral, rangoTrimestre, round2, trimestreDe } from "./fiscal";
import { resultado130Mostrado } from "./impuestos";
import { bolsillo, bolsilloMes, escenarioObjetivo, facturacionParaObjetivo, mesesCerrados } from "./negocio";
import { prevision, type Prevision } from "./prevision";
import { rentaDelAnio } from "./renta";
import { frasePlazo, fraseResultado130, fraseResultado303, lineaRenta } from "./textoBot";
import { trimestreCompleto } from "./trimestre";
import { nombreCorto } from "./texto";
import { cargarHistoricoIngresos, cargarLibro, dependencia, ivaSaldoRecuperadoDe, type HistoricoIngreso, type Libro } from "./libro";

// ---------- Catálogo de bloques (contrato con el panel: components/vistas/*) ----------

export type TipoVista = "trimestre" | "prevision" | "objetivo";

export interface ParamsVista {
  id: string;
  tipo: TipoVista;
  anio: number;
  trimestre: number | null;
  pregunta: string | null;
  creada: string;
}

export type Bloque =
  | {
      tipo: "cifra";
      titulo: string;
      valor: number;
      unidad?: "al mes";
      aprox?: boolean;
      nota?: string;
      comparaciones?: { texto: string; pct: number | null }[];
      /** El `Meter` del objetivo, pegado a esta cifra (en vez de un bloque `progreso` suelto). */
      progreso?: { actual: number; objetivo: number };
    }
  | { tipo: "barrasMes"; titulo: string; meses: { mes: string; estimado?: boolean; abierto?: boolean; porCliente: { cliente: string; base: number }[] }[]; notas?: string[] }
  | { tipo: "desglose"; titulo: string; lineas: LineaDesglose[]; total: { texto: string; valor: number } }
  | { tipo: "aviso"; tono: "atencion" | "info" | "bien"; texto: string }
  | { tipo: "impuestos"; titulo: string; filas: FilaImpuesto[]; nota?: string; plazo?: string }
  | { tipo: "anioAnio"; anios: { anio: number; valor: number; estimado?: boolean }[]; nota?: string }
  | { tipo: "escenarios"; filas: Escenario[]; nota: string; clientePrincipal?: string };

export interface LineaDesglose {
  texto: string;
  /** Con signo: positivo lo que entra, negativo lo que sale. */
  valor: number;
  origen: { texto: string; valor: number; href?: string }[];
}

export interface FilaImpuesto {
  modelo: "303" | "130" | "349";
  casilla: string;
  importe: number;
  estado: "presentado" | "calculado" | "previsto";
  frase: string;
  fecha?: string;
}

export interface Escenario {
  texto: string;
  teQuedaAlMes: number;
  pctObjetivo: number;
  dependenciaPct: number | null;
  llega: boolean;
  destacado?: boolean;
}

export interface VistaCompuesta {
  titulo: string;
  frase: string;
  periodo: string;
  /** Lo que se ve sin tocar nada: la respuesta (frase y una o dos cifras clave). */
  arriba: Bloque[];
  /** El resto, detrás de pestañas; vacío si la vista no tiene (p. ej. «objetivo»). */
  pestanas: { id: string; titulo: string; bloques: Bloque[] }[];
  datos: Record<string, number | string | null>;
}

// ---------- Contexto común (lo que cargan las tres vistas) ----------

export interface CtxVista {
  anio: number;
  hoy: string;
  libro: Libro;
  /** El libro del año anterior (para comparar y, en el 1T, para el trimestre anterior). `null`
   * si no se pudo cargar (p. ej. aún no existen datos de antes). */
  libroAnterior: Libro | null;
  historico: HistoricoIngreso[];
}

export async function cargarCtxVista(anio: number, hoy: string): Promise<CtxVista> {
  const [libro, libroAnterior, historico] = await Promise.all([
    cargarLibro(anio),
    cargarLibro(anio - 1).catch(() => null),
    cargarHistoricoIngresos(),
  ]);
  return { anio, hoy, libro, libroAnterior, historico };
}

// ---------- Guardar y cargar la vista (tabla `vistas`) ----------

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function crearVista(p: Omit<ParamsVista, "id" | "creada">): Promise<string> {
  const { data, error } = await db()
    .from("vistas")
    .insert({ tipo: p.tipo, anio: p.anio, trimestre: p.trimestre, pregunta: p.pregunta })
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function cargarVista(id: string): Promise<ParamsVista | null> {
  if (!RE_UUID.test(id)) return null;
  const { data, error } = await db().from("vistas").select("id, tipo, anio, trimestre, pregunta, created_at").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return { id: data.id as string, tipo: data.tipo as TipoVista, anio: data.anio as number, trimestre: data.trimestre as number | null, pregunta: data.pregunta as string | null, creada: data.created_at as string };
}

// ---------- Utilidades compartidas ----------

export function tituloTrimestre(anio: number, t: number): string {
  return `Tu ${t}T de ${anio}`;
}

// Como b.gastos, b.cuota, etc. pueden ser 0, "-n" daría -0 (JSON.stringify lo deja en 0 y rompe la
// igualdad con el objeto original en las pruebas); con esto el signo nunca se pierde donde importa.
function neg(n: number): number {
  return n === 0 ? 0 : -n;
}

function periodoDeRango(desde: string, hasta: string): string {
  return `${nombreMes(desde)}–${nombreMes(hasta)}`;
}

/** «un 15 % más» / «un 15 % menos». */
function fraseVariacion(p: number): string {
  return `un ${Math.abs(p)} % ${p >= 0 ? "más" : "menos"}`;
}

function pctVariacion(actual: number, anterior: number): number | null {
  return anterior > 0 ? Math.round(((actual - anterior) / anterior) * 100) : null;
}

function medianaDe(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : round2((s[mid - 1] + s[mid]) / 2);
}

function hrefArchivo(path: string | null): string | undefined {
  return path ? `/api/archivo?path=${encodeURIComponent(path)}` : undefined;
}

/** Facturado base de un cliente en un trimestre dado (un año concreto), a partir de las facturas
 * de un `Libro`. */
function facturadoClienteTrimestre(libro: Libro, cliente: string, t: number): number {
  return round2(libro.facturas.filter((f) => f.cliente === cliente && trimestreDe(f.fecha).t === t).reduce((s, f) => s + f.base, 0));
}

/** Facturado total de un trimestre (un año concreto) a partir de las facturas de un `Libro`. */
function facturadoTrimestre(libro: Libro, t: number): number {
  return round2(libro.facturas.filter((f) => trimestreDe(f.fecha).t === t).reduce((s, f) => s + f.base, 0));
}

/** El [19] del 130 del trimestre `t` de `anio`, acumulado hasta ese trimestre, a partir del
 * histórico (`cargarHistoricoIngresos`): el del propio trimestre menos el del anterior. `null` si
 * falta el dato de `t` o, cuando `t > 1`, el del trimestre anterior (sin él no se puede aislar el
 * trimestre: tratarlo como 0 inflaría el valor). */
function valorTrimestreHistorico(historico: HistoricoIngreso[], anio: number, t: number): number | null {
  const hAct = historico.find((h) => h.anio === anio && h.trimestre === t);
  if (!hAct) return null;
  if (t === 1) return hAct.ingresos_acumulados;
  const hAnt = historico.find((h) => h.anio === anio && h.trimestre === t - 1);
  return hAnt ? round2(hAct.ingresos_acumulados - hAnt.ingresos_acumulados) : null;
}

/** Facturado de un trimestre de `anio`: del `libro` si tiene facturas de ese año y trimestre, o si
 * no del histórico. `null` si no hay ningún dato (ni facturas ni histórico que lo permita aislar). */
function valorTrimestreDeAnio(libro: Libro | null, historico: HistoricoIngreso[], anio: number, t: number): number | null {
  if (libro && libro.anio === anio && libro.facturas.some((f) => trimestreDe(f.fecha).t === t)) return facturadoTrimestre(libro, t);
  return valorTrimestreHistorico(historico, anio, t);
}

/** El [71]/[19] de 303 y 130 de un `TrimestreCompleto` en forma de `FilaImpuesto`, con la misma
 * frase («pagas», «te devuelven», «a compensar») que usa `resumen` (lib/textoBot.ts). */
function filasImpuestosTrimestre(libro: Libro, tc: ReturnType<typeof trimestreCompleto>): FilaImpuesto[] {
  const { anio, t, m303, m130, m349, presentado, prevision: prev } = tc;
  const devolucion = t === 4 && libro.ajustes.iva_ultimo_periodo === "devolver";
  const p303 = libro.presentaciones.find((x) => x.modelo === "303" && x.anio === anio && x.trimestre === t);
  const p130 = libro.presentaciones.find((x) => x.modelo === "130" && x.anio === anio && x.trimestre === t);
  const p349 = libro.presentaciones.find((x) => x.modelo === "349" && x.anio === anio && x.trimestre === t);

  const filas: FilaImpuesto[] = [];

  if (presentado("303") && p303?.fecha) {
    const importe = p303.importe ?? m303.c71;
    filas.push({ modelo: "303", casilla: "71", importe, estado: "presentado", frase: fraseResultado303(importe, devolucion), fecha: p303.fecha });
  } else if (prev) {
    filas.push({ modelo: "303", casilla: "71", importe: prev.m303, estado: "previsto", frase: fraseResultado303(prev.m303, devolucion, true) });
  } else {
    filas.push({ modelo: "303", casilla: "71", importe: m303.c71, estado: "calculado", frase: fraseResultado303(m303.c71, devolucion) });
  }

  if (presentado("130") && p130?.fecha) {
    const importe = p130.importe ?? resultado130Mostrado(m130.c07).aIngresar;
    filas.push({ modelo: "130", casilla: "19", importe, estado: "presentado", frase: fraseResultado130(importe), fecha: p130.fecha });
  } else if (prev) {
    filas.push({ modelo: "130", casilla: "19", importe: prev.m130AIngresar, estado: "previsto", frase: fraseResultado130(prev.m130, true) });
  } else {
    const aIngresar = resultado130Mostrado(m130.c07).aIngresar;
    filas.push({ modelo: "130", casilla: "19", importe: aIngresar, estado: "calculado", frase: fraseResultado130(m130.c07) });
  }

  if (presentado("349") && p349?.fecha) {
    filas.push({ modelo: "349", casilla: "349", importe: p349.importe ?? 0, estado: "presentado", frase: "Presentado", fecha: p349.fecha });
  } else if (m349.length > 0) {
    filas.push({ modelo: "349", casilla: "349", importe: round2(m349.reduce((s, l) => s + l.base, 0)), estado: "calculado", frase: "Informativo, sin pago" });
  }

  return filas;
}

/** Nota del cierre del 4T (saldo de IVA no arrastrado y devolución): el mismo texto que usa
 * `resumen` (lib/agente.ts), solo si el 303 del 4T no está presentado todavía. */
function notaCierre4T(libro: Libro, anio: number, t: number, m303c71: number, presentado303: boolean): string | undefined {
  if (t !== 4 || presentado303) return undefined;
  const partes: string[] = [];
  const saldo = ivaSaldoRecuperadoDe(libro.ajustes, anio);
  if (saldo > 0) partes.push(`Incluye ${euros(saldo)} de IVA que no se arrastraron en el 303 del 2T (acordado con la gestoría el 29/11/2026).`);
  if (libro.ajustes.iva_ultimo_periodo === "devolver" && m303c71 < 0) {
    partes.push(`Resultado a devolver: ${euros(-m303c71)} a tu IBAN. Hacienda puede pedir justificarlo.`);
  }
  return partes.length ? partes.join(" ") : undefined;
}

// ---------- Vista «trimestre» ----------

export function vistaTrimestre(ctx: CtxVista, anio: number, t: number): VistaCompuesta {
  const libro = ctx.anio === anio ? ctx.libro : ctx.libroAnterior && ctx.libroAnterior.anio === anio ? ctx.libroAnterior : ctx.libro;
  const tc = trimestreCompleto(libro, anio, t, ctx.hoy);
  const { desde, hasta } = rangoTrimestre(anio, t);

  const valorActual = facturadoTrimestre(libro, t);

  // Trimestre anterior: el 4T del año anterior si es el 1T (del libro de ese año si tiene
  // facturas, si no del histórico, igual que el mismo trimestre del año anterior más abajo), si
  // no el trimestre anterior del mismo año (el libro del año en curso siempre está completo, así
  // que ahí un 0 € es un dato real, nunca "falta el dato").
  const tieneAnteriorReal =
    t === 1 ? !!ctx.libroAnterior && ctx.libroAnterior.anio === anio - 1 && ctx.libroAnterior.facturas.some((f) => trimestreDe(f.fecha).t === 4) : true;
  const valorAnterior = t === 1 ? valorTrimestreDeAnio(ctx.libroAnterior, ctx.historico, anio - 1, 4) : facturadoTrimestre(libro, t - 1);
  const pctAnterior = valorAnterior !== null ? pctVariacion(valorActual, valorAnterior) : null;
  const nombreAnterior = t === 1 ? `4T ${anio - 1}` : `${t - 1}T`;

  // Mismo trimestre del año anterior: del libro de ese año si tiene facturas, si no del histórico
  // (acumulado del 130 del tT menos el del (t-1)T; sin ese dato no se puede aislar el trimestre).
  const valorMismoTrimestreAnioAnterior = valorTrimestreDeAnio(ctx.libroAnterior, ctx.historico, anio - 1, t);
  const pctAnioAnterior = valorMismoTrimestreAnioAnterior !== null ? pctVariacion(valorActual, valorMismoTrimestreAnioAnterior) : null;

  // Sin dato de un periodo, ni la frase ni las comparaciones lo mencionan (nada de "un 0 % más").
  const partesFrase: string[] = [];
  if (pctAnterior !== null) partesFrase.push(`${fraseVariacion(pctAnterior)} que en el ${nombreAnterior}`);
  if (pctAnioAnterior !== null) partesFrase.push(`${fraseVariacion(pctAnioAnterior)} que en el ${t}T de ${anio - 1}`);
  const frase = `Facturaste ${eurosSinCentimos(valorActual)}${partesFrase.length ? `, ${partesFrase.join(" y ")}` : ""}.`;

  const comparaciones: { texto: string; pct: number | null }[] = [];
  if (pctAnterior !== null) comparaciones.push({ texto: `vs. ${nombreAnterior}`, pct: pctAnterior });
  if (pctAnioAnterior !== null) comparaciones.push({ texto: `vs. ${t}T ${anio - 1}`, pct: pctAnioAnterior });

  // Barras por mes, apiladas por cliente.
  const mesesTrimestre = meses(desde, hasta);
  const mesHoy = ctx.hoy.slice(0, 7);
  const barrasMes: Extract<Bloque, { tipo: "barrasMes" }>["meses"] = mesesTrimestre.map((mes) => {
    const porCliente = new Map<string, number>();
    for (const f of libro.facturas.filter((f) => f.fecha.startsWith(mes))) {
      porCliente.set(f.cliente, round2((porCliente.get(f.cliente) ?? 0) + f.base));
    }
    return { mes, abierto: tc.enCurso && mes === mesHoy ? true : undefined, porCliente: [...porCliente.entries()].map(([cliente, base]) => ({ cliente, base })) };
  });

  // Avisos: el cliente principal facturando muy por debajo de su mes normal, y la dependencia de
  // un cliente nuevo este trimestre.
  const avisos: Bloque[] = [];
  const dep = dependencia(libro);
  if (dep) {
    const porMesCliente = new Map<string, number>();
    for (const f of libro.facturas.filter((f) => f.cliente === dep.cliente)) {
      const mes = f.fecha.slice(0, 7);
      porMesCliente.set(mes, round2((porMesCliente.get(mes) ?? 0) + f.base));
    }
    const mediana = medianaDe([...porMesCliente.values()]);
    if (mediana > 0) {
      for (const mes of mesesTrimestre) {
        const valorMes = porMesCliente.get(mes);
        if (valorMes !== undefined && valorMes < mediana * 0.75) {
          const bajada = Math.round((1 - valorMes / mediana) * 100);
          avisos.push({
            tipo: "aviso",
            tono: "atencion",
            texto: `En ${nombreMes(`${mes}-01`)} ${nombreCorto(dep.cliente)} facturó ${eurosSinCentimos(valorMes)}, un ${bajada} % menos que un mes normal (${eurosSinCentimos(mediana)}).`,
          });
        }
      }
    }
  }
  const clientesTrimestre = new Set(libro.facturas.filter((f) => f.fecha >= desde && f.fecha <= hasta).map((f) => f.cliente));
  // Solo con datos reales del periodo anterior (no un agregado del histórico, que no dice nada por
  // cliente): si no los hay, no se puede saber si un cliente es nuevo este trimestre.
  const clientesAnterior = new Set(
    tieneAnteriorReal
      ? (t === 1 ? ctx.libroAnterior!.facturas.filter((f) => trimestreDe(f.fecha).t === 4) : libro.facturas.filter((f) => trimestreDe(f.fecha).t === t - 1)).map(
          (f) => f.cliente,
        )
      : [],
  );
  if (tieneAnteriorReal && valorAnterior !== null && valorAnterior > 0) {
    for (const cliente of clientesTrimestre) {
      if (clientesAnterior.has(cliente)) continue;
      const sinCliente = round2(valorActual - facturadoClienteTrimestre(libro, cliente, t));
      const pctSinCliente = pctVariacion(sinCliente, valorAnterior);
      if (pctSinCliente !== null && pctSinCliente < 0) {
        avisos.push({ tipo: "aviso", tono: "info", texto: `Sin ${nombreCorto(cliente)}, el trimestre habría bajado ${fraseVariacion(pctSinCliente)}.` });
      }
    }
  }

  // «Te quedó limpio»: los meses cerrados del trimestre (mesesCerrados ya deja solo el mes en
  // curso, marcado, si ninguno ha cerrado todavía, o solo los cerrados si alguno lo está: igual
  // que en Inicio).
  const periodoCerrado = mesesCerrados(anio, t, ctx.hoy);
  const b = bolsillo(libro, periodoCerrado);
  const afectacion = libro.datos.afectacionVivienda;
  const origenFacturas = libro.facturas.filter((f) => periodoCerrado.some((m) => f.fecha.startsWith(m.mes))).map((f) => ({
    texto: `${f.numero} · ${f.cliente}`,
    valor: f.base,
    href: hrefArchivo(f.pdf_path),
  }));
  const gastosPeriodo = libro.gastos.filter((g) => periodoCerrado.some((m) => g.fecha.startsWith(m.mes)));
  const origenGastos = gastosPeriodo.map((g) => ({
    texto: g.uso === "vivienda" ? `${g.proveedor ?? "Gasto"} (Casa ${pct(afectacion, 2)})` : (g.proveedor ?? "Gasto"),
    valor: neg(g.uso === "vivienda" ? round2(g.base * (afectacion / 100)) : g.base),
  }));
  const origenCuota = periodoCerrado.map((m) => ({ texto: nombreMes(`${m.mes}-01`), valor: neg(libro.datos.cuotaMes(m.mes)) }));
  const desglose: Bloque = {
    tipo: "desglose",
    titulo: "Te quedó limpio",
    lineas: [
      { texto: "Facturado", valor: b.facturado, origen: origenFacturas },
      { texto: "Gastos", valor: neg(b.gastos), origen: origenGastos },
      { texto: "Cuota de autónomo", valor: neg(b.cuota), origen: origenCuota },
      { texto: "IRPF a cuenta", valor: neg(b.irpf), origen: [{ texto: "20 % del beneficio de cada mes", valor: neg(b.irpf), href: "/detalle/como-se-calcula" }] },
    ],
    total: { texto: `≈ ${euros(b.alMes)} al mes`, valor: b.teQueda },
  };

  const filasImpuestos = filasImpuestosTrimestre(libro, tc);
  // Si hay previsión a fin de trimestre, la nota del 303 (p. ej. "a devolver") habla de ese mismo
  // importe previsto, el de la fila que se ve: no del calculado solo con lo que hay hasta hoy.
  const m303ParaNota = tc.prevision ? tc.prevision.m303 : tc.m303.c71;
  const nota = notaCierre4T(libro, anio, t, m303ParaNota, tc.presentado("303"));
  // En curso: previsto a fin de trimestre, el plazo abre al cerrarlo. Ya cerrado y sin presentar:
  // el plazo real (el mismo texto que usa el bot). Presentado: no hace falta decir nada del plazo.
  const algoAPagarTrimestre =
    (!tc.presentado("303") && tc.m303.c71 > 0) || (!tc.presentado("130") && resultado130Mostrado(tc.m130.c07).aIngresar > 0);
  const plazo = tc.enCurso
    ? "Hasta fin de trimestre, previsto; el plazo abre al cerrarlo."
    : !tc.presentado("303")
      ? frasePlazo(ctx.hoy, plazoTrimestral(anio, t), algoAPagarTrimestre)
      : undefined;
  const impuestos: Bloque = { tipo: "impuestos", titulo: "Impuestos del trimestre", filas: filasImpuestos, ...(nota ? { nota } : {}), ...(plazo ? { plazo } : {}) };

  const renta = rentaDelAnio(libro, ctx.hoy);

  // Arriba, como mucho un aviso: el primero de tono "atencion" (si lo hay). El resto (otros de
  // "atencion" y todos los de "info", como el de "Sin Volta…") se convierten en notas de texto
  // bajo la barra de meses, en vez de bloques `aviso` aparte.
  const avisoArriba = avisos.find((a) => a.tipo === "aviso" && a.tono === "atencion") as Extract<Bloque, { tipo: "aviso" }> | undefined;
  const notasMeses = avisos.filter((a) => a !== avisoArriba).map((a) => (a as Extract<Bloque, { tipo: "aviso" }>).texto);

  return {
    titulo: tituloTrimestre(anio, t),
    frase,
    periodo: periodoDeRango(desde, hasta),
    arriba: [
      { tipo: "cifra", titulo: "Facturado", valor: valorActual, aprox: tc.enCurso, comparaciones },
      ...(avisoArriba ? [avisoArriba] : []),
    ],
    pestanas: [
      {
        id: "meses",
        titulo: "Meses",
        bloques: [{ tipo: "barrasMes", titulo: "Por mes y cliente", meses: barrasMes, ...(notasMeses.length ? { notas: notasMeses } : {}) }],
      },
      { id: "limpio", titulo: "Limpio", bloques: [desglose] },
      { id: "impuestos", titulo: "Impuestos", bloques: [impuestos] },
    ],
    datos: {
      facturado: valorActual,
      pct_trimestre_anterior: pctAnterior,
      pct_mismo_trimestre_anio_anterior: pctAnioAnterior,
      te_queda: b.teQueda,
      al_mes: b.alMes,
      renta_resultado: renta.resultado,
    },
  };
}

// ---------- Vista «previsión» ----------

export function vistaPrevision(ctx: CtxVista, anio: number): VistaCompuesta {
  const { libro, hoy } = ctx;
  const anioHoy = Number(hoy.slice(0, 4));
  const cerrado = anio < anioHoy || hoy > `${anio}-12-31`;
  const hasta = `${anio}-12-31`;
  const prev: Prevision = prevision(libro, hasta, hoy);
  const real = round2(libro.facturas.reduce((s, f) => s + f.base, 0));
  const total = round2(prev.datos.facturas.reduce((s, f) => s + f.base, 0));
  const previsto = round2(total - real);

  // Frente al año anterior: del libro de ese año si tiene facturas, si no del histórico (4T
  // acumulado = el total del año).
  let valorAnioAnterior: number | null = null;
  if (ctx.libroAnterior && ctx.libroAnterior.facturas.length) {
    valorAnioAnterior = round2(ctx.libroAnterior.facturas.reduce((s, f) => s + f.base, 0));
  } else {
    const h = ctx.historico.find((x) => x.anio === anio - 1 && x.trimestre === 4);
    if (h) valorAnioAnterior = h.ingresos_acumulados;
  }
  const pctAnioAnterior = valorAnioAnterior !== null ? pctVariacion(total, valorAnioAnterior) : null;

  let frase = cerrado
    ? `Facturaste ${eurosSinCentimos(total)} en ${anio}`
    : `Si se repite lo de siempre, cierras ${anio} con ≈ ${eurosSinCentimos(total)} facturados`;
  frase += pctAnioAnterior !== null ? `, ${fraseVariacion(pctAnioAnterior)} que en ${anio - 1}.` : ".";

  // Tres años seguidos bajando (incluido este): tres caídas consecutivas en el histórico de 4T.
  // Antes era una frase más; ahora es una nota del bloque "Años" (pestaña del mismo nombre).
  const h4T = ctx.historico.filter((x) => x.trimestre === 4 && x.anio < anio).sort((a, b) => a.anio - b.anio);
  const serie = [...h4T.map((x) => x.ingresos_acumulados), total];
  let tresCayendo = serie.length >= 4;
  if (tresCayendo) {
    for (let i = serie.length - 3; i < serie.length; i++) tresCayendo = tresCayendo && serie[i] < serie[i - 1];
  }

  const mesesFaltanTexto = previsto > 0 ? meses(hoy.slice(0, 7), `${anio}-12`).map((m) => nombreMes(`${m}-01`)).join(" y ") : "";
  const cifraTotal: Bloque = {
    tipo: "cifra",
    titulo: cerrado ? "Facturado" : "Facturarás",
    valor: total,
    aprox: !cerrado,
    ...(previsto > 0 ? { nota: `${eurosSinCentimos(real)} ya facturados + ≈ ${eurosSinCentimos(previsto)} en ${mesesFaltanTexto}` } : {}),
  };

  // Barras de los 12 meses, con los estimados marcados.
  const mesesAnio = meses(`${anio}-01`, `${anio}-12`);
  const mesHoy = hoy.slice(0, 7);
  const barrasMes: Extract<Bloque, { tipo: "barrasMes" }>["meses"] = mesesAnio.map((mes) => {
    // El mes en curso también lleva prev.datos.facturas: si algún cliente recurrente aún no ha
    // facturado este mes, su factura prevista ya cuenta en el total (cifraTotal) y tiene que verse
    // en la barra, no salir vacía. Solo se marca "estimado" si de verdad hay un supuesto ese mes
    // (si el mes en curso ya tiene toda su factura real, no es una previsión).
    const futuro = mes > mesHoy;
    const facturasMes = (futuro || mes === mesHoy ? prev.datos.facturas : libro.facturas).filter((f) => f.fecha.startsWith(mes));
    const porCliente = new Map<string, number>();
    for (const f of facturasMes) porCliente.set(f.cliente ?? "?", round2((porCliente.get(f.cliente ?? "?") ?? 0) + f.base));
    const tieneSupuestoEsteMes = prev.supuestos.some((s) => s.tipo === "factura" && s.mes === mes);
    return {
      mes,
      estimado: futuro ? true : mes === mesHoy && tieneSupuestoEsteMes ? true : undefined,
      abierto: !cerrado && mes === mesHoy ? true : undefined,
      porCliente: [...porCliente.entries()].map(([cliente, base]) => ({ cliente, base })),
    };
  });

  // Histórico del 4T (= el año completo) de los tres años anteriores, más el actual.
  const anioAnio: Bloque = {
    tipo: "anioAnio",
    anios: [...h4T.slice(-3).map((x) => ({ anio: x.anio, valor: x.ingresos_acumulados })), { anio, valor: total, estimado: !cerrado }],
    ...(tresCayendo ? { nota: "Es el tercer año seguido que facturas menos." } : {}),
  };

  // «Te quedará limpio»: los meses ya cerrados tal cual, y los que faltan con la previsión.
  const mesActual = hoy.slice(0, 7);
  const porMes = mesesAnio.map((mes) => (mes < mesActual ? bolsilloMes(libro, mes) : bolsilloMes(libro, mes, prev)));
  const sumaB = (f: (x: ReturnType<typeof bolsilloMes>) => number) => round2(porMes.reduce((s, x) => s + f(x), 0));
  const teQuedaAnio = sumaB((x) => x.teQueda);
  const alMesAnio = round2(teQuedaAnio / 12);
  const objetivo = libro.ajustes.objetivo_neto_mensual;
  const cifraTeQueda: Bloque = {
    tipo: "cifra",
    titulo: "Te quedará limpio",
    valor: alMesAnio,
    unidad: "al mes",
    aprox: !cerrado,
    ...(objetivo ? { progreso: { actual: alMesAnio, objetivo } } : {}),
  };

  // Impuestos del 4T: previsto a fin de trimestre si está en curso, calculado si no.
  const tc4T = trimestreCompleto(libro, anio, 4, hoy);
  const m303ParaNota4T = tc4T.prevision ? tc4T.prevision.m303 : tc4T.m303.c71;
  const nota4T = notaCierre4T(libro, anio, 4, m303ParaNota4T, tc4T.presentado("303"));
  const impuestos4T: Bloque = { tipo: "impuestos", titulo: "Impuestos del 4T", filas: filasImpuestosTrimestre(libro, tc4T), ...(nota4T ? { nota: nota4T } : {}) };

  const renta = rentaDelAnio(libro, hoy);
  const rentaTexto = lineaRenta({ anio: renta.anio, resultado: renta.resultado, apartar: renta.apartar });
  const cifraRenta: Bloque = { tipo: "cifra", titulo: `Renta ${renta.anio} estimada`, valor: renta.resultado, aprox: true, nota: rentaTexto };

  // Notas bajo la barra de meses (antes, el bloque "supuestos" aparte): qué clientes/suscripciones
  // supone la previsión, solo si el año no está cerrado y hay algo que suponer.
  const notasMeses: string[] = [];
  if (!cerrado && prev.supuestos.length) {
    notasMeses.push(...prev.supuestos.filter((s) => s.tipo === "factura").map((s) => `Factura de ${nombreMes(`${s.mes}-01`)} a ${s.nombre} (${eurosSinCentimos(s.base)})`));
    const gastosSupuestos = prev.supuestos.filter((s) => s.tipo === "gasto");
    if (gastosSupuestos.length) {
      const totalGastos = round2(gastosSupuestos.reduce((s, g) => s + g.base, 0));
      notasMeses.push(`${gastosSupuestos.length} suscripci${gastosSupuestos.length === 1 ? "ón" : "ones"} (≈ ${eurosSinCentimos(totalGastos)})`);
    }
    notasMeses.push("Ningún cliente nuevo");
  }

  return {
    titulo: cerrado ? `Tu ${anio}` : `Tu previsión de ${anio}`,
    frase,
    periodo: `enero–diciembre ${anio}`,
    arriba: [cifraTotal, cifraTeQueda],
    pestanas: [
      {
        id: "meses",
        titulo: "Meses",
        bloques: [{ tipo: "barrasMes", titulo: "Por mes", meses: barrasMes, ...(notasMeses.length ? { notas: notasMeses } : {}) }],
      },
      { id: "anios", titulo: "Años", bloques: [anioAnio] },
      { id: "impuestos", titulo: "Impuestos", bloques: [impuestos4T] },
      { id: "renta", titulo: "Renta", bloques: [cifraRenta] },
    ],
    datos: {
      facturado_real: real,
      facturado_total: total,
      pct_anio_anterior: pctAnioAnterior,
      te_queda_al_mes: alMesAnio,
      renta_resultado: renta.resultado,
    },
  };
}

// ---------- Vista «objetivo» ----------

export function vistaObjetivo(ctx: CtxVista, anio: number): VistaCompuesta {
  const { libro, hoy } = ctx;
  const objetivo = libro.ajustes.objetivo_neto_mensual;

  if (!objetivo) {
    return {
      titulo: "Tu objetivo",
      frase: "Todavía no tienes un objetivo puesto.",
      periodo: "",
      arriba: [{ tipo: "aviso", tono: "info", texto: "Para ver tu camino al objetivo, dile al bot: /ajustes objetivo: 3000" }],
      pestanas: [],
      datos: { objetivo: null },
    };
  }

  const periodo = mesesCerrados(anio, null, hoy);
  const b = bolsillo(libro, periodo);
  const facturadoAlMes = round2(b.facturado / Math.max(1, b.meses.length));
  const facturacionNecesaria = facturacionParaObjetivo(b, objetivo);
  const llegaYa = b.alMes >= objetivo;

  const dep = dependencia(libro);
  const escenarios: Escenario[] = [];
  const pctObjetivoDe = (teQueda: number) => Math.round((teQueda / objetivo) * 100);
  const dependenciaTrasDelta = (deltaDelPrincipal: boolean, delta: number): number | null => {
    if (!dep) return null;
    const mesesConFacturaPrincipal = new Set(libro.facturas.filter((f) => f.cliente === dep.cliente).map((f) => f.fecha.slice(0, 7))).size || 1;
    const principalAlMes = round2((dep.pct * b.facturado) / mesesConFacturaPrincipal);
    const totalAlMes = facturadoAlMes;
    const nuevoPrincipal = deltaDelPrincipal ? round2(principalAlMes + delta) : principalAlMes;
    const nuevoTotal = round2(totalAlMes + delta);
    return nuevoTotal > 0 ? round2(nuevoPrincipal / nuevoTotal) : null;
  };

  if (dep) {
    const mesesConFacturaPrincipal = new Set(libro.facturas.filter((f) => f.cliente === dep.cliente).map((f) => f.fecha.slice(0, 7))).size || 1;
    const mediaMensualPrincipal = round2((dep.pct * b.facturado) / mesesConFacturaPrincipal);
    const deltaSubir = round2(mediaMensualPrincipal * 0.1);
    const teQuedaSubir = escenarioObjetivo(b, deltaSubir);
    escenarios.push({
      texto: `Subir a ${nombreCorto(dep.cliente)} un 10 %`,
      teQuedaAlMes: teQuedaSubir,
      pctObjetivo: pctObjetivoDe(teQuedaSubir),
      dependenciaPct: dependenciaTrasDelta(true, deltaSubir),
      llega: teQuedaSubir >= objetivo,
    });
  }

  const otrosClientes = [...new Set(libro.facturas.filter((f) => f.cliente !== dep?.cliente).map((f) => f.cliente))];
  if (otrosClientes.length) {
    const facturasOtros = libro.facturas.filter((f) => f.cliente !== dep?.cliente);
    const deltaProyecto = round2(facturasOtros.reduce((s, f) => s + f.base, 0) / facturasOtros.length);
    const porCliente = new Map<string, number>();
    for (const f of facturasOtros) porCliente.set(f.cliente, (porCliente.get(f.cliente) ?? 0) + f.base);
    const otroCliente = [...porCliente.entries()].sort((a, b2) => b2[1] - a[1])[0][0];
    const teQuedaProyecto = escenarioObjetivo(b, deltaProyecto);
    escenarios.push({
      texto: `Un proyecto como el de ${nombreCorto(otroCliente)} cada mes`,
      teQuedaAlMes: teQuedaProyecto,
      pctObjetivo: pctObjetivoDe(teQuedaProyecto),
      dependenciaPct: dependenciaTrasDelta(false, deltaProyecto),
      llega: teQuedaProyecto >= objetivo,
    });
  }

  // Una sola cuenta para lo que falta: lo mismo que "Harían falta" (facturacionNecesaria) menos lo
  // que ya facturas al mes, redondeado hacia arriba a 50 — la misma Y en la frase y en el
  // escenario de «cliente nuevo» (si ya se llega al objetivo, no hace falta ningún cliente nuevo:
  // el cálculo saldría en 0 €).
  const delta = Math.max(0, facturacionNecesaria - facturadoAlMes);
  const incrementoMensual = Math.ceil(delta / 50) * 50;
  if (!llegaYa) {
    const teQuedaClienteNuevo = escenarioObjetivo(b, incrementoMensual);
    escenarios.push({
      texto: `Un cliente nuevo de ${eurosSinCentimos(incrementoMensual)} al mes`,
      teQuedaAlMes: teQuedaClienteNuevo,
      pctObjetivo: pctObjetivoDe(teQuedaClienteNuevo),
      dependenciaPct: dependenciaTrasDelta(false, incrementoMensual),
      llega: teQuedaClienteNuevo >= objetivo,
      destacado: true,
    });
  }

  const frase = llegaYa
    ? "Ya llegas a tu objetivo."
    : `Te faltan ≈ ${eurosSinCentimos(round2(objetivo - b.alMes))} limpios al mes: tendrías que facturar unos ${eurosSinCentimos(incrementoMensual)} más al mes.`;

  return {
    titulo: "Tu camino al objetivo",
    frase,
    periodo: `${anio}, hasta hoy`,
    arriba: [
      { tipo: "cifra", titulo: "Hoy te queda limpio", valor: b.alMes, unidad: "al mes", progreso: { actual: b.alMes, objetivo } },
      { tipo: "cifra", titulo: "Facturas al mes", valor: facturadoAlMes, unidad: "al mes" },
      { tipo: "cifra", titulo: "Harían falta", valor: facturacionNecesaria, unidad: "al mes", aprox: true },
      {
        tipo: "escenarios",
        filas: escenarios,
        nota: "Con el 80 % libre y el 20 % de IRPF a cuenta, como en el resto del panel.",
        ...(dep ? { clientePrincipal: nombreCorto(dep.cliente) } : {}),
      },
    ],
    pestanas: [],
    datos: {
      objetivo,
      te_queda_al_mes: b.alMes,
      facturado_al_mes: facturadoAlMes,
      facturacion_necesaria: facturacionNecesaria,
    },
  };
}
