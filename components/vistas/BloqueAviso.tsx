import { NoticeCard } from "@glinglo/vela-ds";
import type { NoticeCardVariant } from "@glinglo/vela-ds";
import type { Bloque } from "@/lib/vistas";

const VARIANTE: Record<Extract<Bloque, { tipo: "aviso" }>["tono"], NoticeCardVariant> = {
  atencion: "urgent",
  info: "info",
  bien: "brand",
};

export function BloqueAviso({ bloque }: { bloque: Extract<Bloque, { tipo: "aviso" }> }) {
  return <NoticeCard variant={VARIANTE[bloque.tono]} title={bloque.texto} />;
}
