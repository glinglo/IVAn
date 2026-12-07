// Pruebas de lib/vistas.ts (puras: no tocan la base de datos). El libro de prueba reproduce las
// cifras de 2026 que describe el plan (docs/planes/2026-12-04-vistas-desde-telegram.md): Zapflow
// Oy facturando cada mes (con una caída en agosto) y Volta Cultural con una única factura en el 3T.
//
// `crearVista`/`cargarVista` (tocan la tabla `vistas`) y el flujo completo del agente (`resumen`
// crea una fila, `crear_vista` con un tipo desconocido no la crea, el acceso con/sin cookie) no se
// prueban aquí: como el resto del código que toca Supabase, eso lo cubre la prueba de integración
// (scripts/integracion/), que corre contra un Postgres + PostgREST reales.

import { describe, expect, it } from "vitest";
import type { Ajustes } from "../lib/db";
import { eurosSinCentimos, round2 } from "../lib/fiscal";
import type { FacturaLista, GastoLista, Libro } from "../lib/libro";
import { bolsillo, bolsilloMes, escenarioObjetivo, facturacionParaObjetivo, mesesCerrados, type Bolsillo } from "../lib/negocio";
import { prevision } from "../lib/prevision";
import { rentaDelAnio } from "../lib/renta";
import { trimestreCompleto } from "../lib/trimestre";
import { resultado130Mostrado } from "../lib/impuestos";
import { vistaObjetivo, vistaPrevision, vistaTrimestre, type CtxVista } from "../lib/vistas";

const ajustes = (over: Partial<Ajustes> = {}): Ajustes => ({
  nombre: "Jose",
  nif: "00000000A",
  direccion: "Calle Falsa 1",
  email: null,
  telefono: null,
  iban: "ES0000000000000000000000",
  serie: "2026",
  ultimo_numero: 12,
  digitos_numero: 5,
  cuota_autonomo_mensual: 300,
  iva_compensar_inicial: 0,
  emitir_desde: null,
  afectacion_vivienda_pct: null,
  objetivo_neto_mensual: null,
  ...over,
});

const factura = (over: Partial<FacturaLista> = {}): FacturaLista => ({
  id: "f",
  numero: "00000",
  fecha: "2026-01-01",
  cliente: "Zapflow Oy",
  nif_cliente: "FI26899624",
  pais_cliente: "FI",
  concepto: "UX services",
  base: 0,
  iva_pct: 0,
  iva: 0,
  retencion_pct: 0,
  retencion: 0,
  total: 0,
  tipo: "ue",
  origen: "ivan",
  pdf_path: null,
  ...over,
});

const zapflow = (numero: string, fecha: string, base: number): FacturaLista =>
  factura({ id: numero, numero, fecha, base, total: base });

const volta = (numero: string, fecha: string, base: number): FacturaLista => {
  const iva = Math.round(base * 0.21 * 100) / 100;
  const retencion = Math.round(base * 0.15 * 100) / 100;
  return factura({
    id: numero,
    numero,
    fecha,
    base,
    cliente: "Volta Cultural SL",
    nif_cliente: "B23853039",
    pais_cliente: "ES",
    tipo: "nacional",
    iva_pct: 21,
    iva,
    retencion_pct: 15,
    retencion,
    total: Math.round((base + iva - retencion) * 100) / 100,
  });
};

// Ventas 2026 (hasta noviembre): 1T 9.060 € / 2T 8.760 € / 3T 8.580 € (Zapflow 7.560 € + Volta
// 1.020 € en agosto, con una caída a 1.520 € ese mes) / octubre y noviembre 3.060 € cada uno.
const FACTURAS_2026: FacturaLista[] = [
  zapflow("00326", "2026-01-16", 3010),
  zapflow("00327", "2026-02-16", 3020),
  zapflow("00328", "2026-03-16", 3030),
  zapflow("00329", "2026-04-16", 2900),
  zapflow("00330", "2026-05-16", 2920),
  zapflow("00331", "2026-06-16", 2940),
  zapflow("00332", "2026-07-16", 3020),
  zapflow("00333", "2026-08-16", 1520),
  volta("00334", "2026-08-20", 1020),
  zapflow("00335", "2026-09-16", 3020),
  zapflow("00336", "2026-10-16", 3060),
  zapflow("00337", "2026-11-16", 3060),
];

function libroDe(anio: number, facturas: FacturaLista[], gastos: GastoLista[] = [], over: Partial<Libro> = {}): Libro {
  return {
    anio,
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
  };
}

const HOY = "2026-12-04";
const libro2026 = () => libroDe(2026, FACTURAS_2026);
const libro2025Vacio = () => libroDe(2025, []);

