import { ListGroup, ListItem } from "@glinglo/vela-ds";
import type { BadgeType } from "@glinglo/vela-ds";
import { euros, fechaES } from "@/lib/fiscal";
import type { Bloque, FilaImpuesto } from "@/lib/vistas";

const BADGE: Record<FilaImpuesto["estado"], { label: string; type: BadgeType }> = {
  presentado: { label: "Presentado", type: "success" },
  previsto: { label: "Previsto", type: "onhold" },
  calculado: { label: "Provisional", type: "onhold" },
};

export function BloqueImpuestos({ bloque }: { bloque: Extract<Bloque, { tipo: "impuestos" }> }) {
  return (
    <div className="flex flex-col gap-2">
      <ListGroup label={bloque.titulo}>
        {bloque.filas.map((f) => (
          <ListItem
            key={f.modelo}
            title={`Modelo ${f.modelo}`}
            description={f.fecha ? `${f.frase} · ${fechaES(f.fecha)}` : f.frase}
            value={euros(f.importe)}
            badge={BADGE[f.estado]}
          />
        ))}
      </ListGroup>
      {bloque.nota && <p className="text-body text-tertiary">{bloque.nota}</p>}
      {bloque.plazo && <p className="text-caption text-tertiary">{bloque.plazo}</p>}
    </div>
  );
}
