"use client";

import { useState } from "react";
import { Badge, Button } from "@glinglo/vela-ds";
import { eurosSinCentimos, pct } from "@/lib/fiscal";
import type { Bloque, Escenario } from "@/lib/vistas";

function Fila({ e, clientePrincipal }: { e: Escenario; clientePrincipal?: string }) {
  return (
    <div className={`flex flex-col gap-1 p-3 rounded-control border border-separator ${e.destacado ? "border-l-2 border-l-accent" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-body font-medium">{e.texto}</span>
        {e.llega && <Badge type="success">Llega al objetivo</Badge>}
      </div>
      <span className="text-caption text-tertiary">
        Te quedarían {eurosSinCentimos(e.teQuedaAlMes)} al mes ({e.pctObjetivo} % del objetivo)
      </span>
      {e.dependenciaPct !== null && (
        <span className="text-caption text-tertiary">
          {clientePrincipal ?? "Tu cliente principal"} sería el {pct(Math.round(e.dependenciaPct * 100))} de lo que facturas.
        </span>
      )}
    </div>
  );
}

/** El escenario destacado (o el primero, si ninguno lo es) bajo «El camino más corto»; el resto,
 * detrás de un botón para no abrumar con todos los caminos a la vez. */
export function BloqueEscenarios({ bloque }: { bloque: Extract<Bloque, { tipo: "escenarios" }> }) {
  const [abierto, setAbierto] = useState(false);
  const principal = bloque.filas.find((f) => f.destacado) ?? bloque.filas[0];
  const resto = bloque.filas.filter((f) => f !== principal);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-eyebrow text-tertiary">El camino más corto</h3>
      {principal && <Fila e={principal} clientePrincipal={bloque.clientePrincipal} />}
      {resto.length > 0 && (
        <>
          {abierto && (
            <div className="flex flex-col gap-3">
              {resto.map((e) => (
                <Fila key={e.texto} e={e} clientePrincipal={bloque.clientePrincipal} />
              ))}
            </div>
          )}
          <Button variant="secondary" size="lg" className="h-11 lg:h-10 w-full lg:w-auto" onClick={() => setAbierto((v) => !v)}>
            {abierto ? "Ver menos" : `Ver ${resto.length} caminos más`}
          </Button>
        </>
      )}
      <p className="text-caption text-tertiary">{bloque.nota}</p>
    </div>
  );
}
