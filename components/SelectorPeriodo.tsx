"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Dropdown } from "@glinglo/vela-ds";
import { useResultadosTransition } from "./BloqueResultados";

/** Selector único de periodo (año o trimestre), en vez del desplegable del año y el `Periodo` de
 * trimestres por separado. `anios` son los años con datos, de más a menos reciente (p. ej. de
 * `rangoAniosDesde`); para el año en curso solo se ofrecen los trimestres ya empezados. */
export function SelectorPeriodo({
  anio,
  periodo,
  anios,
  anioActual,
  tHoy,
  etiqueta,
}: {
  anio: number;
  periodo: number | null;
  anios: number[];
  anioActual: number;
  tHoy: number;
  etiqueta: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const transicion = useResultadosTransition();

  const valorActual = periodo === null ? String(anio) : `${anio}-${periodo}`;
  const opciones = anios.flatMap((a) => {
    const maxT = a === anioActual ? tHoy : 4;
    return [
      { value: String(a), label: a === anio && periodo === null ? etiqueta : `Año ${a}` },
      ...Array.from({ length: maxT }, (_, i) => i + 1).map((t) => ({
        value: `${a}-${t}`,
        label: a === anio && periodo === t ? etiqueta : `${t}T ${a}`,
      })),
    ];
  });

  const navegar = (value: string) => {
    const [a, t] = value.split("-");
    const params = new URLSearchParams(sp.toString());
    params.set("anio", a);
    if (t) params.set("periodo", t);
    else params.delete("periodo");
    const ruta = `${pathname}?${params.toString()}`;
    if (transicion) transicion.startTransition(() => router.push(ruta));
    else router.push(ruta);
  };

  // `placeholder` es una red de seguridad: si `anio` no estuviera en `anios` (no debería, las
  // páginas redirigen antes a un año con datos), el desplegable enseña la etiqueta en vez del
  // «Select an option» de Vela.
  return <Dropdown aria-label="Periodo" value={valorActual} placeholder={etiqueta} options={opciones} onSelect={(o) => navegar(o.value)} />;
}
