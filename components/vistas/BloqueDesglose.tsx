"use client";

import { useState } from "react";
import { ListGroup, ListItem, Sheet } from "@glinglo/vela-ds";
import { euros } from "@/lib/fiscal";
import type { Bloque, LineaDesglose } from "@/lib/vistas";

/** Desglose de «te quedó limpio»: cada línea abre un `Sheet` con su origen (facturas, gastos,
 * meses de cuota…), con enlace al PDF cuando lo hay. */
export function BloqueDesglose({ bloque }: { bloque: Extract<Bloque, { tipo: "desglose" }> }) {
  const [abierta, setAbierta] = useState<LineaDesglose | null>(null);

  return (
    <div className="flex flex-col gap-2">
      <ListGroup label={bloque.titulo}>
        {bloque.lineas.map((l) => (
          <ListItem key={l.texto} title={l.texto} value={euros(l.valor)} chevron onClick={() => setAbierta(l)} />
        ))}
      </ListGroup>
      <p className="text-body font-semibold">{bloque.total.texto}</p>

      <Sheet open={!!abierta} onClose={() => setAbierta(null)} title={abierta?.texto ?? ""} closeLabel="Cerrar" side="right" size="md">
        <div className="flex flex-col gap-1">
          {abierta?.origen.map((o, i) =>
            o.href ? (
              <a
                key={i}
                href={o.href}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 py-2 border-b border-separator text-body text-link-secondary last:border-b-0"
              >
                <span>{o.texto}</span>
                <span>{euros(o.valor)}</span>
              </a>
            ) : (
              <div key={i} className="flex items-center justify-between gap-3 py-2 border-b border-separator text-body last:border-b-0">
                <span>{o.texto}</span>
                <span>{euros(o.valor)}</span>
              </div>
            ),
          )}
        </div>
      </Sheet>
    </div>
  );
}
