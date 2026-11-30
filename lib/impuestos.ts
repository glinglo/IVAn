// Textos y comprobaciones de la pantalla de Impuestos que no son del cálculo fiscal (eso sigue en
// lib/calculo.ts): el saldo de IVA a compensar que arrastró la gestoría, las frases del porqué y
// las filas de la tabla de «Presentaciones» (comparte lib/impuestos.ts con el bot y con la pantalla).

import { modelo130, modelo303, modelo349, modelo390 } from "./calculo";
import { euros, round2, trimestreDe } from "./fiscal";
import type { Casillas303, Libro, Presentacion } from "./libro";

export function frase303(c71: number): string {
  if (c71 === 0) return "Lo que cobras de IVA y lo que deduces se compensan";
  if (c71 > 0) return "IVA cobrado menos el deducible";
  return "Te sale a favor: queda para compensar";
}

export function frase130(c07: number, t: number): string {
  if (c07 <= 0) {
    return t === 1
      ? "Tus gastos superan el 20 % de tu rendimiento del 1T"
      : `Lo pagado de 1T a ${t - 1}T ya cubre el 20 % de tu rendimiento del año`;
  }
  return "20 % del rendimiento menos lo ya pagado y las retenciones";
}

export interface Resultado130Mostrado {
  /** La [19]: nunca negativa. */
  aIngresar: number;
  /** Si el resultado ([07], presentado o calculado) es negativo, cuánto se ha adelantado de más
   * (se recupera en la Renta, no en el 130). `null` si no es negativo. */
  adelantadoDeMas: number | null;
}

/** El 130 no sale a devolver: si el resultado es negativo, se presenta tal cual en la [07], pero lo
 * que de verdad se ingresa (la [19]) es 0,00 €. */
export function resultado130Mostrado(resultado: number): Resultado130Mostrado {
  return resultado < 0 ? { aIngresar: 0, adelantadoDeMas: round2(-resultado) } : { aIngresar: round2(resultado), adelantadoDeMas: null };
}

export interface SaldoFaltante {
  anio: number;
  trimestre: number;
  esperado: number;
  presentado: number;
  falta: number;
}

/**
 * El [110] esperado de cada 303 (salvo el primero de la serie, que se acepta tal cual: es el saldo
 * de antes de tener los datos) es el [87] del trimestre anterior, pero recalculado con el [110] que
 * tocaba (no el presentado, que puede traer de más): `min([110] presentada, esperado) − [78]`, más
 * lo que dejó «a compensar» ese trimestre (`max(0, −[71])`). Así un [110] inflado sin explicar (un
 * exceso que la gestoría no justifica) no se arrastra a los trimestres siguientes.
 *
 * Si un [110] presentado es menor que el esperado, la gestoría no arrastró ese saldo: devuelve el
 * primer trimestre donde falta y cuánto. Un [110] mayor no se avisa, solo lo que falta. Pura: recibe
 * los 303 presentados con sus casillas.
 */
export function saldoIvaCompensar(presentaciones303: Pick<Presentacion, "anio" | "trimestre" | "casillas">[]): SaldoFaltante | null {
  const ordenadas = [...presentaciones303]
    .filter((p): p is { anio: number; trimestre: number; casillas: Casillas303 } => !!p.casillas)
    .sort((a, b) => a.anio - b.anio || a.trimestre - b.trimestre);

  let esperado110: number | null = null;
  for (const p of ordenadas) {
    const c110 = p.casillas["110"] ?? 0;
    const c78 = p.casillas["78"] ?? 0;
    const c71 = p.casillas["71"] ?? 0;
    let corregido87: number;
    if (esperado110 === null) {
      corregido87 = round2(c110 - c78);
    } else {
      if (c110 < esperado110 - 0.01) {
        return { anio: p.anio, trimestre: p.trimestre, esperado: esperado110, presentado: c110, falta: round2(esperado110 - c110) };
      }
      corregido87 = round2(Math.min(c110, esperado110) - c78);
    }
    esperado110 = round2(corregido87 + Math.max(0, -c71));
  }
  return null;
}

