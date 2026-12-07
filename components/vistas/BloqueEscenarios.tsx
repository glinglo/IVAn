import { Badge } from "@glinglo/vela-ds";
import { eurosSinCentimos, pct } from "@/lib/fiscal";
import type { Bloque } from "@/lib/vistas";

export function BloqueEscenarios({ bloque }: { bloque: Extract<Bloque, { tipo: "escenarios" }> }) {
  return (
    <div className="flex flex-col gap-3">
      {bloque.filas.map((e) => (
        <div
          key={e.texto}
          className={`flex flex-col gap-1 p-3 rounded-control border border-separator ${e.destacado ? "border-l-2 border-l-accent" : ""}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-body font-medium">{e.texto}</span>
            {e.llega && <Badge type="success">Llega al objetivo</Badge>}
          </div>
          <span className="text-caption text-tertiary">
            Te quedarían {eurosSinCentimos(e.teQuedaAlMes)} al mes ({e.pctObjetivo} % del objetivo)
            {e.dependenciaPct !== null ? ` · ${pct(Math.round(e.dependenciaPct * 100))} de un cliente` : ""}
          </span>
        </div>
      ))}
      <p className="text-caption text-tertiary">{bloque.nota}</p>
    </div>
  );
}
