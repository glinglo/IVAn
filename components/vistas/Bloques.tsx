import type { ReactNode } from "react";
import { Card } from "@glinglo/vela-ds";
import type { Bloque } from "@/lib/vistas";
import { BloqueCifra } from "./BloqueCifra";
import { BloqueBarrasMes } from "./BloqueBarrasMes";
import { BloqueDesglose } from "./BloqueDesglose";
import { BloqueAviso } from "./BloqueAviso";
import { BloqueImpuestos } from "./BloqueImpuestos";
import { BloqueAnioAnio } from "./BloqueAnioAnio";
import { BloqueEscenarios } from "./BloqueEscenarios";

/** Pinta los bloques de una pestaña (nunca más de uno en la práctica, con este diseño). Cada
 * bloque en su `Card`, salvo un `aviso`, que ya es una tarjeta (`NoticeCard`). */
export function Bloques({ bloques }: { bloques: Bloque[] }) {
  const elementos: ReactNode[] = bloques.map((bloque, i) => {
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
      case "escenarios":
        return (
          <Card key={i} className="p-4 lg:p-6">
            <BloqueEscenarios bloque={bloque} />
          </Card>
        );
      default:
        return null;
    }
  });

  return <div className="flex flex-col gap-4">{elementos}</div>;
}
