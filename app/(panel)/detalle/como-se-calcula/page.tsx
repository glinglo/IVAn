import { Card, PageHeader } from "@glinglo/vela-ds";
import { cargarLibro, irpfACuenta, pygHasta } from "@/lib/libro";
import { pygTrimestre } from "@/lib/inicio";
import { bolsillo, mesesCerrados } from "@/lib/negocio";
import { amortizacionDelAnioPorBien, type BienCalc } from "@/lib/calculo";
import { eurosSinCentimos, hoyMadrid, nombreMes, pct, plazoTrimestral, rangoTrimestre, round2, sumarDias, trimestreDe } from "@/lib/fiscal";
import { MINIMO_PERSONAL, rentaDelAnio } from "@/lib/renta";
import { AccionesCabecera } from "@/components/AccionesCabecera";
import { Periodo } from "@/components/Periodo";
import { db } from "@/lib/db";

export default async function ComoSeCalcula({ searchParams }: { searchParams: Promise<{ anio?: string; periodo?: string }> }) {
  const hoy = hoyMadrid();
  const anioActual = Number(hoy.slice(0, 4));
  const sp = await searchParams;
  const anio = Number(sp.anio ?? anioActual);
  const periodo = sp.periodo && ["1", "2", "3", "4"].includes(sp.periodo) ? Number(sp.periodo) : null;

  const [libro, bienesRes] = await Promise.all([
    cargarLibro(anio),
    db().from("bienes_inversion").select("descripcion, fecha_compra, base, pct_anual").order("fecha_compra"),
  ]);
  if (bienesRes.error) throw bienesRes.error;
  const bienes = (bienesRes.data ?? []) as { descripcion: string; fecha_compra: string; base: number; pct_anual: number }[];

  const anioCerrado = anio !== anioActual;
  const tHoy = trimestreDe(hoy).t;
  const trimestreEnCurso = periodo !== null && !anioCerrado && periodo === tHoy;
  const disponibles = anioCerrado ? [1, 2, 3, 4] : Array.from({ length: tHoy }, (_, i) => i + 1);
  const hasta =
    periodo === null
      ? anioCerrado
        ? `${anio}-12-31`
        : hoy
      : trimestreEnCurso
        ? hoy
        : anio === anioActual
          ? (rangoTrimestre(anio, periodo).hasta < hoy ? rangoTrimestre(anio, periodo).hasta : hoy)
          : rangoTrimestre(anio, periodo).hasta;
  const desde = periodo === null ? `${anio}-01-01` : rangoTrimestre(anio, periodo).desde;

  const p = periodo === null ? pygHasta(libro, hasta) : pygTrimestre(libro, anio, periodo, hasta);

  const afectacionVivienda = libro.ajustes.afectacion_vivienda_pct ?? 0;
  const gastosVivienda = libro.gastos.filter((g) => g.uso === "vivienda" && g.fecha >= desde && g.fecha <= hasta);
  const viviendaPagado = round2(gastosVivienda.reduce((s, g) => s + g.base + g.iva, 0));
  const viviendaIrpf = round2(gastosVivienda.reduce((s, g) => s + round2(g.base * 0.3 * (afectacionVivienda / 100)), 0));
  const viviendaIva = round2(gastosVivienda.reduce((s, g) => s + round2(g.iva * (afectacionVivienda / 100)), 0));

  const irpf = irpfACuenta(libro, libro.presentaciones, anio, periodo, hoy);
  const teQueda = round2(p.rendimientoNeto - irpf.total);
  const tPendiente = irpf.porPagar > 0 ? (periodo ?? (anio === anioActual ? tHoy : 4)) : null;

  const b = bolsillo(libro, mesesCerrados(anio, periodo, hoy));
  const beneficioIrpf = round2(b.irpf / 0.2);

  // Amortización bien a bien: para el año, amortizacionDelAnioPorBien; para un trimestre, la misma
  // diferencia de acumulados que usa pygTrimestre, pero por bien.
  const amortizacionesPorBien =
    periodo === null
      ? amortizacionDelAnioPorBien(bienes, hasta)
      : bienes.map((b) => {
          const bienCalc: BienCalc = { fecha_compra: b.fecha_compra, base: b.base, pct_anual: b.pct_anual };
          const desdeAnio = amortizacionDelAnioPorBien([bienCalc], hasta)[0];
          const antesDelPeriodo = amortizacionDelAnioPorBien([bienCalc], sumarDias(desde, -1))[0];
          return round2(desdeAnio - antesDelPeriodo);
        });

  const renta = periodo === null ? rentaDelAnio(libro, hoy) : null;

  const subtituloPeriodo =
    periodo === null
      ? anioCerrado
        ? `Año ${anio} completo`
        : "Acumulado de enero a hoy"
      : `${periodo}T · de ${nombreMes(rangoTrimestre(anio, periodo).desde)} a ${trimestreEnCurso ? "hoy" : nombreMes(rangoTrimestre(anio, periodo).hasta)}`;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Cómo se calcula"
        subtitle={subtituloPeriodo}
        back={{ label: "Inicio", href: "/" }}
        actions={<AccionesCabecera anio={anio} anioActual={anioActual} />}
      />

      <Card className="p-4 lg:p-6 gap-4">
        <div className="hidden lg:block">
          <Periodo valor={periodo === null ? "anio" : String(periodo)} anio={anio} disponibles={disponibles} />
        </div>
        <div className="lg:hidden">
          <Periodo valor={periodo === null ? "anio" : String(periodo)} anio={anio} disponibles={disponibles} fullWidth />
        </div>

        <div className="h-px bg-separator" />

        <h2 className="text-eyebrow text-tertiary">Lo que te queda</h2>

        <div className="flex items-center justify-between text-body">
          <span>Facturado</span>
          <span>{eurosSinCentimos(b.facturado)}</span>
        </div>
        <div className="flex items-center justify-between text-body">
          <span>Gastos</span>
          <span>-{eurosSinCentimos(b.gastos)}</span>
        </div>
        <div className="flex items-center justify-between text-body">
          <span>Cuota de autónomo</span>
          <span>-{eurosSinCentimos(b.cuota)}</span>
        </div>
        <div className="flex items-center justify-between text-body">
          <span>IRPF (20 % de {eurosSinCentimos(beneficioIrpf)} de beneficio)</span>
          <span>-{eurosSinCentimos(b.irpf)}</span>
        </div>
        <div className="flex items-center justify-between text-body font-semibold">
          <span>Te queda</span>
          <span>{eurosSinCentimos(b.teQueda)}</span>
        </div>

        <div className="h-px bg-separator" />

        <h2 className="text-eyebrow text-tertiary">Lo que ve Hacienda: rendimiento neto, la base del 130 y de la Renta</h2>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-body">
            <span>Facturado (sin IVA)</span>
            <span>{eurosSinCentimos(p.ingresos)}</span>
          </div>
          <p className="text-caption text-tertiary">Suma de las bases de tus facturas. El IVA que cobras no es tuyo.</p>
        </div>

        {p.subvenciones > 0 && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-body">
              <span>Subvención del Mac (Kit Digital)</span>
              <span>{eurosSinCentimos(p.subvenciones)}</span>
            </div>
            <p className="text-caption text-tertiary">Se imputa como ingreso al mismo ritmo que se amortiza el Mac.</p>
          </div>
        )}

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-body">
            <span>Gastos con factura</span>
            <span>-{eurosSinCentimos(p.gastosFacturas)}</span>
          </div>
          <p className="text-caption text-tertiary">Bases de los gastos confirmados. El IVA deducible no cuenta como gasto; el no deducible, sí.</p>
          {gastosVivienda.length > 0 && (
            <p className="text-caption text-tertiary">
              Suministros de casa: {eurosSinCentimos(viviendaPagado)} pagados → {eurosSinCentimos(viviendaIrpf)} de gasto en el IRPF (30 % del{" "}
              {pct(afectacionVivienda, 2)}) e {eurosSinCentimos(viviendaIva)} de IVA deducible.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-body">
            <span>Cuota de autónomo</span>
            <span>-{eurosSinCentimos(p.seguridadSocial)}</span>
          </div>
          <p className="text-caption text-tertiary">Recibos reales, y si falta un mes, la cuota por defecto de Ajustes.</p>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-body">
            <span>Amortización</span>
            <span>-{eurosSinCentimos(p.amortizaciones)}</span>
          </div>
          {bienes.length > 0 && (
            <ul className="flex flex-col gap-0.5">
              {bienes.map((b, i) => (
                <li key={`${b.descripcion}-${b.fecha_compra}`} className="flex items-center justify-between text-caption text-tertiary">
                  <span>
                    {b.descripcion} · base {eurosSinCentimos(b.base)} · {b.pct_anual} % anual
                  </span>
                  <span>-{eurosSinCentimos(amortizacionesPorBien[i])}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-body">
            <span>Difícil justificación (5 %)</span>
            <span>-{eurosSinCentimos(p.dificilJustificacion)}</span>
          </div>
          <p className="text-caption text-tertiary">El 5 % de la diferencia, con un máximo de 2.000 € al año.</p>
        </div>

        <div className="h-px bg-separator" />

        <div className="flex items-center justify-between text-body font-semibold">
          <span>Rendimiento neto</span>
          <span>{eurosSinCentimos(p.rendimientoNeto)}</span>
        </div>
        <p className="text-caption text-tertiary">La base del 130 y de la Renta.</p>

        <div className="h-px bg-separator" />

        <div className="flex items-center justify-between text-body">
          <span>IRPF a cuenta</span>
          <span>-{eurosSinCentimos(irpf.total)}</span>
        </div>
        {tPendiente !== null && (
          <p className="text-caption text-tertiary">
            {eurosSinCentimos(irpf.pagado130 + irpf.retenciones)} pagados + ≈ {eurosSinCentimos(irpf.porPagar)} del {tPendiente}T (se paga en{" "}
            {nombreMes(plazoTrimestral(anio, tPendiente).apertura)})
          </p>
        )}
        <div className="flex items-center justify-between text-body font-semibold">
          <span>Te queda</span>
          <span>≈ {eurosSinCentimos(teQueda)}</span>
        </div>

        <div className="h-px bg-separator" />

        <p className="text-caption text-tertiary">
          El IVA no entra en ninguna de estas cifras: lo que cobras de IVA se lo pasas a Hacienda en el 303.
        </p>
        <p className="text-caption text-tertiary">
          «Te queda» y el rendimiento neto no coinciden: la amortización y el 5 % de difícil justificación no salen de tu cuenta; lo que has pagado de
          verdad es el 130 más las retenciones, no el 20 % mensual de arriba; y la Renta ajusta el IRPF al final del año.
        </p>

        {renta && (
          <>
            <div className="h-px bg-separator" />

            <h2 className="text-eyebrow text-tertiary">La Renta {anio} estimada</h2>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-body">
                <span>Base general</span>
                <span>{eurosSinCentimos(renta.baseGeneral)}</span>
              </div>
              <p className="text-caption text-tertiary">El rendimiento de la actividad (con la previsión a 31/12) más los otros ingresos que van a la base general.</p>
            </div>

            {renta.baseAhorro > 0 && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-body">
                  <span>Base del ahorro</span>
                  <span>{eurosSinCentimos(renta.baseAhorro)}</span>
                </div>
                <p className="text-caption text-tertiary">Dividendos, intereses y ganancias patrimoniales (la ganancia, no el precio de venta).</p>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-body">
                <span>Mínimo personal</span>
                <span>-{eurosSinCentimos(MINIMO_PERSONAL)}</span>
              </div>
              <p className="text-caption text-tertiary">Se aplica primero a la base general; si no la agota, lo que sobra se aplica a la base del ahorro.</p>
            </div>

            <div className="flex items-center justify-between text-body">
              <span>Cuota general (escala estatal + catalana)</span>
              <span>{eurosSinCentimos(renta.cuotaGeneral)}</span>
            </div>
            {renta.baseAhorro > 0 && (
              <div className="flex items-center justify-between text-body">
                <span>Cuota del ahorro</span>
                <span>{eurosSinCentimos(renta.cuotaAhorro)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-body font-semibold">
              <span>Cuota total</span>
              <span>{eurosSinCentimos(renta.cuotaTotal)}</span>
            </div>
            <p className="text-caption text-tertiary">Tipo efectivo: {pct(renta.tipoEfectivo, 2)} sobre la base general.</p>

            <div className="h-px bg-separator" />

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-body">
                <span>Pagos a cuenta</span>
                <span>-{eurosSinCentimos(renta.pagosACuenta)}</span>
              </div>
              <p className="text-caption text-tertiary">El 130 del año (presentado o, para el resto, previsto) más las retenciones de las facturas y de los otros ingresos.</p>
            </div>
            <div className="flex items-center justify-between text-body font-semibold">
              <span>Resultado</span>
              <span>{renta.resultado <= 0 ? `Te devuelven ${eurosSinCentimos(-renta.resultado)}` : `${eurosSinCentimos(renta.resultado)} a pagar en junio`}</span>
            </div>
            {renta.apartar > 0 && (
              <p className="text-caption text-tertiary">Conviene ir apartando ≈ {eurosSinCentimos(renta.apartar)}.</p>
            )}

            <div className="h-px bg-separator" />

            <p className="text-caption text-tertiary">Esta estimación no tiene en cuenta: {renta.supuestos.join(", ")}.</p>
          </>
        )}
      </Card>
    </div>
  );
}