// ---------- Filas de la tabla «Presentaciones» (Impuestos v4) ----------

export type ModeloImpuesto = "303" | "130" | "349" | "390";
export type EstadoPresentacion = "pendiente" | "pagado" | "compensar" | "sin_importe" | "informativa";

export interface FilaPresentacion {
  modelo: ModeloImpuesto;
  anio: number;
  /** 1-4, o 0 si es anual (el 390). */
  periodo: number;
  fecha: string | null;
  resultado: number | null;
  /** true en las filas pendientes: el importe es lo que calcula IVAn, no lo presentado de verdad. */
  calculado: boolean;
  estado: EstadoPresentacion;
  nota?: string;
  href: string;
}

const ORDEN_MODELO: Record<ModeloImpuesto, number> = { "303": 0, "130": 1, "349": 2, "390": 3 };
const hrefDe = (anio: number, periodo: number) => `/impuestos/${anio}/${periodo === 0 ? "390" : periodo}`;

/** Resultado a mostrar de una fila ya presentada: el importe presentado si lo hay, y si no (el 349
 * hoy siempre llega sin importe) lo que calcula IVAn con los datos de ese año, si los tiene. */
function resultadoPresentado(p: Presentacion, libro: Libro | undefined): number | null {
  if (p.modelo === "303") return p.importe ?? (libro ? modelo303(libro.datos, p.anio, p.trimestre).c71 : null);
  if (p.modelo === "130") {
    const base = p.importe ?? (libro ? modelo130(libro.datos, p.anio, p.trimestre).aIngresar : null);
    return base !== null ? resultado130Mostrado(base).aIngresar : null;
  }
  if (p.modelo === "349") {
    if (p.importe !== null) return p.importe;
    if (!libro) return null;
    const lineas = modelo349(libro.datos, p.anio, p.trimestre);
    return lineas.length ? round2(lineas.reduce((s, l) => s + l.base, 0)) : null;
  }
  return p.importe; // 390: el importe o null, sin calcularlo.
}

function estadoPresentado(modelo: ModeloImpuesto, resultado: number | null): EstadoPresentacion {
  if (modelo === "349" || modelo === "390") return "informativa";
  if (resultado === null) return "sin_importe";
  if (modelo === "303") return resultado > 0 ? "pagado" : resultado < 0 ? "compensar" : "sin_importe";
  return resultado > 0 ? "pagado" : "sin_importe"; // 130
}

/**
 * Las filas de la tabla «Presentaciones»: una por cada presentación de verdad, más las pendientes
 * del año en curso (y, en enero, del 4T y el 390 del año anterior) que IVAn puede calcular.
 * `librosPorAnio` son los `Libro` ya cargados (normalmente solo el año en curso, y el anterior en
 * enero): para los demás años solo se muestra lo presentado, tal cual. Pura.
 */
