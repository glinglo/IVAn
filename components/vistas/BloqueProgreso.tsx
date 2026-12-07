import { Meter } from "@glinglo/vela-ds";
import { eurosSinCentimos } from "@/lib/fiscal";
import type { Bloque } from "@/lib/vistas";

export function BloqueProgreso({ bloque }: { bloque: Extract<Bloque, { tipo: "progreso" }> }) {
  const pctTxt = Math.round((bloque.actual / bloque.objetivo) * 100);
  const etiqueta = `${pctTxt} % de tu objetivo de ${eurosSinCentimos(bloque.objetivo)} al mes`;
  return (
    <div className="flex flex-col gap-1">
      <Meter
        aria-label={etiqueta}
        value={Math.max(0, Math.min(1, bloque.actual / bloque.objetivo))}
        tone={bloque.actual >= bloque.objetivo ? "success" : "brand"}
      />
      <span className="text-caption text-tertiary">{etiqueta}</span>
    </div>
  );
}
