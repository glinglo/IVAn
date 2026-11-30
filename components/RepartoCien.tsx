"use client";

import { StackedBar } from "@glinglo/vela-ds";
import { eurosSinCentimos } from "@/lib/fiscal";

/** «De cada 100 € que facturas»: el `format` de `StackedBar` es una función, y no se puede pasar
 * del servidor al cliente, así que este componente (de cliente) es quien se la da. */
export function RepartoCien({ parts, ariaLabel }: { parts: { value: number; color: string; label: string }[]; ariaLabel: string }) {
  return <StackedBar aria-label={ariaLabel} legend format={eurosSinCentimos} parts={parts} />;
}