export function filasPresentaciones(presentaciones: Presentacion[], librosPorAnio: Map<number, Libro>, hoy: string): FilaPresentacion[] {
  const { anio: anioHoy, t: tHoy } = trimestreDe(hoy);
  const enEnero = hoy.slice(5, 7) === "01";
  const saldo = saldoIvaCompensar(presentaciones.filter((p) => p.modelo === "303"));

  const filas = new Map<string, FilaPresentacion>();

  for (const p of presentaciones) {
    const modelo = p.modelo as ModeloImpuesto;
    const libro = librosPorAnio.get(p.anio);
    const resultado = resultadoPresentado(p, libro);
    const nota =
      modelo === "303" && saldo && saldo.anio === p.anio && saldo.trimestre === p.trimestre
        ? `No arrastró ${euros(saldo.falta)} a tu favor`
        : undefined;
    filas.set(`${modelo}|${p.anio}|${p.trimestre}`, {
      modelo,
      anio: p.anio,
      periodo: p.trimestre,
      fecha: p.fecha,
      resultado,
      calculado: false,
      estado: estadoPresentado(modelo, resultado),
      nota,
      href: hrefDe(p.anio, p.trimestre),
    });
  }

  const aniosPendientes = enEnero ? [anioHoy - 1, anioHoy] : [anioHoy];
  for (const anio of aniosPendientes) {
    const libro = librosPorAnio.get(anio);
    if (!libro) continue;
    const esAnioAnterior = anio === anioHoy - 1;
    const trimestres = esAnioAnterior ? [4] : Array.from({ length: tHoy }, (_, i) => i + 1);

    for (const t of trimestres) {
      if (!filas.has(`303|${anio}|${t}`)) {
        filas.set(`303|${anio}|${t}`, {
          modelo: "303", anio, periodo: t, fecha: null, resultado: modelo303(libro.datos, anio, t).c71,
          calculado: true, estado: "pendiente", href: hrefDe(anio, t),
        });
      }
      if (!filas.has(`130|${anio}|${t}`)) {
        filas.set(`130|${anio}|${t}`, {
          modelo: "130", anio, periodo: t, fecha: null, resultado: resultado130Mostrado(modelo130(libro.datos, anio, t).aIngresar).aIngresar,
          calculado: true, estado: "pendiente", href: hrefDe(anio, t),
        });
      }
      if (!filas.has(`349|${anio}|${t}`)) {
        const lineas = modelo349(libro.datos, anio, t);
        if (lineas.length) {
          filas.set(`349|${anio}|${t}`, {
            modelo: "349", anio, periodo: t, fecha: null, resultado: round2(lineas.reduce((s, l) => s + l.base, 0)),
            calculado: true, estado: "pendiente", href: hrefDe(anio, t),
          });
        }
      }
    }

    const incluir390 = esAnioAnterior || tHoy === 4;
    if (incluir390 && !filas.has(`390|${anio}|0`)) {
      filas.set(`390|${anio}|0`, {
        modelo: "390", anio, periodo: 0, fecha: null, resultado: modelo390(libro.datos, anio).c86,
        calculado: true, estado: "pendiente", href: hrefDe(anio, 0),
      });
    }
  }

  const periodoOrden = (f: FilaPresentacion) => (f.periodo === 0 ? 4 : f.periodo);
  return [...filas.values()].sort(
    (a, b) => b.anio - a.anio || periodoOrden(b) - periodoOrden(a) || ORDEN_MODELO[a.modelo] - ORDEN_MODELO[b.modelo],
  );
}

/** «Pagado en {año}»: solo lo presentado de verdad (con fecha), nunca los pendientes que calcula
 * IVAn. El IVA solo cuenta cuando sale a ingresar (> 0); a compensar no es dinero pagado. */
export function pagadoDelAnio(filas: FilaPresentacion[], anio: number): { irpf: number; iva: number } {
  const presentadas = filas.filter((f) => f.anio === anio && !f.calculado);
  const irpf = round2(presentadas.filter((f) => f.modelo === "130").reduce((s, f) => s + (f.resultado ?? 0), 0));
  const iva = round2(presentadas.filter((f) => f.modelo === "303" && (f.resultado ?? 0) > 0).reduce((s, f) => s + (f.resultado ?? 0), 0));
  return { irpf, iva };
}

export interface FiltroPresentaciones {
  anio: number | "todos";
  modelo?: "iva" | "irpf" | "349";
  estado?: EstadoPresentacion;
}

/** Filtra las filas de `filasPresentaciones` por año, modelo (agrupado como en los desplegables de
 * la pantalla) y estado. Pura. */
export function filtrarPresentaciones(filas: FilaPresentacion[], filtro: FiltroPresentaciones): FilaPresentacion[] {
  return filas.filter((f) => {
    if (filtro.anio !== "todos" && f.anio !== filtro.anio) return false;
    if (filtro.modelo === "iva" && f.modelo !== "303" && f.modelo !== "390") return false;
    if (filtro.modelo === "irpf" && f.modelo !== "130") return false;
    if (filtro.modelo === "349" && f.modelo !== "349") return false;
    if (filtro.estado && f.estado !== filtro.estado) return false;
    return true;
  });
}
