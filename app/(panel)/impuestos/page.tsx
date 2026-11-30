import { Badge, Card, ListGroup, ListItem, NoticeCard, NoticeStrip, PageHeader } from "@glinglo/vela-ds";
import { AlertTriangle } from "lucide-react";
import {
  cargarAniosConPresentaciones,
  cargarLibro,
  cargarPagadoPorAnio,
  cargarTodasLasPresentaciones,
  irpfACuenta,
  sinDatos,
  type Libro,
} from "@/lib/libro";
import { filasPresentaciones, filtrarPresentaciones, saldoIvaCompensar, type EstadoPresentacion, type FilaPresentacion } from "@/lib/impuestos";
import { diasEntre, euros, eurosSinCentimos, fechaES, fechaLarga, hoyMadrid, plazoAbierto, plazoTrimestral, round2, trimestreDe } from "@/lib/fiscal";
import { FiltrosImpuestos } from "@/components/FiltrosImpuestos";

const ETIQUETAS_T = ["1T", "2T", "3T", "4T"];
const NOMBRE_MODELO: Record<FilaPresentacion["modelo"], string> = {
  "303": "IVA",
  "130": "IRPF",
  "349": "Intracomunitarias",
  "390": "Resumen anual",
};
const BADGE_ESTADO: Record<EstadoPresentacion, { label: string; type: "onhold" | "success" | "secondary" }> = {
  pendiente: { label: "Pendiente", type: "onhold" },
  pagado: { label: "Pagado", type: "success" },
  compensar: { label: "A compensar", type: "secondary" },
  informativa: { label: "Informativa", type: "secondary" },
  sin_importe: { label: "Sin importe", type: "secondary" },
};

function subEtiqueta(f: FilaPresentacion): string {
  if (f.calculado) return "calculado";
  if (f.estado === "compensar") return "a compensar";
  if (f.estado === "informativa") return "declarado";
  if (f.estado === "pagado") return "a ingresar";
  return "";
}

function etiquetaPeriodo(anio: number, periodo: number): string {
  return periodo === 0 ? `Año ${anio}` : `${ETIQUETAS_T[periodo - 1]} ${anio}`;
}

