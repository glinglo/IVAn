import { euros } from "@/lib/fiscal";
import type { Bloque } from "@/lib/vistas";

/** Una cifra grande con, opcionalmente, una nota y comparaciones con otros periodos. Datos puros:
 * nada de funciones (el `Bloque` ya viene serializado desde el servidor). */
export function BloqueCifra({ bloque }: { bloque: Extract<Bloque, { tipo: "cifra" }> }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-eyebrow text-tertiary">{bloque.titulo}</h3>
      <div className="flex items-baseline gap-2">
        <span className="text-display">
          {bloque.aprox ? "≈ " : ""}
          {euros(bloque.valor)}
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
    </div>
  );
}
