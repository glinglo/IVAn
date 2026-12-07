import type { ReactNode } from "react";
import { Card, Grid, GridCell } from "@glinglo/vela-ds";
import type { Bloque } from "@/lib/vistas";
import { BloqueCifra } from "./BloqueCifra";
import { BloqueAviso } from "./BloqueAviso";
import { BloqueEscenarios } from "./BloqueEscenarios";

type Cifra = Extract<Bloque, { tipo: "cifra" }>;

/** Pinta los bloques de `arriba` (la respuesta: frase + una o dos cifras clave). Agrupa las
 * cifras consecutivas en una "racha": una cifra con `progreso` siempre cierra la racha justo
 * después de ella (es la protagonista, nunca comparte celda con lo que venga detrás), así que
 * puede ser la última de un grupo pero nunca una cifra de en medio. Una racha de 1 cifra va sola,
 * en su `Card`, en `text-display`; de 2 o más, en `Grid`/`GridCell`, en `text-metric` (el `Meter`
 * de la que lo lleve, pegado dentro de su propia celda). Un `aviso` se pinta tal cual (sin
 * `Card`); un `escenarios`, en su `Card`. */
export function Arriba({ bloques }: { bloques: Bloque[] }) {
  const elementos: ReactNode[] = [];
  let racha: Cifra[] = [];

  const flush = (clave: string) => {
    if (racha.length === 0) return;
    if (racha.length === 1) {
      elementos.push(
        <Card key={clave} className="p-4 lg:p-6">
          <BloqueCifra bloque={racha[0]} tamano="display" />
        </Card>,
      );
    } else {
      const columnas: 2 | 3 = racha.length === 2 ? 2 : 3;
      elementos.push(
        <Grid key={clave} columns={columnas}>
          {racha.map((cifra, j) => (
            <GridCell key={j} className="lg:p-6">
              <BloqueCifra bloque={cifra} tamano="metrica" />
            </GridCell>
          ))}
        </Grid>,
      );
    }
    racha = [];
  };

  bloques.forEach((bloque, i) => {
    if (bloque.tipo === "cifra") {
      racha.push(bloque);
      if (bloque.progreso) flush(`racha-${i}`); // cierra justo después de la protagonista
      return;
    }
    flush(`racha-${i}`);
    switch (bloque.tipo) {
      case "aviso":
        elementos.push(<BloqueAviso key={i} bloque={bloque} />);
        break;
      case "escenarios":
        elementos.push(
          <Card key={i} className="p-4 lg:p-6">
            <BloqueEscenarios bloque={bloque} />
          </Card>,
        );
        break;
      default:
        break;
    }
  });
  flush("racha-final");

  return <div className="flex flex-col gap-4">{elementos}</div>;
}