export default async function Impuestos({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; modelo?: string; estado?: string }>;
}) {
  const hoy = hoyMadrid();
  const anioActual = Number(hoy.slice(0, 4));
  const tHoy = trimestreDe(hoy).t;
  const enEnero = hoy.slice(5, 7) === "01";
  const sp = await searchParams;

  const anioFiltro: number | "todos" = sp.anio === "todos" ? "todos" : Number(sp.anio ?? anioActual);
  const modeloFiltro = sp.modelo as "iva" | "irpf" | "349" | undefined;
  const estadoFiltro = sp.estado as EstadoPresentacion | undefined;
  const anioParaCifras = anioFiltro === "todos" ? anioActual : anioFiltro;

  const [libroActual, libroAnterior, libroCifras, todasPresentaciones, aniosConPresentaciones, pagadoPorAnio] = await Promise.all([
    cargarLibro(anioActual),
    enEnero ? cargarLibro(anioActual - 1) : Promise.resolve(null),
    anioParaCifras === anioActual ? Promise.resolve(null) : cargarLibro(anioParaCifras),
    cargarTodasLasPresentaciones(),
    cargarAniosConPresentaciones(anioActual),
    cargarPagadoPorAnio(),
  ]);
  const libroDeCifras = anioParaCifras === anioActual ? libroActual : libroCifras!;

  const librosPorAnio = new Map<number, Libro>([[anioActual, libroActual]]);
  if (libroAnterior) librosPorAnio.set(anioActual - 1, libroAnterior);

  const todasFilas = filasPresentaciones(todasPresentaciones, librosPorAnio, hoy);
  const filas = filtrarPresentaciones(todasFilas, { anio: anioFiltro, modelo: modeloFiltro, estado: estadoFiltro });

  const primerAnio = aniosConPresentaciones.length ? Math.min(...aniosConPresentaciones) : anioActual;

  // Tarjetas de arriba: solo en años con datos en IVAn.
  const hayDatosCifras = !sinDatos(libroDeCifras);
  const filasDelAnio = todasFilas.filter((f) => f.anio === anioParaCifras);
  const irpfAnio = round2(filasDelAnio.filter((f) => f.modelo === "130").reduce((s, f) => s + (f.resultado ?? 0), 0));
  const ivaAnio = round2(filasDelAnio.filter((f) => f.modelo === "303" && (f.resultado ?? 0) > 0).reduce((s, f) => s + (f.resultado ?? 0), 0));
  const facturadoAnio = round2(libroDeCifras.facturas.reduce((s, f) => s + f.base, 0));
  const irpf = irpfACuenta(libroDeCifras, libroDeCifras.presentaciones, anioParaCifras, null, hoy);
  const pctIrpf = facturadoAnio > 0 ? Math.round((irpf.total / facturadoAnio) * 100) : 0;

  // «Próximo» y el saldo a revisar: siempre del año en curso, no cambian con el filtro.
  const abierto = plazoAbierto(hoy);
  const proximo = abierto
    ? { t: abierto.t, anio: abierto.anio, dias: diasEntre(hoy, abierto.fin), abierto: true }
    : tHoy <= 4
      ? { t: tHoy, anio: anioActual, dias: diasEntre(hoy, plazoTrimestral(anioActual, tHoy).apertura), abierto: false }
      : null;
  const proximoUrgente = !!proximo && proximo.abierto && proximo.dias <= 10;
  const proximoFilas = proximo ? todasFilas.filter((f) => f.anio === proximo.anio && f.periodo === proximo.t) : [];
  const proximo303 = proximoFilas.find((f) => f.modelo === "303");
  const proximo130 = proximoFilas.find((f) => f.modelo === "130");

  const saldo = saldoIvaCompensar(todasPresentaciones.filter((p) => p.modelo === "303"));

  const otrosAniosConDatos = aniosConPresentaciones.filter((a) => a !== anioFiltro);
  const maxPagado = Math.max(...pagadoPorAnio.map((x) => x.total), 1);

  // Agrupación: con "Todos los años", por año; si no, un solo grupo plano (para la lista móvil).
  const porAnio = new Map<number, FilaPresentacion[]>();
  for (const f of filas) porAnio.set(f.anio, [...(porAnio.get(f.anio) ?? []), f]);
  const gruposAnio = [...porAnio.entries()].sort((a, b) => b[0] - a[0]);

  // Lista móvil: agrupada por periodo (modelo, anio, periodo), con una tarjeta por grupo.
  const porPeriodo = new Map<string, FilaPresentacion[]>();
  for (const f of filas) {
    const clave = `${f.anio}|${f.periodo}`;
    porPeriodo.set(clave, [...(porPeriodo.get(clave) ?? []), f]);
  }
  const gruposPeriodo = [...porPeriodo.values()].sort((a, b) => {
    const pa = a[0], pb = b[0];
    const periodoOrden = (p: FilaPresentacion) => (p.periodo === 0 ? 4 : p.periodo);
    return pb.anio - pa.anio || periodoOrden(pb) - periodoOrden(pa);
  });

  const resumenFiltro = `${anioFiltro === "todos" ? "Todos los años" : anioFiltro} · ${filas.length} modelo${filas.length === 1 ? "" : "s"}, ${filas.filter((f) => f.calculado).length} pendiente${filas.filter((f) => f.calculado).length === 1 ? "" : "s"}`;

  const quitarFiltros = "/impuestos";

  const filaTabla = (f: FilaPresentacion) => (
    <tr key={`${f.modelo}-${f.anio}-${f.periodo}`} className="border-t border-separator">
      <td className="py-2">
        <a href={f.href} className="block">
          <span className="font-semibold">{f.modelo}</span>
          <span className="block text-caption text-tertiary">{NOMBRE_MODELO[f.modelo]}</span>
        </a>
      </td>
      <td className="py-2">
        <a href={f.href} className="block">
          {etiquetaPeriodo(f.anio, f.periodo)}
        </a>
      </td>
      <td className="py-2">
        <a href={f.href} className="block">
          {f.fecha ? fechaES(f.fecha) : "—"}
        </a>
      </td>
      <td className="py-2 text-right">
        <a href={f.href} className={`block ${f.calculado ? "text-tertiary" : ""}`}>
          {f.resultado !== null ? euros(f.resultado) : "—"}
          {f.resultado !== null && <span className="block text-caption text-tertiary">{subEtiqueta(f)}</span>}
        </a>
      </td>
      <td className="py-2">
        <a href={f.href} className="block">
          <Badge type={BADGE_ESTADO[f.estado].type}>{BADGE_ESTADO[f.estado].label}</Badge>
          {f.nota && (
            <span className="mt-1 flex items-center gap-1 text-caption text-badge-onhold-fg">
              <AlertTriangle size={12} />
              {f.nota}
            </span>
          )}
        </a>
      </td>
      <td className="py-2 text-tertiary">
        <a href={f.href} className="block">
          ›
        </a>
      </td>
    </tr>
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Impuestos" subtitle={`Todo lo presentado y lo que te toca, desde ${primerAnio}`} />

      {proximo && (
        <>
          <div className="hidden lg:block">
            <NoticeCard
              variant={proximoUrgente ? "urgent" : "brand"}
              eyebrow={proximo.abierto ? (proximo.dias <= 1 ? "Queda 1 día" : `Quedan ${proximo.dias} días`) : `Próximo · en ${proximo.dias} días`}
              title={`${ETIQUETAS_T[proximo.t - 1]} de ${proximo.anio}`}
              description={
                <>
                  Del {fechaLarga(plazoTrimestral(proximo.anio, proximo.t).apertura)} al {fechaLarga(plazoTrimestral(proximo.anio, proximo.t).fin, true)}.
                  <div className="flex items-center gap-6 mt-2">
                    <div>
                      <div className="text-caption text-tertiary">303 · IVA</div>
                      <div className="text-title">{proximo303?.resultado !== null && proximo303?.resultado !== undefined ? euros(proximo303.resultado) : "—"}</div>
                    </div>
                    <div>
                      <div className="text-caption text-tertiary">130 · IRPF</div>
                      <div className="text-title">{proximo130?.resultado !== null && proximo130?.resultado !== undefined ? euros(proximo130.resultado) : "—"}</div>
                    </div>
                  </div>
                </>
              }
              action={{ label: `Preparar el ${ETIQUETAS_T[proximo.t - 1]}`, href: `/impuestos/${proximo.anio}/${proximo.t}` }}
            />
          </div>
          <div className="lg:hidden">
            {proximoUrgente ? (
              <NoticeCard
                variant="urgent"
                eyebrow={proximo.dias <= 1 ? "Queda 1 día" : `Quedan ${proximo.dias} días`}
                title={`${ETIQUETAS_T[proximo.t - 1]} de ${proximo.anio}`}
                description={`Del ${fechaLarga(plazoTrimestral(proximo.anio, proximo.t).apertura)} al ${fechaLarga(plazoTrimestral(proximo.anio, proximo.t).fin, true)}.`}
                action={{ label: `Preparar el ${ETIQUETAS_T[proximo.t - 1]}`, href: `/impuestos/${proximo.anio}/${proximo.t}` }}
              />
            ) : (
              <NoticeStrip
                title={
                  proximo.abierto
                    ? `Próximo · abre en 0 días · ${ETIQUETAS_T[proximo.t - 1]} de ${proximo.anio}`
                    : `Próximo · abre en ${proximo.dias} días · ${ETIQUETAS_T[proximo.t - 1]} de ${proximo.anio}`
                }
                subtitle={`303 y 130 ≈ ${euros((proximo303?.resultado ?? 0) + (proximo130?.resultado ?? 0))}`}
                href={`/impuestos/${proximo.anio}/${proximo.t}`}
              />
            )}
          </div>
        </>
      )}

      <div className="lg:hidden">
        {saldo && (
          <Card className="gap-2 bg-badge-onhold">
            <h3 className="text-eyebrow text-tertiary">A revisar en el cierre</h3>
            <div className="text-title">{euros(saldo.falta)} de IVA a tu favor</div>
            <p className="text-body">
              No se arrastraron en el 303 del {ETIQUETAS_T[saldo.trimestre - 1]} de {saldo.anio}.{" "}
              <a href={`/impuestos/${saldo.anio}/${saldo.trimestre}`} className="text-link-secondary">
                Ver el {ETIQUETAS_T[saldo.trimestre - 1]} de {saldo.anio} ›
              </a>
            </p>
          </Card>
        )}
      </div>

      {hayDatosCifras && (
        <div className="lg:hidden">
          <Card className="gap-3">
            <h3 className="text-eyebrow text-tertiary">Pagado en {anioParaCifras}</h3>
            <div className="text-title">{euros(irpfAnio + ivaAnio)}</div>
            <p className="text-caption text-tertiary">
              IRPF a cuenta {euros(irpfAnio)} · IVA {euros(ivaAnio)}
            </p>
          </Card>
        </div>
      )}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:items-start">
        <div className="flex flex-col gap-6 lg:col-start-1">
          {hayDatosCifras && (
            <div className="hidden lg:grid lg:grid-cols-2 lg:gap-4">
              <Card className="gap-3">
                <h3 className="text-eyebrow text-tertiary">Pagado en {anioParaCifras}</h3>
                <div className="text-title">{euros(irpfAnio + ivaAnio)}</div>
                <p className="text-caption text-tertiary">
                  IRPF a cuenta {euros(irpfAnio)} · IVA {euros(ivaAnio)}
                </p>
              </Card>
              <Card className="gap-3">
                <h3 className="text-eyebrow text-tertiary">De cada 100 € que facturas</h3>
                <div className="text-title">{pctIrpf} € al IRPF</div>
                <p className="text-caption text-tertiary">130 pagados y retenciones ({euros(round2(irpf.pagado130 + irpf.retenciones))}). El IVA no cuenta.</p>
              </Card>
            </div>
          )}

          <Card className="gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-eyebrow text-tertiary">Presentaciones</h2>
              <span className="text-caption text-tertiary">{resumenFiltro}</span>
            </div>

            <FiltrosImpuestos anio={anioFiltro === "todos" ? "todos" : String(anioFiltro)} anios={aniosConPresentaciones} modelo={modeloFiltro ?? "todos"} estado={estadoFiltro ?? "todos"} />

            {filas.length === 0 ? (
              <div className="flex flex-col items-start gap-2 py-4">
                <p className="text-tertiary">Nada con estos filtros.</p>
                <a href={quitarFiltros} className="text-link-secondary">
                  Quitar filtros
                </a>
              </div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  {anioFiltro === "todos" ? (
                    gruposAnio.map(([anio, filasAnio]) => (
                      <div key={anio} className="flex flex-col gap-1">
                        <h3 className="text-eyebrow text-tertiary pt-3">{anio}</h3>
                        <table className="w-full text-body">
                          <tbody>{filasAnio.map(filaTabla)}</tbody>
                        </table>
                      </div>
                    ))
                  ) : (
                    <table className="w-full text-body">
                      <thead>
                        <tr className="text-caption text-tertiary text-left">
                          <th className="font-normal py-2">Modelo</th>
                          <th className="font-normal py-2">Periodo</th>
                          <th className="font-normal py-2">Presentado</th>
                          <th className="font-normal py-2 text-right">Resultado</th>
                          <th className="font-normal py-2">Estado</th>
                          <th className="font-normal py-2 w-6" />
                        </tr>
                      </thead>
                      <tbody>{filas.map(filaTabla)}</tbody>
                    </table>
                  )}
                </div>

                <div className="lg:hidden flex flex-col gap-3">
                  {gruposPeriodo.map((grupo) => {
                    const [primero] = grupo;
                    return (
                      <Card key={`${primero.anio}-${primero.periodo}`} className="gap-1 p-3">
                        <h4 className="text-body font-semibold">{etiquetaPeriodo(primero.anio, primero.periodo)}</h4>
                        <p className="text-caption text-tertiary">
                          {primero.fecha ? `Presentado el ${fechaES(grupo.find((f) => f.fecha)?.fecha ?? primero.fecha)}` : "Pendiente"}
                        </p>
                        <ListGroup>
                          {grupo.map((f) => (
                            <ListItem
                              key={f.modelo}
                              href={f.href}
                              chevron
                              title={`${f.modelo} · ${NOMBRE_MODELO[f.modelo]}`}
                              description={f.nota}
                              value={f.resultado !== null ? euros(f.resultado) : "—"}
                              badge={{ label: BADGE_ESTADO[f.estado].label, type: BADGE_ESTADO[f.estado].type === "success" ? "success" : BADGE_ESTADO[f.estado].type === "onhold" ? "onhold" : "secondary" }}
                            />
                          ))}
                        </ListGroup>
                      </Card>
                    );
                  })}
                </div>

                {anioFiltro !== "todos" && otrosAniosConDatos.length > 0 && (
                  <a href="/impuestos?anio=todos" className="text-link-secondary">
                    Ver también {otrosAniosConDatos.join(", ")} ›
                  </a>
                )}
              </>
            )}
          </Card>
        </div>

        <aside aria-label="Próximo, saldo y pagos del año" className="hidden lg:flex flex-col gap-4 lg:col-start-2">
          {proximo && (
            <Card className="gap-2">
              <h3 className="text-eyebrow text-tertiary">Próximo</h3>
              <div className="text-title">{ETIQUETAS_T[proximo.t - 1]} de {proximo.anio}</div>
              <p className="text-caption text-tertiary">{proximo.abierto ? `Quedan ${proximo.dias} días` : `Abre en ${proximo.dias} días`}</p>
            </Card>
          )}

          {saldo && (
            <Card className="gap-2 bg-badge-onhold">
              <h3 className="text-eyebrow text-tertiary">A revisar en el cierre</h3>
              <div className="text-title">{euros(saldo.falta)} de IVA a tu favor</div>
              <p className="text-body">No se arrastraron en el 303 del {ETIQUETAS_T[saldo.trimestre - 1]} de {saldo.anio}.</p>
              <a href={`/impuestos/${saldo.anio}/${saldo.trimestre}`} className="text-link-secondary">
                Ver el {ETIQUETAS_T[saldo.trimestre - 1]} de {saldo.anio} ›
              </a>
            </Card>
          )}

          {pagadoPorAnio.length > 0 && (
            <Card className="gap-3">
              <h3 className="text-eyebrow text-tertiary">Pagado cada año</h3>
              <ul className="flex flex-col gap-2">
                {[...pagadoPorAnio].sort((a, b) => b.anio - a.anio).map((x) => (
                  <li key={x.anio} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body">
                      <span>
                        {x.anio}
                        {x.anio === anioActual ? ` · hasta ${ETIQUETAS_T[tHoy - 1]}` : ""}
                      </span>
                      <span>{eurosSinCentimos(x.total)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${x.anio === anioActual ? "bg-nav-active" : "bg-gray-300"}`}
                        style={{ width: `${Math.round((x.total / maxPagado) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-tertiary">IRPF a cuenta e IVA ingresado, según lo presentado.</p>
            </Card>
          )}
        </aside>

        <div className="lg:hidden lg:col-start-1">
          {pagadoPorAnio.length > 0 && (
            <Card className="gap-3">
              <h3 className="text-eyebrow text-tertiary">Pagado cada año</h3>
              <ul className="flex flex-col gap-2">
                {[...pagadoPorAnio].sort((a, b) => b.anio - a.anio).map((x) => (
                  <li key={x.anio} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body">
                      <span>
                        {x.anio}
                        {x.anio === anioActual ? ` · hasta ${ETIQUETAS_T[tHoy - 1]}` : ""}
                      </span>
                      <span>{eurosSinCentimos(x.total)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${x.anio === anioActual ? "bg-nav-active" : "bg-gray-300"}`}
                        style={{ width: `${Math.round((x.total / maxPagado) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-tertiary">IRPF a cuenta e IVA ingresado, según lo presentado.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
