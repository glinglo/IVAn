import { Meter } from "@glinglo/vela-ds";
import { eurosSinCentimos } from "@/lib/fiscal";
import type { Bloque } from "@/lib/vistas";

/** Una cifra grande con, opcionalmente, una nota, comparaciones con otros periodos y el `Meter`
 * del objetivo pegado debajo. Datos puros: nada de funciones (el `Bloque` ya viene serializado
 * desde el servidor). `tamano` es una decisión de pintado de `Arriba.tsx` (sola vs. agrupada en un
 * `Grid`), no un dato de la vista. */
export function BloqueCifra({ bloque, tamano = "display" }: { bloque: Extract<Bloque, { tipo: "cifra" }>; tamano?: "display" | "metrica" }) {
  const progreso = bloque.progreso;
  const pctTxt = progreso ? Math.round((progreso.actual / progreso.objetivo) * 100) : 0;
  const etiquetaProgreso = progreso ? `${pctTxt} % de tu objetivo de ${eurosSinCentimos(progreso.objetivo)} al mes` : "";

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-eyebrow text-tertiary">{bloque.titulo}</h3>
      <div className="flex items-baseline gap-2">
        <span className={tamano === "metrica" ? "text-metric" : "text-display"}>
          {bloque.aprox ? "≈ " : ""}
          {eurosSinCentimos(bloque.valor)}
        </span>
        {bloque.unidad && <span className="text-body">{bloque.unidad}</span>}
      </div>
      {bloque.nota && <p className="text-body text-tertiary">{bloque.nota}</p>}
      {bloque.comparaciones && bloque.comparaciones.length > 0 && (
        <div className="flex gap-3 flex-wrap">
          {bloque.comparaciones.map((c) => (
            <span key={c.texto} className="text-caption text-tertiary">
              {c.texto}
              {c.pct !== null ? `: ${c.pct >= 0 ? "+" : ""}${c.pct} %` : ""}
            </span>
          ))}
        </div>
      )}
      {progreso && (
        <div className="flex flex-col gap-1">
          <Meter
            aria-label={etiquetaProgreso}
            value={Math.max(0, Math.min(1, progreso.actual / progreso.objetivo))}
            tone={progreso.actual >= progreso.objetivo ? "success" : "brand"}
          />
          <span className="text-caption text-tertiary">{etiquetaProgreso}</span>
        </div>
      )}
    </div>
  );
}
