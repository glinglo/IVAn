"use client";

import { BarChart } from "@glinglo/vela-ds";
import { eurosSinCentimos, nombreMes } from "@/lib/fiscal";
import type { MesPeriodo } from "@/lib/negocio";

const ALTO_BARRAS = 150;
// Reserva bajo las barras para las etiquetas de los meses: gap-2 (8px) + text-caption (16px),
// las mismas clases que usa el BarChart de Vela por dentro.
const RESERVA_ETIQUETAS = 24;

/** «Te queda cada mes»: el `BarChart` de Vela (con su línea de referencia del objetivo) más la
 * etiqueta «Objetivo X €», que Vela no pinta. */
export function GraficoTeQueda({
  meses,
  valores,
  objetivo,
  ariaLabel,
}: {
  meses: MesPeriodo[];
  valores: number[];
  objetivo: number | null;
  ariaLabel: string;
}) {
  const max = Math.max(1, objetivo ?? 0, ...valores);
  const alturaObjetivo = objetivo != null ? Math.min(ALTO_BARRAS, Math.max(0, (objetivo / max) * ALTO_BARRAS)) : null;

  return (
    // pt-6: hueco para la etiqueta del objetivo cuando queda por encima de todas las barras (si no,
    // se monta sobre el título de la tarjeta, que va justo encima).
    <div className="relative pt-6">
      <BarChart
        data={meses.map((m, i) => ({ label: nombreMes(`${m.mes}-01`).slice(0, 3), values: [valores[i]], pending: m.abierto }))}
        series={[{ name: "Te queda", color: "var(--color-chart-primary)" }]}
        max={max}
        average={objetivo ?? undefined}
        height={ALTO_BARRAS}
        formatValue={eurosSinCentimos}
        pendingLabel="mes abierto"
        aria-label={ariaLabel}
      />
      {alturaObjetivo !== null && (
        <span
          className="pointer-events-none absolute left-0 bg-card px-1 text-caption font-semibold text-nav-item-active"
          style={{ bottom: RESERVA_ETIQUETAS + alturaObjetivo, transform: "translateY(-100%)" }}
        >
          Objetivo {eurosSinCentimos(objetivo!)}
        </span>
      )}
    </div>
  );
}
