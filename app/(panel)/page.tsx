import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Badge, Card, Meter, PageHeader, Tooltip } from "@glinglo/vela-ds";
import { Landmark, Receipt, Target, TrendingDown, Users } from "lucide-react";
import { cargarAniosConDatos, cargarHistoricoIngresos, cargarLibro, comparativaAnual, contextoPasos, dependencia, siguientesPasos } from "@/lib/libro";
import { bolsillo, bolsilloMes, mesesCerrados, reparto100, saludNegocio, type IndicadorNegocio } from "@/lib/negocio";
import { clasificarAvisos } from "@/lib/inicio";
import { eurosSinCentimos, hoyMadrid, nombreMes, round2, trimestreDe } from "@/lib/fiscal";
import { SelectorPeriodo } from "@/components/SelectorPeriodo";
import { AvisosInicio } from "@/components/AvisosInicio";
import { PorHacerEscritorio } from "@/components/PorHacerEscritorio";
import { GraficoTeQueda } from "@/components/GraficoTeQueda";
import { RepartoCien } from "@/components/RepartoCien";

const BOT_URL = "https://t.me/Ivanelgestorbot";

const ICONO: Record<IndicadorNegocio["clave"], typeof Target> = {
  objetivo: Target,
  ritmo: TrendingDown,
  dependencia: Users,
  gastos: Receipt,
  impuestos: Landmark,
};

const TONO: Record<IndicadorNegocio["estado"], { bg: string; fg: string; badge?: "onhold" | "destructive" }> = {
  riesgo: { bg: "bg-badge-destructive", fg: "text-badge-destructive-fg", badge: "destructive" },
  atencion: { bg: "bg-badge-onhold", fg: "text-badge-onhold-fg", badge: "onhold" },
  info: { bg: "bg-badge-tertiary", fg: "text-badge-tertiary-fg" },
  bien: { bg: "bg-badge-success", fg: "text-badge-success-fg" },
};

const capitaliza = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function etiquetaMesesAbreviada(meses: { mes: string }[]): string {
  if (meses.length === 0) return "";
  if (meses.length === 1) return nombreMes(`${meses[0].mes}-01`);
  const ini = nombreMes(`${meses[0].mes}-01`).slice(0, 3);
  const fin = nombreMes(`${meses[meses.length - 1].mes}-01`).slice(0, 3);
  return `${ini}–${fin}`;
}

