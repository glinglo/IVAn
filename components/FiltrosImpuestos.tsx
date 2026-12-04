"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Dropdown } from "@glinglo/vela-ds";

const MODELOS = [
  { value: "todos", label: "Todos los modelos" },
  { value: "iva", label: "IVA · 303 y 390" },
  { value: "irpf", label: "IRPF · 130" },
  { value: "349", label: "Intracomunitarias · 349" },
];

const ESTADOS = [
  { value: "todos", label: "Todos los estados" },
  { value: "pendiente", label: "Pendiente" },
  { value: "pagado", label: "Pagado" },
  { value: "compensar", label: "A compensar" },
  { value: "informativa", label: "Informativa" },
];

/** Los tres desplegables de la tabla «Presentaciones»: año, modelo y estado. Cambian `?anio=`,
 * `?modelo=` y `?estado=` en la URL. */
export function FiltrosImpuestos({ anio, anios, modelo, estado }: { anio: string; anios: number[]; modelo: string; estado: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const opcionesAnio = [{ value: "todos", label: "Todos los años" }, ...anios.map((a) => ({ value: String(a), label: String(a) }))];

  const navegar = (clave: "anio" | "modelo" | "estado", valor: string) => {
    const params = new URLSearchParams(sp.toString());
    if (valor === "todos") params.delete(clave);
    else params.set(clave, valor);
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
      <div className="flex flex-col gap-1">
        <label className="text-caption text-tertiary" id="filtro-anio-label">
          Año
        </label>
        <Dropdown aria-labelledby="filtro-anio-label" value={anio} options={opcionesAnio} onSelect={(o) => navegar("anio", o.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-tertiary" id="filtro-modelo-label">
          Modelo
        </label>
        <Dropdown aria-labelledby="filtro-modelo-label" value={modelo} options={MODELOS} onSelect={(o) => navegar("modelo", o.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-tertiary" id="filtro-estado-label">
          Estado
        </label>
        <Dropdown aria-labelledby="filtro-estado-label" value={estado} options={ESTADOS} onSelect={(o) => navegar("estado", o.value)} />
      </div>
    </div>
  );
}