function ctxDe(libro: Libro, opts: { libroAnterior?: Libro | null; historico?: CtxVista["historico"] } = {}): CtxVista {
  return {
    anio: libro.anio,
    hoy: HOY,
    libro,
    libroAnterior: opts.libroAnterior ?? libro2025Vacio(),
    historico: opts.historico ?? [{ anio: 2025, trimestre: 4, ingresos_acumulados: 46263.55 }],
  };
}

describe("vistaTrimestre", () => {
  it("el 3T de 2026 (cerrado): facturado, por cliente, comparación con el 2T y avisos", () => {
    const libro = libro2026();
    const ctx = ctxDe(libro);
    const vista = vistaTrimestre(ctx, 2026, 3);

    expect(vista.titulo).toBe("Tu 3T de 2026");
    expect(vista.datos.facturado).toBe(8580);
    expect(vista.datos.pct_trimestre_anterior).toBe(-2);
    expect(vista.frase).toContain(eurosSinCentimos(8580));
    expect(vista.frase).toContain("2T");

    const cifra = vista.arriba.find((b) => b.tipo === "cifra" && b.titulo === "Facturado");
    expect(cifra).toMatchObject({ tipo: "cifra", valor: 8580 });

    const mesesTab = vista.pestanas.find((p) => p.id === "meses")!;
    const barras = mesesTab.bloques.find((b) => b.tipo === "barrasMes");
    expect(barras?.tipo).toBe("barrasMes");
    if (barras?.tipo === "barrasMes") {
      expect(barras.meses.map((m) => m.mes)).toEqual(["2026-07", "2026-08", "2026-09"]);
      const porCliente = (mes: string) => barras.meses.find((m) => m.mes === mes)!.porCliente;
      expect(porCliente("2026-07")).toEqual([{ cliente: "Zapflow Oy", base: 3020 }]);
      expect(porCliente("2026-08")).toEqual(
        expect.arrayContaining([
          { cliente: "Zapflow Oy", base: 1520 },
          { cliente: "Volta Cultural SL", base: 1020 },
        ]),
      );

      // El aviso de la caída de agosto (tono "atencion") va arriba; el de "Sin Volta…" (tono
      // "info") se queda como nota bajo la barra de meses, no como bloque `aviso` suelto.
      const avisoArriba = vista.arriba.find((b) => b.tipo === "aviso");
      expect(avisoArriba).toMatchObject({ tipo: "aviso", tono: "atencion" });
      if (avisoArriba?.tipo === "aviso") {
        expect(avisoArriba.texto).toContain("agosto");
        expect(avisoArriba.texto).toContain(eurosSinCentimos(1520));
      }
      expect(barras.notas?.some((n) => n.includes("Volta") && n.includes("14 %"))).toBe(true);
    }
  });

  it("mismas cifras que el bot: el bloque impuestos usa los mismos importes que trimestreCompleto", () => {
    const libro = libro2026();
    const ctx = ctxDe(libro);
    const vista = vistaTrimestre(ctx, 2026, 3);
    const tc = trimestreCompleto(libro, 2026, 3, HOY);

    const impuestosTab = vista.pestanas.find((p) => p.id === "impuestos")!;
    const impuestos = impuestosTab.bloques.find((b) => b.tipo === "impuestos");
    expect(impuestos?.tipo).toBe("impuestos");
    if (impuestos?.tipo !== "impuestos") throw new Error("sin bloque impuestos");
    const fila303 = impuestos.filas.find((f) => f.modelo === "303")!;
    const fila130 = impuestos.filas.find((f) => f.modelo === "130")!;
    expect(fila303.importe).toBe(tc.m303.c71);
    expect(fila130.importe).toBe(resultado130Mostrado(tc.m130.c07).aIngresar);
    expect(fila303.estado).toBe("calculado");
    expect(fila130.estado).toBe("calculado");
  });

  it("el 4T en curso (hoy 2026-12-04): desglose solo con octubre y noviembre, diciembre abierto, impuestos previstos", () => {
    const libro = libro2026();
    const ctx = ctxDe(libro);
    const vista = vistaTrimestre(ctx, 2026, 4);

    const desglose = vista.pestanas.find((p) => p.id === "limpio")!.bloques.find((b) => b.tipo === "desglose");
    expect(desglose?.tipo).toBe("desglose");
    if (desglose?.tipo === "desglose") {
      const facturadoLinea = desglose.lineas.find((l) => l.texto === "Facturado")!;
      // Solo octubre y noviembre: 3.060 + 3.060 = 6.120 €.
      expect(facturadoLinea.valor).toBe(6120);
      expect(facturadoLinea.origen).toHaveLength(2);
    }

    const barras = vista.pestanas.find((p) => p.id === "meses")!.bloques.find((b) => b.tipo === "barrasMes");
    if (barras?.tipo === "barrasMes") {
      const diciembre = barras.meses.find((m) => m.mes === "2026-12")!;
      expect(diciembre.abierto).toBe(true);
      expect(diciembre.porCliente).toEqual([]);
    }

    const impuestos = vista.pestanas.find((p) => p.id === "impuestos")!.bloques.find((b) => b.tipo === "impuestos");
    if (impuestos?.tipo === "impuestos") {
      // El 303 y el 130 llevan la previsión a fin de trimestre; el 349 es informativo y no se
      // previsiona (igual que en el texto del bot).
      expect(impuestos.filas.filter((f) => f.modelo === "303" || f.modelo === "130").every((f) => f.estado === "previsto")).toBe(true);
    }
  });

  it("los bloques pasan por JSON.stringify sin perder nada", () => {
    const vista = vistaTrimestre(ctxDe(libro2026()), 2026, 3);
    expect(JSON.parse(JSON.stringify(vista))).toEqual(vista);
  });

  it("el 1T de 2026 con el libro de 2025 vacío: sin dato del trimestre anterior, ni la frase ni las comparaciones lo mencionan", () => {
    // ctxDe() por defecto ya pone libroAnterior: libro2025Vacio() y un histórico con solo el 4T de
    // 2025: falta el 3T para aislar el 4T, y falta el 1T para el "mismo trimestre año anterior".
    const libro = libro2026();
    const vista = vistaTrimestre(ctxDe(libro), 2026, 1);

    expect(vista.frase).toBe(`Facturaste ${eurosSinCentimos(9060)}.`);
    expect(vista.datos.pct_trimestre_anterior).toBeNull();
    expect(vista.datos.pct_mismo_trimestre_anio_anterior).toBeNull();

    const cifra = vista.arriba.find((b) => b.tipo === "cifra" && b.titulo === "Facturado");
    expect(cifra).toMatchObject({ tipo: "cifra", comparaciones: [] });
  });

  it("el 1T de 2026 sí tiene dato del trimestre anterior cuando el histórico trae también el 3T de 2025", () => {
    const libro = libro2026();
    const ctx = ctxDe(libro, {
      historico: [
        { anio: 2025, trimestre: 3, ingresos_acumulados: 30000 },
        { anio: 2025, trimestre: 4, ingresos_acumulados: 46263.55 },
      ],
    });
    const vista = vistaTrimestre(ctx, 2026, 1);

    // 4T de 2025 aislado: 46.263,55 − 30.000 = 16.263,55 €.
    expect(vista.datos.pct_trimestre_anterior).not.toBeNull();
    expect(vista.frase).toContain("4T 2025");
  });

  it("el 4T de 2026, cerrado y sin presentar (hoy 2027-01-10): el plazo real, no «previsto»", () => {
    const libro = libro2026();
    const ctx: CtxVista = { ...ctxDe(libro), anio: 2026, hoy: "2027-01-10" };
    const vista = vistaTrimestre(ctx, 2026, 4);

    const impuestos = vista.pestanas.find((p) => p.id === "impuestos")!.bloques.find((b) => b.tipo === "impuestos");
    expect(impuestos?.tipo).toBe("impuestos");
    if (impuestos?.tipo === "impuestos") {
      expect(impuestos.plazo).not.toContain("previsto");
      expect(impuestos.plazo).toMatch(/Quedan \d+ días\.|Se presenta del/);
    }
  });
});

