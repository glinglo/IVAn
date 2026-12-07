import { Badge, Button, PageHeader } from "@glinglo/vela-ds";
import { cargarCtxVista, cargarVista, vistaObjetivo, vistaPrevision, vistaTrimestre } from "@/lib/vistas";
import { hoyMadrid } from "@/lib/fiscal";
import { Arriba } from "@/components/vistas/Arriba";
import { Bloques } from "@/components/vistas/Bloques";
import { Pestanas } from "@/components/vistas/Pestanas";

/** "Creada el 04/12/2026 a las 18:32". */
function fechaHora(iso: string): string {
  const d = new Date(iso);
  const fecha = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  const hora = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(d);
  return `${fecha} a las ${hora}`;
}

export default async function VistaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await cargarVista(id);

  if (!v) {
    return (
      <div className="flex flex-col gap-4 items-start max-w-[640px] mx-auto w-full">
        <p className="text-body">Esta vista no existe.</p>
        <Button href="/" variant="secondary" size="sm">
          Ir a Inicio
        </Button>
      </div>
    );
  }

  const ctx = await cargarCtxVista(v.anio, hoyMadrid());
  const vista =
    v.tipo === "trimestre" ? vistaTrimestre(ctx, v.anio, v.trimestre ?? 1) : v.tipo === "prevision" ? vistaPrevision(ctx, v.anio) : vistaObjetivo(ctx, v.anio);

  return (
    <div className="flex flex-col gap-6 max-w-[640px] mx-auto w-full">
      {v.pregunta && <Badge type="tertiary" className="self-start">{v.pregunta}</Badge>}
      <PageHeader title={vista.titulo} subtitle={vista.periodo || undefined} />
      <p className="text-body">{vista.frase}</p>
      <Arriba bloques={vista.arriba} />
      {vista.pestanas.length > 0 && (
        <Pestanas
          pestanas={vista.pestanas.map((p) => ({ id: p.id, titulo: p.titulo, panel: <Bloques bloques={p.bloques} /> }))}
        />
      )}
      <p className="text-caption text-tertiary">Creada el {fechaHora(v.creada)} · cifras de hoy</p>
    </div>
  );
}