function textoRangoMeses(meses: { mes: string }[]): string {
  if (meses.length <= 1) return `en ${nombreMes(`${meses[0].mes}-01`)}`;
  return `de ${nombreMes(`${meses[0].mes}-01`)} a ${nombreMes(`${meses[meses.length - 1].mes}-01`)}`;
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ anio?: string; periodo?: string }> }) {
  const hoy = hoyMadrid();
  const anioActual = Number(hoy.slice(0, 4));
  const sp = await searchParams;
  const anio = Number(sp.anio ?? anioActual);
  const periodo = sp.periodo && ["1", "2", "3", "4"].includes(sp.periodo) ? Number(sp.periodo) : null;
  const tHoy = trimestreDe(hoy).t;

  const ctx = await contextoPasos(hoy);
  const [libro, anios, historico] = await Promise.all([
    anio === anioActual ? Promise.resolve(ctx.libro) : cargarLibro(anio),
    cargarAniosConDatos(anioActual),
    cargarHistoricoIngresos(),
  ]);

  // Un año sin facturas ni gastos en IVAn (p. ej. llegando desde el filtro de Impuestos, que admite
  // "todos" y años sin datos): el año en curso, no una pantalla vacía con el selector sin opción.
  if (anio !== anioActual && !anios.includes(anio)) redirect("/");

  const pasos = siguientesPasos(ctx);
  const { destacado, resto } = clasificarAvisos(pasos, hoy);
  const cookieStore = await cookies();
  const ocultaCookie = cookieStore.get("ivan_aviso_oculto")?.value;
  const ocultoHoy = !!destacado && ocultaCookie === `${destacado.clave}:${hoy}`;

  const periodoMeses = mesesCerrados(anio, periodo, hoy);
  const b = bolsillo(libro, periodoMeses);
  const objetivo = libro.ajustes.objetivo_neto_mensual;
  const reparto = reparto100(b);

  const comparativa = periodo === null ? comparativaAnual(libro, historico, hoy) : null;
  const dep = dependencia(libro);
  const indicadores = saludNegocio({ libro, bolsillo: b, objetivo, comparativa, dependencia: dep, hoy });
  const aRevisar = indicadores.filter((i) => i.estado !== "bien");
  const bien = indicadores.filter((i) => i.estado === "bien");

  const etiquetaSelector = `${periodo === null ? `Año ${anio}` : `${periodo}T ${anio}`} · ${etiquetaMesesAbreviada(periodoMeses)}`;
  const selector = <SelectorPeriodo anio={anio} periodo={periodo} anios={anios} anioActual={anioActual} tHoy={tHoy} etiqueta={etiquetaSelector} />;

  const cerrados = periodoMeses.filter((m) => !m.abierto);
  const mejorMes = cerrados.length
    ? cerrados.reduce((mejor, m) => {
        const porMes = bolsilloMes(libro, m.mes);
        return porMes.teQueda > mejor.teQueda ? { mes: m.mes, teQueda: porMes.teQueda } : mejor;
      }, { mes: cerrados[0].mes, teQueda: -Infinity })
    : null;

  const pctObjetivo = objetivo ? Math.round((b.alMes / objetivo) * 100) : null;

  const mesActual = capitaliza(nombreMes(`${hoy.slice(0, 7)}-01`));

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Tu negocio"
        subtitle="Lo que facturas, lo que gastas y lo que te queda limpio"
        actions={<div className="hidden lg:block">{selector}</div>}
      />
      <div className="lg:hidden">{selector}</div>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6 lg:items-start">
        <div className="flex flex-col gap-4 lg:col-span-1">
          <div className="lg:hidden">
            <AvisosInicio destacado={destacado} resto={resto} ocultoHoy={ocultoHoy} hoy={hoy} />
          </div>

          <Card className="p-4 lg:p-6 gap-5">
            <div className="flex flex-col lg:flex-row gap-5">
              <div className="flex flex-col gap-2 lg:basis-1/2">
                <div className="flex items-center gap-2">
                  <h3 className="text-eyebrow text-tertiary">Te queda limpio</h3>
                  <Tooltip content="Lo que entra menos lo que sale de tu cuenta: gastos, cuota de autónomo e IRPF (el 20 % de tu beneficio, lo que va al 130). Sin el ajuste de la Renta.">
                    <button type="button" aria-label="Qué cuenta en «Te queda limpio»" className="text-tertiary">
                      ⓘ
                    </button>
                  </Tooltip>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-display">{eurosSinCentimos(b.alMes)}</span>
                  <span className="text-body">al mes</span>
                </div>
                <p className="text-body">
                  {eurosSinCentimos(b.teQueda)} {textoRangoMeses(periodoMeses)}, ya restados gastos, cuota de autónomo e IRPF.
                </p>
                {objetivo ? (
                  <div className="flex flex-col gap-1">
                    <Meter
                      aria-label={`${pctObjetivo} % de tu objetivo de ${eurosSinCentimos(objetivo)} al mes`}
                      value={Math.max(0, Math.min(1, b.alMes / objetivo))}
                      tone={b.alMes >= objetivo ? "success" : "brand"}
                    />
                    <div className="flex items-center justify-between text-caption">
                      <span className="text-tertiary">{pctObjetivo} % de tu objetivo de {eurosSinCentimos(objetivo)} al mes</span>
                      {b.alMes >= objetivo ? (
                        <span className="text-alert-success-fg font-medium">Lo cumples</span>
                      ) : (
                        <span className="text-secondary font-medium">Faltan {eurosSinCentimos(round2(objetivo - b.alMes))}</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <a href={BOT_URL} target="_blank" rel="noopener noreferrer" className="text-link-secondary">
                    Ponte un objetivo ›
                  </a>
                )}
              </div>

              <div className="hidden lg:block w-px bg-separator" />
              <div className="lg:hidden h-px bg-separator" />

              <div className="flex gap-4 lg:basis-1/2">
                <div className="flex flex-col gap-1 flex-1">
                  <h3 className="text-eyebrow text-tertiary">Facturado</h3>
                  <span className="text-title">{eurosSinCentimos(b.facturado)}</span>
                  <span className="text-caption text-tertiary">
                    ≈ {eurosSinCentimos(round2(b.facturado / Math.max(1, periodoMeses.length)))} al mes · sin IVA
                  </span>
                </div>
                <div className="flex flex-col gap-1 flex-1">
                  <h3 className="text-eyebrow text-tertiary">Gastado</h3>
                  <span className="text-title">{eurosSinCentimos(round2(b.gastos + b.cuota))}</span>
                  <span className="text-caption text-tertiary">
                    Gastos {eurosSinCentimos(b.gastos)} + autónomo {eurosSinCentimos(b.cuota)}
                  </span>
                </div>
              </div>
            </div>

            <div className="h-px bg-separator" />

            <div className="flex flex-col gap-3">
              <h3 className="text-eyebrow text-tertiary">De cada 100 € que facturas</h3>
              <RepartoCien
                ariaLabel={`De cada 100 €: ${reparto.paraTi} para ti, ${reparto.autonomo} de autónomo, ${reparto.irpf} de IRPF y ${reparto.gastos} de gastos`}
                parts={[
                  { value: reparto.paraTi, color: "var(--color-chart-primary)", label: "Para ti" },
                  { value: reparto.autonomo, color: "var(--color-gray-500)", label: "Autónomo" },
                  { value: reparto.irpf, color: "var(--color-gray-400)", label: "IRPF" },
                  { value: reparto.gastos, color: "var(--color-gray-300)", label: "Gastos" },
                ]}
              />
            </div>

            <p className="text-caption text-tertiary">
              El IVA no cuenta: no es tuyo. El IRPF es el 20 % de tu beneficio de cada mes (lo que va al 130), sin el ajuste de la Renta. {mesActual}{" "}
              entra cuando cierres el mes.{" "}
              <a href={`/detalle/como-se-calcula${periodo ? `?anio=${anio}&periodo=${periodo}` : `?anio=${anio}`}`} className="text-link-secondary">
                Cómo se calcula ›
              </a>
            </p>
          </Card>

          <Card className="p-4 lg:p-6 gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-eyebrow text-tertiary">Salud del negocio</h2>
              <span className="text-caption text-tertiary">
                {aRevisar.length} a revisar · {bien.length} bien
              </span>
            </div>

            {aRevisar.length === 0 ? (
              <p className="text-body font-semibold">Todo en verde</p>
            ) : (
              aRevisar.map((i) => {
                const Icono = ICONO[i.clave];
                const tono = TONO[i.estado];
                return (
                  <a key={i.clave} href={i.enlace?.href ?? "#"} className="flex items-start gap-3 py-3 border-t border-separator first:border-t-0">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tono.bg} ${tono.fg}`}>
                      <Icono size={16} />
                    </span>
                    <div className="flex flex-col gap-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-body font-semibold">{i.titulo}</span>
                        {tono.badge && <Badge type={tono.badge}>{i.estado === "riesgo" ? "Riesgo" : "Atención"}</Badge>}
                      </div>
                      {i.detalle && <span className="text-body">{i.detalle}</span>}
                      {i.enlace && <span className="text-caption font-medium text-link-secondary">{i.enlace.texto} ›</span>}
                    </div>
                  </a>
                );
              })
            )}

            {bien.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-separator">
                <span className="text-caption text-tertiary">Bien:</span>
                {bien.map((i) => (
                  <span key={i.clave} className="inline-flex items-center gap-1.5 rounded-full bg-badge-success px-2.5 py-1 text-caption font-medium text-badge-success-fg">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                    {i.titulo}
                  </span>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 lg:p-6 gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-eyebrow text-tertiary">Te queda cada mes</h2>
              {mejorMes && (
                <span className="text-caption text-tertiary">
                  Mejor mes: {nombreMes(`${mejorMes.mes}-01`)}, {eurosSinCentimos(mejorMes.teQueda)}
                </span>
              )}
            </div>
            <GraficoTeQueda
              meses={periodoMeses}
              valores={periodoMeses.map((m) => bolsilloMes(libro, m.mes).teQueda)}
              objetivo={objetivo}
              ariaLabel={`Lo que te queda limpio cada mes ${textoRangoMeses(periodoMeses)}${objetivo ? `, frente al objetivo de ${eurosSinCentimos(objetivo)}` : ""}.`}
            />
          </Card>
        </div>

        <aside aria-label="Por hacer" className="hidden lg:flex lg:sticky lg:top-8 flex-col gap-4">
          <Card className="p-5 gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-eyebrow text-tertiary">Por hacer</h2>
              {(destacado ? 1 : 0) + resto.length > 0 && <Badge type="tertiary">{(destacado ? 1 : 0) + resto.length}</Badge>}
            </div>
            <PorHacerEscritorio destacado={destacado} resto={resto} ocultoHoy={ocultoHoy} hoy={hoy} />
          </Card>
        </aside>
      </div>
    </div>
  );
}