describe("vistaPrevision", () => {
  it("con hoy 2026-12-04: real 32.520 €, diciembre previsto 3.060 € (Zapflow), total 35.580 €, −23 % frente a 2025", () => {
    const libro = libro2026();
    const ctx = ctxDe(libro);
    const vista = vistaPrevision(ctx, 2026);

    expect(vista.titulo).toBe("Tu previsión de 2026");
    expect(vista.datos.facturado_real).toBe(32520);
    expect(vista.datos.facturado_total).toBe(35580);
    expect(vista.datos.pct_anio_anterior).toBe(-23);

    const cifraTotal = vista.arriba.find((b) => b.tipo === "cifra" && b.titulo === "Facturarás");
    expect(cifraTotal).toMatchObject({ valor: 35580, aprox: true });
    expect((cifraTotal as { nota?: string }).nota).toContain(eurosSinCentimos(3060));

    const meses = vista.pestanas.find((p) => p.id === "meses")!.bloques.find((b) => b.tipo === "barrasMes");
    expect(meses?.tipo).toBe("barrasMes");
    if (meses?.tipo === "barrasMes") {
      expect(meses.notas?.some((n) => n.includes("Zapflow") && n.includes(eurosSinCentimos(3060)))).toBe(true);
    }

    const renta = rentaDelAnio(libro, HOY);
    const cifraRenta = vista.pestanas.find((p) => p.id === "renta")!.bloques.find((b) => b.tipo === "cifra" && b.titulo.startsWith("Renta"));
    expect(cifraRenta).toMatchObject({ valor: renta.resultado });
  });

  it("la barra de diciembre lleva la factura prevista de Zapflow, marcada como estimada (hoy 2026-12-04)", () => {
    const libro = libro2026();
    const ctx = ctxDe(libro);
    const vista = vistaPrevision(ctx, 2026);

    const barras = vista.pestanas.find((p) => p.id === "meses")!.bloques.find((b) => b.tipo === "barrasMes");
    expect(barras?.tipo).toBe("barrasMes");
    if (barras?.tipo === "barrasMes") {
      const diciembre = barras.meses.find((m) => m.mes === "2026-12")!;
      expect(diciembre.estimado).toBe(true);
      expect(diciembre.porCliente).toEqual([{ cliente: "Zapflow Oy", base: 3060 }]);
    }
  });

  it("para un año cerrado no añade meses estimados ni notas de previsión", () => {
    const libro2025 = libroDe(2025, [zapflow("1", "2025-05-16", 3000)]);
    const ctx: CtxVista = { anio: 2025, hoy: HOY, libro: libro2025, libroAnterior: null, historico: [] };
    const vista = vistaPrevision(ctx, 2025);
    expect(vista.titulo).toBe("Tu 2025");
    const barras = vista.pestanas.find((p) => p.id === "meses")!.bloques.find((b) => b.tipo === "barrasMes");
    expect(barras?.tipo).toBe("barrasMes");
    if (barras?.tipo === "barrasMes") expect(barras.notas).toBeUndefined();
  });

  it("los bloques pasan por JSON.stringify sin perder nada", () => {
    const vista = vistaPrevision(ctxDe(libro2026()), 2026);
    expect(JSON.parse(JSON.stringify(vista))).toEqual(vista);
  });
});

