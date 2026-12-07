import type { ReactNode } from "react";
import { Card, Grid, GridCell } from "@glinglo/vela-ds";
import type { Bloque } from "@/lib/vistas";
import { BloqueCifra } from "./BloqueCifra";
import { BloqueBarrasMes } from "./BloqueBarrasMes";
import { BloqueDesglose } from "./BloqueDesglose";
import { BloqueAviso } from "./BloqueAviso";
import { BloqueImpuestos } from "./BloqueImpuestos";
import { BloqueAnioAnio } from "./BloqueAnioAnio";
import { BloqueProgreso } from "./BloqueProgreso";
import { BloqueEscenarios } from "./BloqueEscenarios";
import { BloqueSupuestos } from "./BloqueSupuestos";

type Cifra = Extract<Bloque, { tipo: "cifra" }>;
type Progreso = Extract<Bloque, { tipo: "progreso" }>;

/** Una cifra clave, con su `progreso` (el `Meter` del objetivo) si viene justo detrás: así
 * «Hoy te queda limpio» y su barra de objetivo acaban en la misma celda, como en Inicio. */
interface Kpi {
  cifra: Cifra;
  progreso?: Progreso;
}

function contenidoKpi({ cifra, progreso }: Kpi) {
  return (
    <div className="flex flex-col gap-3">
      <BloqueCifra bloque={cifra} />
      {progreso && <BloqueProgreso bloque={progreso} />}
    </div>
  );
}

/** Agrupa cada `cifra` (con el `progreso` que la siga, si lo hay) en un `Kpi`; el resto de
 * bloques queda igual. Puro: solo reordena para pintar, no toca los datos de la vista. */
function agrupar(bloques: Bloque[]): (Kpi | Bloque)[] {
  const out: (Kpi | Bloque)[] = [];
  for (let i = 0; i < bloques.length; i++) {
    const b = bloques[i];
    if (b.tipo === "cifra") {
      const siguiente = bloques[i + 1];
      if (siguiente?.tipo === "progreso") {
        out.push({ cifra: b, progreso: siguiente });
        i++;
        continue;
      }
      out.push({ cifra: b });
      continue;
    }
    out.push(b);
  }
  return out;
}

const esKpi = (x: Kpi | Bloque): x is Kpi => "cifra" in x;

/** Recorre la lista de `Bloque` de una `VistaCompuesta`. Las cifras clave consecutivas (lo que el
 * plan llama «cifra doble») van juntas en un `Grid`/`GridCell`, como las KPI de Inicio; una cifra
 * sola queda en su propia `Card`. El resto de bloques, cada uno en su `Card`. Un `aviso` no lleva
 * tarjeta propia: ya es una tarjeta (`NoticeCard`). */
export function Bloques({ bloques }: { bloques: Bloque[] }) {
  const unidades = agrupar(bloques);
  const elementos: ReactNode[] = [];
  let grupo: Kpi[] = [];

  const flush = (clave: string) => {
    if (grupo.length === 0) return;
    if (grupo.length === 1) {
      elementos.push(
        <Card key={clave} className="p-4 lg:p-6">
          {contenidoKpi(grupo[0])}
        </Card>,
      );
    } else {
      const columnas: 2 | 3 = grupo.length === 2 ? 2 : 3;
      elementos.push(
        <Grid key={clave} columns={columnas}>
          {grupo.map((k, j) => (
            <GridCell key={j} className="lg:p-6">
              {contenidoKpi(k)}
            </GridCell>
          ))}
        </Grid>,
      );
    }
    grupo = [];
  };

  unidades.forEach((u, i) => {
    if (esKpi(u)) {
      grupo.push(u);
      return;
    }
    flush(`kpi-${i}`);
    const bloque = u;
    switch (bloque.tipo) {
      case "barrasMes":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueBarrasMes bloque={bloque} />
          </Card>,
        );
        break;
      case "desglose":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueDesglose bloque={bloque} />
          </Card>,
        );
        break;
      case "aviso":
        elementos.push(<BloqueAviso key={i} bloque={bloque} />);
        break;
      case "impuestos":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueImpuestos bloque={bloque} />
          </Card>,
        );
        break;
      case "anioAnio":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueAnioAnio bloque={bloque} />
          </Card>,
        );
        break;
      case "progreso":
        // Solo llega aquí un `progreso` sin `cifra` justo antes (no pasa en ninguna vista de hoy).
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueProgreso bloque={bloque} />
          </Card>,
        );
        break;
      case "escenarios":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueEscenarios bloque={bloque} />
          </Card>,
        );
        break;
      case "supuestos":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueSupuestos bloque={bloque} />
          </Card>,
        );
        break;
      default:
        break;
    }
  });
  flush("kpi-final");

  return <div className="flex flex-col gap-4">{elementos}</div>;
}
