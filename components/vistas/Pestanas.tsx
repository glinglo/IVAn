"use client";

import { useState, type ReactNode } from "react";
import { SegmentedControl } from "@glinglo/vela-ds";

export interface Pestana {
  id: string;
  titulo: string;
  panel: ReactNode;
}

/** Pestañas de una vista: el servidor ya pintó cada panel (nunca funciones); este componente
 * solo decide cuál se ve. Empieza en la primera. */
export function Pestanas({ pestanas }: { pestanas: Pestana[] }) {
  const [activa, setActiva] = useState(pestanas[0]?.id ?? "");
  if (pestanas.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        aria-label="Secciones de la vista"
        variant="tabs"
        options={pestanas.map((p) => ({ label: p.titulo, value: p.id }))}
        value={activa}
        onChange={setActiva}
      />
      {pestanas.find((p) => p.id === activa)?.panel}
    </div>
  );
}
