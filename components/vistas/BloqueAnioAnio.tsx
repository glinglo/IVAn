"use client";

import { BarChart } from "@glinglo/vela-ds";
import { eurosSinCentimos } from "@/lib/fiscal";
import type { Bloque } from "@/lib/vistas";

export function BloqueAnioAnio({ bloque }: { bloque: Extract<Bloque, { tipo: "anioAnio" }> }) {
  const data = bloque.anios.map((a) => ({ label: String(a.anio), values: [a.valor], pending: a.estimado }));
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-eyebrow text-tertiary">Año a año</h3>
      <BarChart
        data={data}
        series={[{ name: "Facturado", color: "var(--color-chart-primary)" }]}
        formatValue={eurosSinCentimos}
        pendingLabel="previsto"
        aria-label="Facturado de cada año"
      />
      {bloque.nota && <p className="text-body text-tertiary">{bloque.nota}</p>}
    </div>
  );
}
