// El «cerebro» de IVAn: recibe un mensaje (escrito o transcrito de voz), decide qué
// herramientas usar y contesta. No depende de Telegram: las acciones con efectos
// (enviar un borrador, un archivo) llegan como callbacks, para poder usar otro canal.

import type Anthropic from "@anthropic-ai/sdk";
import { ai } from "./claude";
import { db } from "./db";
import { env } from "./env";
import { euros, hoyMadrid, plazoTrimestral, round2, trimestreDe } from "./fiscal";
import { adelantadoAnteriores, cargarLibro, contextoPasos, ivaSaldoRecuperadoDe, pygHasta, siguientesPasos, type Libro } from "./libro";
import { modelo390, type Linea349, type Modelo130, type Modelo303 } from "./calculo";
import { resultado130Mostrado } from "./impuestos";
import { resumenSupuestos, type Supuesto } from "./prevision";
import { rentaDelAnio } from "./renta";
import { lineaRenta, textoTrimestre, type DatosTextoTrimestrePrevision, type DatosTextoTrimestreRenta } from "./textoBot";
import { trimestreCompleto } from "./trimestre";
import { prepararBorrador } from "./facturacion";
import { enlacePanel } from "./sesion";
import { cargarCtxVista, crearVista, tituloTrimestre, vistaObjetivo, vistaPrevision, vistaTrimestre, type TipoVista } from "./vistas";
import type { Cliente, Factura } from "./db";

export interface Acciones {
  enviarBorradorFactura: (f: Factura, c: Cliente) => Promise<void>;
  enviarExcel: (anio: number) => Promise<void>;
}

const MAX_PASOS = 6;

const SISTEMA = (hoy: string) => `Eres IVAn, el gestor de Jose Bautista, autónomo en estimación directa simplificada (IVA trimestral, IRPF con modelo 130). Hoy es ${hoy}.
Hablas como un colega que sabe de impuestos: en español, breve (2-5 frases), sin jerga salvo al dar casillas, sin emojis de más. Formato de importes: 1.234,56 €.

Reglas:
- No inventes cifras: para cualquier número usa las herramientas.
- Para hacer una factura usa siempre preparar_factura. Eso crea un BORRADOR que Jose emite con el botón ✅; nunca digas que está emitida.
- Los gastos se registran mandando la foto o el PDF de la factura; si te los describe, pídele el documento.
- Tú no presentas nada en Hacienda: Jose presenta en la Sede de la AEAT con Cl@ve y luego te lo dice (marcar_presentado).
- Clientes UE (Zapflow, Finlandia): sin IVA, inversión del sujeto pasivo, van al 349. Clientes españoles: 21 % de IVA y 15 % de retención.
- El 390 (resumen anual de IVA) es la suma de los cuatro 303 y se presenta con el del 4T: usa resumen_390.
- Si algo es una duda fiscal que no puedes resolver con seguridad, dilo y sugiere consultarlo.
- Cuando Jose pregunte cómo va o cómo queda un trimestre, o cuánto paga, contesta con el campo \`texto\` de \`resumen\` tal cual. Solo añade una frase si preguntó algo concreto. Las casillas, el devengado, el deducible y las notas \`nota_saldo_iva\`/\`nota_devolucion\` del m303 (ya van en \`texto\`), solo si pide el detalle.
- Un ingreso fuera de la actividad (dividendos, venta de acciones, de participaciones o de un piso, intereses, un alquiler) se apunta con registrar_otro_ingreso: pide lo que falte (fecha, concepto, tipo e importe). El importe es la ganancia neta, no el precio de venta: si describe una venta, pregunta por cuánto compró y por cuánto vendió y calcula tú la ganancia. Si no sabe la retención, no se la pidas más de una vez: sigue sin ella (se apunta 0 y el aviso lo dice). Al confirmar, di «Apuntado: X € de {concepto} ({ahorro|general}).» seguido del campo \`texto\` de \`renta_estimada\` que devuelve la herramienta.
- La Renta estimada (modelo 100: renta_estimada, el \`texto\`/\`renta_estimada\` de registrar_otro_ingreso, o el campo \`renta\` de \`resumen\`) es solo eso, una estimación: dilo si Jose pregunta por ella con detalle, y no contestes como si fuera la Renta ya hecha.
- Cuando prepares una vista, contesta como siempre (en un trimestre, el \`texto\` de \`resumen\` tal cual; en la previsión o el objetivo, 2-4 frases a partir de su \`frase\` y sus \`datos\`). No pegues enlaces: el botón lo pone el bot.
- En Telegram puedes usar **negrita**; nada de tablas ni de títulos con #.`;