describe("barrasMes.notas (avisos y supuestos, bajo la barra de meses)", () => {
  it("el aviso «Sin Volta…» del 3T va a las notas de «Meses», no queda como aviso suelto en ningún sitio", () => {
    const vista = vistaTrimestre(ctxDe(libro2026()), 2026, 3);
    const todosLosAvisos = [...vista.arriba, ...vista.pestanas.flatMap((p) => p.bloques)].filter((b) => b.tipo === "aviso");
    expect(todosLosAvisos.some((a) => a.tipo === "aviso" && a.texto.includes("Volta"))).toBe(false);

    const meses = vista.pestanas.find((p) => p.id === "meses")!.bloques.find((b) => b.tipo === "barrasMes");
    expect(meses?.tipo).toBe("barrasMes");
    if (meses?.tipo === "barrasMes") expect(meses.notas?.some((n) => n.includes("Volta") && n.includes("14 %"))).toBe(true);
  });

  it("la previsión de diciembre (Zapflow) va a las notas de «Meses», ya no como bloque «supuestos»", () => {
    const vista = vistaPrevision(ctxDe(libro2026()), 2026);
    const meses = vista.pestanas.find((p) => p.id === "meses")!.bloques.find((b) => b.tipo === "barrasMes");
    expect(meses?.tipo).toBe("barrasMes");
    if (meses?.tipo === "barrasMes") expect(meses.notas?.some((n) => n.includes("Zapflow") && n.includes(eurosSinCentimos(3060)))).toBe(true);
  });
});

describe("bolsilloMes con prevision", () => {
  it("sin prev da lo mismo que antes", () => {
    const libro = libro2026();
    expect(bolsilloMes(libro, "2026-10")).toEqual(bolsilloMes(libro, "2026-10", undefined));
  });

  it("con prev, un mes sin facturas reales lleva la factura prevista", () => {
    const libro = libro2026();
    const prev = prevision(libro, "2026-12-31", HOY);
    const sinPrev = bolsilloMes(libro, "2026-12");
    const conPrev = bolsilloMes(libro, "2026-12", prev);
    expect(sinPrev.facturado).toBe(0);
    expect(conPrev.facturado).toBe(3060);
  });
});

