"use client";

import { BarChart } from "@glinglo/vela-ds";
import { eurosSinCentimos, nombreMes } from "@/lib/fiscal";
import type { Bloque } from "@/lib/vistas";

const COLORES = [
  "var(--color-chart-primary)",
  "var(--color-gray-500)",
  "var(--color-gray-400)",
  "var(--color-gray-300)",
  "var(--color-gray-200)",
];

/** Barras por mes, apiladas por cliente (un color por cliente, en el orden en que aparecen). */
export function BloqueBarrasMes({ bloque }: { bloque: Extract<Bloque, { tipo: "barrasMes" }> }) {
  const clientes = [...new Set(bloque.meses.flatMap((m) => m.porCliente.map((c) => c.cliente)))];
  const series = clientes.map((cliente, i) => ({ name: cliente, color: COLORES[i % COLORES.length] }));
  const data = bloque.meses.map((m) => ({
    label: nombreMes(`${m.mes}-01`).slice(0, 3),
    values: clientes.map((cliente) => m.porCliente.find((c) => c.cliente === cliente)?.base ?? null),
    pending: m.abierto || m.estimado,
  }));
  const algunEstimado = bloque.meses.some((m) => m.estimado);

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-eyebrow text-tertiary">{bloque.titulo}</h3>
      <BarChart
        data={data}
        series={series}
        stacked
        legend={series.length > 1}
        formatValue={eurosSinCentimos}
        pendingLabel={algunEstimado ? "previsto" : "mes abierto"}
        aria-label={bloque.titulo}
      />
      {bloque.notas && bloque.notas.length > 0 && (
        <ul className="flex flex-col gap-1 text-body text-tertiary list-disc list-inside">
          {bloque.notas.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