const herramientas: Anthropic.Tool[] = [
  {
    name: "preparar_factura",
    description: "Crea un borrador de factura a partir de lo que pide Jose (cliente, importe, concepto, fecha) y se lo envía con botones para emitir.",
    input_schema: {
      type: "object",
      properties: { peticion: { type: "string", description: "La petición tal cual, p. ej. 'Zapflow 3060 noviembre'" } },
      required: ["peticion"],
    },
  },
  {
    name: "resumen",
    description: "Ventas, gastos, P&L y casillas de los modelos 303, 130 y 349 de un trimestre (por defecto el actual). Al usarla se prepara la vista de ese trimestre para el botón del bot.",
    input_schema: {
      type: "object",
      properties: {
        anio: { type: "integer" },
        trimestre: { type: "integer", minimum: 1, maximum: 4 },
        pregunta: { type: "string", description: "La pregunta de Jose tal cual" },
      },
    },
  },
  {
    name: "crear_vista",
    description:
      "Prepara una página del panel para la pregunta de Jose; el bot pone el botón para abrirla. Úsala cuando pregunte cómo cerrará el año (prevision) o qué le falta para su objetivo (objetivo). Para cómo va un trimestre usa resumen, que ya la prepara; usa tipo trimestre solo si pide ver un trimestre sin preguntar por los impuestos.",
    input_schema: {
      type: "object",
      properties: {
        tipo: { type: "string", enum: ["trimestre", "prevision", "objetivo"] },
        anio: { type: "integer" },
        trimestre: { type: "integer", minimum: 1, maximum: 4 },
        pregunta: { type: "string", description: "La pregunta de Jose tal cual" },
      },
      required: ["tipo", "pregunta"],
    },
  },
  {
    name: "resumen_390",
    description: "Casillas del modelo 390 (resumen anual de IVA) de un año. Se presenta con el 303 del 4T.",
    input_schema: { type: "object", properties: { anio: { type: "integer" } } },
  },
  {
    name: "listar",
    description: "Lista facturas emitidas o gastos de un año, opcionalmente de un trimestre o filtrando por texto (cliente, proveedor, concepto).",
    input_schema: {
      type: "object",
      properties: {
        que: { type: "string", enum: ["facturas", "gastos"] },
        anio: { type: "integer" },
        trimestre: { type: "integer", minimum: 1, maximum: 4 },
        texto: { type: "string" },
      },
      required: ["que"],
    },
  },
  {
    name: "siguientes_pasos",
    description: "Lo que Jose tiene pendiente: plazos de trimestrales, gastos sin confirmar, facturas del mes, datos que faltan.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "marcar_presentado",
    description: "Apunta que Jose ha presentado un modelo (303, 130, 349, 390 o 100) con su importe.",
    input_schema: {
      type: "object",
      properties: {
        modelo: { type: "string", enum: ["303", "130", "349", "390", "100"] },
        anio: { type: "integer" },
        trimestre: { type: "integer", minimum: 0, maximum: 4, description: "0 para modelos anuales" },
        importe: { type: "number", description: "Resultado presentado en euros (negativo si es a compensar o devolver)" },
      },
      required: ["modelo", "anio", "trimestre"],
    },
  },
  {
    name: "registrar_cuota",
    description: "Guarda el importe real del recibo de autónomo de un mes.",
    input_schema: {
      type: "object",
      properties: { mes: { type: "string", description: "YYYY-MM" }, importe: { type: "number" } },
      required: ["mes", "importe"],
    },
  },
  {
    name: "enlace_panel",
    description: "Genera el enlace de acceso al panel web (caduca en 15 minutos).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "exportar_excel",
    description: "Envía a Jose un Excel con ventas, gastos, trimestres y P&L de un año.",
    input_schema: { type: "object", properties: { anio: { type: "integer" } } },
  },
  {
    name: "registrar_otro_ingreso",
    description:
      "Apunta un ingreso fuera de la actividad (dividendos, intereses, venta de acciones, participaciones o un inmueble, un alquiler) que cuenta en la Renta estimada. El importe es la ganancia neta, no el precio de venta.",
    input_schema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "YYYY-MM-DD" },
        concepto: { type: "string" },
        tipo: { type: "string", enum: ["ahorro", "general"], description: "ahorro: dividendos, intereses, ganancias patrimoniales. general: p. ej. un alquiler, ya en neto." },
        importe: { type: "number", description: "La ganancia neta que tributa, no el precio de venta" },
        retencion: { type: "number", description: "Si no se sabe, no lo pongas: se apunta 0 y se avisa" },
      },
      required: ["fecha", "concepto", "tipo", "importe"],
    },
  },
  {
    name: "renta_estimada",
    description: "Estima la Renta (modelo 100) de un año: bases, cuotas, pagos a cuenta, resultado y lo que conviene apartar. Es una estimación, no la Renta.",
    input_schema: { type: "object", properties: { anio: { type: "integer" } } },
  },
];