describe("escenarioObjetivo", () => {
  it("con delta 0 da b.alMes", () => {
    const b: Bolsillo = { facturado: 1000, gastos: 100, cuota: 300, irpf: 100, teQueda: 500, alMes: 500, meses: [] };
    expect(escenarioObjetivo(b, 0)).toBe(500);
  });

  it("con un delta positivo suma el 80 % libre", () => {
    const b: Bolsillo = { facturado: 1000, gastos: 100, cuota: 300, irpf: 100, teQueda: 500, alMes: 500, meses: [] };
    expect(escenarioObjetivo(b, 1000)).toBe(1300);
  });
});

describe("vistaObjetivo", () => {
  it("sin objetivo, solo trae el aviso de cómo ponerlo, sin pestañas", () => {
    const libro = libro2026();
    const vista = vistaObjetivo(ctxDe(libro), 2026);
    expect(vista.arriba).toHaveLength(1);
    expect(vista.pestanas).toEqual([]);
    expect(vista.arriba[0]).toMatchObject({ tipo: "aviso" });
    expect((vista.arriba[0] as { texto: string }).texto).toContain("/ajustes objetivo");
  });

  it("el escenario del cliente nuevo siempre da llega: true (cuando hace falta)", () => {
    for (const objetivo of [3000, 50000]) {
      const libro = libroDe(2026, FACTURAS_2026, [], { ajustes: ajustes({ objetivo_neto_mensual: objetivo }) });
      const vista = vistaObjetivo(ctxDe(libro), 2026);
      const escenarios = vista.arriba.find((b) => b.tipo === "escenarios");
      expect(escenarios?.tipo).toBe("escenarios");
      if (escenarios?.tipo === "escenarios") {
        const destacado = escenarios.filas.find((f) => f.destacado);
        expect(destacado?.llega).toBe(true);
      }
    }
  });

  it("si ya se llega al objetivo, sin el escenario del cliente nuevo", () => {
    const libro = libroDe(2026, FACTURAS_2026, [], { ajustes: ajustes({ objetivo_neto_mensual: 10 }) });
    const vista = vistaObjetivo(ctxDe(libro), 2026);
    expect(vista.frase).toBe("Ya llegas a tu objetivo.");
    const escenarios = vista.arriba.find((b) => b.tipo === "escenarios");
    expect(escenarios?.tipo).toBe("escenarios");
    if (escenarios?.tipo === "escenarios") {
      expect(escenarios.filas.some((f) => f.texto.includes("cliente nuevo"))).toBe(false);
      expect(escenarios.filas.find((f) => f.destacado)).toBeUndefined();
    }
  });

  it("una sola cuenta: la Y de la frase es la misma que la del escenario «cliente nuevo» (y sigue dando llega: true)", () => {
    const objetivo = 3000;
    const libro = libroDe(2026, FACTURAS_2026, [], { ajustes: ajustes({ objetivo_neto_mensual: objetivo }) });
    const ctx = ctxDe(libro);
    const vista = vistaObjetivo(ctx, 2026);

    // El mismo cálculo que hace vistaObjetivo, para comprobar que la frase y el escenario citan
    // la misma Y (y no dos redondeos distintos, como antes).
    const periodo = mesesCerrados(2026, null, HOY);
    const b = bolsillo(libro, periodo);
    const facturadoAlMes = round2(b.facturado / Math.max(1, b.meses.length));
    const facturacionNecesaria = facturacionParaObjetivo(b, objetivo);
    const incrementoEsperado = Math.ceil(Math.max(0, facturacionNecesaria - facturadoAlMes) / 50) * 50;

    expect(vista.frase).toContain(`tendrías que facturar unos ${eurosSinCentimos(incrementoEsperado)} más al mes`);

    const escenarios = vista.arriba.find((bl) => bl.tipo === "escenarios");
    expect(escenarios?.tipo).toBe("escenarios");
    if (escenarios?.tipo !== "escenarios") throw new Error("sin bloque escenarios");
    const clienteNuevo = escenarios.filas.find((f) => f.destacado)!;
    expect(clienteNuevo.texto).toBe(`Un cliente nuevo de ${eurosSinCentimos(incrementoEsperado)} al mes`);
    expect(clienteNuevo.llega).toBe(true);
  });

  it("los bloques pasan por JSON.stringify sin perder nada", () => {
    const libro = libroDe(2026, FACTURAS_2026, [], { ajustes: ajustes({ objetivo_neto_mensual: 3000 }) });
    const vista = vistaObjetivo(ctxDe(libro), 2026);
    expect(JSON.parse(JSON.stringify(vista))).toEqual(vista);
  });
});
