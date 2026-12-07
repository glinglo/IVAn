import type { Bloque } from "@/lib/vistas";

export function BloqueSupuestos({ bloque }: { bloque: Extract<Bloque, { tipo: "supuestos" }> }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-eyebrow text-tertiary">La previsión supone</h3>
      <ul className="flex flex-col gap-1 text-body list-disc list-inside">
        {bloque.lineas.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </div>
  );
}