/** Datos para `texto` de la herramienta `resumen`: lo mismo que ya calcula ese caso, reempaquetado
 * para `textoTrimestre` (lib/textoBot.ts). El saldo de IVA no arrastrado de 2026 siempre viene del
 * 2T, como en `nota_saldo_iva` más abajo. */
function datosTextoTrimestre(
  libro: Libro,
  anio: number,
  t: number,
  hoy: string,
  anioHoy: number,
  m: { m303: Modelo303; m130: Modelo130; m349: Linea349[] },
  /** c71/c07 previstos (lib/prevision.ts) y los supuestos, solo si el trimestre está en curso y
   * hay algo que previsionar. Aquí se decide el umbral de 5 € de cada modelo (ver textoBot.ts). */
  previsto?: { m303: number; m130: number; supuestos: Supuesto[] },
  renta?: DatosTextoTrimestreRenta,
) {
  const presentadoDe = (modelo: string, trimestre: number, calculado: number) => {
    const p = libro.presentaciones.find((x) => x.modelo === modelo && x.anio === anio && x.trimestre === trimestre);
    return p?.fecha ? { fecha: p.fecha, importe: p.importe ?? calculado } : undefined;
  };
  const presentadoFechaDe = (modelo: string, trimestre: number) => {
    const p = libro.presentaciones.find((x) => x.modelo === modelo && x.anio === anio && x.trimestre === trimestre);
    return p?.fecha ? { fecha: p.fecha } : undefined;
  };
  const saldo = ivaSaldoRecuperadoDe(libro.ajustes, anio);
  const plazo = plazoTrimestral(anio, t);
  let previsionTexto: DatosTextoTrimestrePrevision | undefined;
  if (previsto) {
    const cambia303 = Math.abs(previsto.m303 - m.m303.c71) > 5;
    const cambia130 = Math.abs(previsto.m130 - m.m130.c07) > 5;
    if (cambia303 || cambia130) {
      previsionTexto = {
        ...(cambia303 ? { m303: previsto.m303 } : {}),
        ...(cambia130 ? { m130: previsto.m130 } : {}),
        resumen: resumenSupuestos(previsto.supuestos),
      };
    }
  }
  return {
    anio,
    t,
    enCurso: anio === anioHoy && t === trimestreDe(hoy).t,
    hoy,
    m303: {
      c71: m.m303.c71,
      devolucion: t === 4 && libro.ajustes.iva_ultimo_periodo === "devolver",
      ...(t === 4 && saldo > 0 ? { saldoRecuperado: { importe: saldo, trimestreOrigen: 2 } } : {}),
      presentado: presentadoDe("303", t, m.m303.c71),
    },
    m130: {
      c07: m.m130.c07,
      ...(adelantadoAnteriores(libro, t) ? { adelantadoAnteriores: adelantadoAnteriores(libro, t)! } : {}),
      presentado: presentadoDe("130", t, resultado130Mostrado(m.m130.c07).aIngresar),
    },
    m349: { tieneLineas: m.m349.length > 0, presentado: presentadoFechaDe("349", t) },
    ...(t === 4 ? { m390: { presentado: presentadoFechaDe("390", 0) } } : {}),
    plazo: { apertura: plazo.apertura, fin: plazo.fin, finDomiciliacion: plazo.finDomiciliacion },
    ...(previsionTexto ? { prevision: previsionTexto } : {}),
    ...(renta ? { renta } : {}),
  };
}

