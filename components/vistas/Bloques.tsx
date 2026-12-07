import { Card } from "@glinglo/vela-ds";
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

/** Recorre la lista de `Bloque` de una `VistaCompuesta` y pinta el componente de cada tipo, cada
 * uno en su `Card`. Un `aviso` no lleva tarjeta propia: ya es una tarjeta (`NoticeCard`). */
export function Bloques({ bloques }: { bloques: Bloque[] }) {
  return (
    <div className="flex flex-col gap-4">
      {bloques.map((bloque, i) => {
        switch (bloque.tipo) {
          case "cifra":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueCifra bloque={bloque} />
              </Card>
            );
          case "barrasMes":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueBarrasMes bloque={bloque} />
              </Card>
            );
          case "desglose":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueDesglose bloque={bloque} />
              </Card>
            );
          case "aviso":
            return <BloqueAviso key={i} bloque={bloque} />;
          case "impuestos":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueImpuestos bloque={bloque} />
              </Card>
            );
          case "anioAnio":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueAnioAnio bloque={bloque} />
              </Card>
            );
          case "progreso":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueProgreso bloque={bloque} />
              </Card>
            );
          case "escenarios":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueEscenarios bloque={bloque} />
              </Card>
            );
          case "supuestos":
            return (
              <Card key={i} className="p-4 lg:p-6">
                <BloqueSupuestos bloque={bloque} />
              </Card>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