type Entrada = Record<string, unknown>;

/** Lo que `resumen` y `crear_vista` necesitan dejar para que `responder()` sepa qué vista
 * enseñar con el botón: solo el id y el título, nunca el enlace (eso lo construye `responder`
 * con `enlacePanel`, para que Claude no pueda verlo ni pegarlo en el texto). Si en la misma
 * respuesta se crean varias vistas, la última sobrescribe a las anteriores. */
interface ContextoEjecucion {
  ultimaVista?: { id: string; titulo: string };
}

async function ejecutar(nombre: string, e: Entrada, acciones: Acciones, ctxEj: ContextoEjecucion): Promise<unknown> {
  const hoy = hoyMadrid();
  const anioHoy = Number(hoy.slice(0, 4));
  switch (nombre) {
    case "preparar_factura": {
      const r = await prepararBorrador(String(e.peticion ?? ""));
      if (!r.ok) return { ok: false, duda: r.duda };
      await acciones.enviarBorradorFactura(r.factura, r.cliente);
      return { ok: true, borrador_enviado: true, cliente: r.cliente.nombre, total: r.factura.total };
    }
    case "resumen": {
      const anio = Number(e.anio ?? anioHoy);
      const t = Number(e.trimestre ?? (anio === anioHoy ? trimestreDe(hoy).t : 4));
      const libro = await cargarLibro(anio);
      const tc = trimestreCompleto(libro, anio, t, hoy);
      const { m303, m130, m349, presentado, hasta } = tc;

      // Previsión a fin de trimestre (lib/prevision.ts): solo si está en curso y hay algo que
      // previsionar. m130 va como `aIngresar` (nunca negativo) para la herramienta, pero como
      // `c07` crudo para textoBot (que decide ahí el umbral de 5 € de cada modelo).
      let previsionHerramienta: { m303: number; m130: number; supuestos: Supuesto[] } | undefined;
      let previsionParaTexto: { m303: number; m130: number; supuestos: Supuesto[] } | undefined;
      if (tc.prevision) {
        previsionHerramienta = { m303: tc.prevision.m303, m130: tc.prevision.m130AIngresar, supuestos: tc.prevision.supuestos };
        previsionParaTexto = { m303: tc.prevision.m303, m130: tc.prevision.m130, supuestos: tc.prevision.supuestos };
      }

      const renta = rentaDelAnio(libro, hoy);
      const rentaTexto: DatosTextoTrimestreRenta = { anio: renta.anio, resultado: renta.resultado, apartar: renta.apartar };

      // Crea la vista del trimestre (vive detrás del botón del bot; se recalcula al abrirla). No
      // se mete el enlace en lo que ve Claude: solo se deja preparado para `responder()`. Si falla
      // (p. ej. la base de datos), la respuesta de `resumen` sale igual: solo se queda sin botón.
      const pregunta = typeof e.pregunta === "string" ? e.pregunta : null;
      try {
        const vistaId = await crearVista({ tipo: "trimestre", anio, trimestre: t, pregunta });
        ctxEj.ultimaVista = { id: vistaId, titulo: tituloTrimestre(anio, t) };
      } catch (err) {
        console.error("crearVista", err);
      }

      return {
        anio,
        trimestre: t,
        texto: textoTrimestre(datosTextoTrimestre(libro, anio, t, hoy, anioHoy, { m303, m130, m349 }, previsionParaTexto, rentaTexto)),
        pyg_acumulado: pygHasta(libro, hasta),
        ...(previsionHerramienta ? { prevision: previsionHerramienta } : {}),
        renta: rentaTexto,
        m303: {
          resultado: m303.c71,
          devengado: m303.c27,
          deducible: m303.c45,
          base_21_casilla_07: m303.c07,
          cuota_21_casilla_09: m303.c09,
          servicios_ue: m303.c59,
          presentado: presentado("303"),
          // Cierre del 4T: el saldo de IVA que no se arrastró en el 2T se aplica en el primer
          // trimestre sin presentar, y si Jose pidió devolución en vez de compensar, se nota.
          // iva_saldo_recuperado solo cuenta en su año (iva_saldo_recuperado_anio).
          ...(t === 4 && !presentado("303") && ivaSaldoRecuperadoDe(libro.ajustes, anio) > 0
            ? { nota_saldo_iva: `Incluye ${euros(ivaSaldoRecuperadoDe(libro.ajustes, anio))} de IVA que no se arrastraron en el 303 del 2T (acordado con la gestoría el 29/11/2026).` }
            : {}),
          ...(t === 4 && !presentado("303") && libro.ajustes.iva_ultimo_periodo === "devolver" && m303.c71 < 0
            ? { nota_devolucion: `Resultado a devolver: ${euros(-m303.c71)} a tu IBAN. Hacienda puede pedir justificarlo.` }
            : {}),
        },
        m130: {
          // El 130 no sale a devolver: a_ingresar nunca es negativo (es la [19], ya a 0 si el
          // resultado lo es). Si el resultado ([07]) es negativo, adelantado_de_mas dice cuánto se
          // ha adelantado de más, que se recupera en la Renta, no en el 130.
          a_ingresar: resultado130Mostrado(m130.c07).aIngresar,
          rendimiento_neto: m130.c03,
          pagos_anteriores: m130.c05,
          retenciones: m130.c06,
          presentado: presentado("130"),
          ...(resultado130Mostrado(m130.c07).adelantadoDeMas !== null ? { adelantado_de_mas: resultado130Mostrado(m130.c07).adelantadoDeMas } : {}),
          ...(m130.pyg.subvenciones > 0 ? { subvencion_mac: m130.pyg.subvenciones } : {}),
        },
        m349: { lineas: m349, presentado: presentado("349") },
      };
    }
    case "crear_vista": {
      const tipo = String(e.tipo ?? "");
      if (tipo !== "trimestre" && tipo !== "prevision" && tipo !== "objetivo") {
        return { ok: false, error: `tipo desconocido: ${tipo}` };
      }
      const anio = Number(e.anio ?? anioHoy);
      const trimestre = tipo === "trimestre" ? Number(e.trimestre ?? trimestreDe(hoy).t) : null;
      const pregunta = typeof e.pregunta === "string" ? e.pregunta : null;
      const ctxVista = await cargarCtxVista(anio, hoy);
      const vista =
        tipo === "trimestre" ? vistaTrimestre(ctxVista, anio, trimestre!) : tipo === "prevision" ? vistaPrevision(ctxVista, anio) : vistaObjetivo(ctxVista, anio);
      const id = await crearVista({ tipo: tipo as TipoVista, anio, trimestre, pregunta });
      ctxEj.ultimaVista = { id, titulo: vista.titulo };
      return { ok: true, titulo: vista.titulo, frase: vista.frase, datos: vista.datos };
    }
    case "listar": {
      const anio = Number(e.anio ?? anioHoy);
      const libro = await cargarLibro(anio);
      const t = e.trimestre ? Number(e.trimestre) : null;
      const txt = e.texto ? String(e.texto).toLowerCase() : null;
      if (e.que === "facturas") {
        const xs = libro.facturas.filter(
          (f) => (!t || trimestreDe(f.fecha).t === t) && (!txt || `${f.cliente} ${f.concepto} ${f.numero}`.toLowerCase().includes(txt)),
        );
        return { total_base: round2(xs.reduce((s, f) => s + f.base, 0)), n: xs.length, facturas: xs.slice(0, 30).map(({ numero, fecha, cliente, concepto, base, total }) => ({ numero, fecha, cliente, concepto, base, total })) };
      }
      const xs = libro.gastos.filter(
        (g) => (!t || trimestreDe(g.fecha).t === t) && (!txt || `${g.proveedor} ${g.concepto}`.toLowerCase().includes(txt)),
      );
      return { total_base: round2(xs.reduce((s, g) => s + g.base, 0)), n: xs.length, gastos: xs.slice(0, 30).map(({ fecha, proveedor, concepto, tipo, base, iva }) => ({ fecha, proveedor, concepto, tipo, base, iva })) };
    }
    case "resumen_390": {
      const anio = Number(e.anio ?? (trimestreDe(hoy).t === 1 ? anioHoy - 1 : anioHoy));
      const libro = await cargarLibro(anio);
      const m = modelo390(libro.datos, anio);
      const { trimestres: _t, ...casillas } = m;
      return {
        anio,
        provisional: hoy <= `${anio}-12-31`,
        enlace_panel: enlacePanel(`/impuestos/${anio}/390`),
        casillas,
      };
    }
    case "siguientes_pasos":
      return siguientesPasos(await contextoPasos(hoy)).map(({ texto, detalle, nivel }) => ({ texto, detalle, nivel }));
    case "marcar_presentado": {
      const fila = {
        modelo: String(e.modelo),
        anio: Number(e.anio),
        trimestre: Number(e.trimestre),
        importe: e.importe === undefined ? null : Number(e.importe),
        fecha: hoy,
      };
      const { error } = await db().from("presentaciones").upsert(fila, { onConflict: "modelo,anio,trimestre" });
      if (error) throw error;
      return { ok: true, ...fila };
    }
    case "registrar_cuota": {
      const mes = String(e.mes);
      if (!/^\d{4}-\d{2}$/.test(mes)) return { ok: false, error: "mes debe ser YYYY-MM" };
      const { error } = await db().from("cuotas_autonomo").upsert({ mes: `${mes}-01`, importe: Number(e.importe) });
      if (error) throw error;
      return { ok: true };
    }
    case "enlace_panel":
      return { enlace: enlacePanel(), caduca_en_minutos: 15 };
    case "exportar_excel": {
      const anio = Number(e.anio ?? anioHoy);
      await acciones.enviarExcel(anio);
      return { ok: true, enviado: `IVAn-${anio}.xlsx` };
    }
    case "registrar_otro_ingreso": {
      const fecha = String(e.fecha);
      const retencionDesconocida = e.retencion === undefined;
      const fila = { fecha, concepto: String(e.concepto), tipo: String(e.tipo), importe: Number(e.importe), retencion: retencionDesconocida ? 0 : Number(e.retencion) };
      const { error } = await db().from("otros_ingresos").insert(fila);
      if (error) throw error;
      const anio = Number(fecha.slice(0, 4));
      const libro = await cargarLibro(anio);
      const renta = rentaDelAnio(libro, hoy);
      return {
        ok: true,
        apuntado: fila,
        ...(retencionDesconocida ? { aviso: "Retención no indicada: se ha apuntado 0 €." } : {}),
        renta_estimada: { anio: renta.anio, resultado: renta.resultado, apartar: renta.apartar, texto: lineaRenta(renta) },
      };
    }
    case "renta_estimada": {
      const anio = Number(e.anio ?? anioHoy);
      const libro = await cargarLibro(anio);
      const renta = rentaDelAnio(libro, hoy);
      return { ...renta, texto: lineaRenta(renta) };
    }
    default:
      return { error: `herramienta desconocida: ${nombre}` };
  }
}

async function historial(): Promise<Anthropic.MessageParam[]> {
  const desde = new Date(Date.now() - 2 * 3600_000).toISOString();
  const { data } = await db()
    .from("mensajes")
    .select("rol, texto")
    .gte("created_at", desde)
    .order("id", { ascending: false })
    .limit(10);
  const xs = (data ?? []).reverse() as { rol: "user" | "assistant"; texto: string }[];
  // La conversación tiene que empezar por el usuario y alternar.
  const out: Anthropic.MessageParam[] = [];
  for (const m of xs) {
    if (!out.length && m.rol !== "user") continue;
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo.role === m.rol) ultimo.content += `\n${m.texto}`;
    else out.push({ role: m.rol, content: m.texto });
  }
  if (out.length && out[out.length - 1].role === "user") out.pop();
  return out;
}

async function guardar(rol: "user" | "assistant", texto: string) {
  await db().from("mensajes").insert({ rol, texto: texto.slice(0, 4000) });
}

export interface Respuesta {
  texto: string;
  /** La última vista creada en esta respuesta (lib/vistas.ts), si hubo alguna: el bot pone un
   * botón para abrirla. */
  vista?: { url: string; titulo: string };
}

/** Responde a un mensaje de Jose. */
export async function responder(texto: string, acciones: Acciones): Promise<Respuesta> {
  const mensajes: Anthropic.MessageParam[] = [...(await historial()), { role: "user", content: texto }];
  await guardar("user", texto);
  const ctxEj: ContextoEjecucion = {};
  const conVista = (respuesta: string): Respuesta => ({
    texto: respuesta,
    ...(ctxEj.ultimaVista ? { vista: { url: enlacePanel(`/vistas/${ctxEj.ultimaVista.id}`), titulo: ctxEj.ultimaVista.titulo } } : {}),
  });
  for (let paso = 0; paso < MAX_PASOS; paso++) {
    const res = await ai().messages.create({
      model: env.anthropicModel,
      max_tokens: 1200,
      system: SISTEMA(hoyMadrid()),
      tools: herramientas,
      messages: mensajes,
    });
    mensajes.push({ role: "assistant", content: res.content });
    const usos = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !usos.length) {
      const final = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      const respuesta = final || "Hecho.";
      await guardar("assistant", respuesta);
      return conVista(respuesta);
    }
    const resultados: Anthropic.ToolResultBlockParam[] = [];
    for (const u of usos) {
      try {
        const r = await ejecutar(u.name, u.input as Entrada, acciones, ctxEj);
        resultados.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(r) });
      } catch (err) {
        resultados.push({ type: "tool_result", tool_use_id: u.id, is_error: true, content: err instanceof Error ? err.message : String(err) });
      }
    }
    mensajes.push({ role: "user", content: resultados });
  }
  const aviso = "Me he liado con esto, ¿me lo dices de otra forma?";
  await guardar("assistant", aviso);
  return conVista(aviso);
}

