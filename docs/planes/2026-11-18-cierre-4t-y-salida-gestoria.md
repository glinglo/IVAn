# Cierre del 4T de 2026 y salida de la gestoría

Estado: Aprobado (30/11/2026)
18/11/2026 (actualizado el 30/11/2026) · Plan de Claude (proyecto IVAn)
Depende de: el panel v4 (G.4 fusionada) y el paralelo de noviembre y diciembre.

## Por qué

En enero de 2027 Jose presenta el 303, el 130 y el 349 del 4T y el 390 de 2026, y deja la gestoría y Selfconta. Este plan reúne:
- **A.** lo que tiene que hacer Jose y cuándo;
- **B.** los cambios en IVAn para que el 4T y el 390 salgan bien a la primera: el aviso de la domiciliación, el aviso si lo presentado no cuadra y, sobre todo, **el 303 del 4T y el 390 con lo presentado de verdad y el saldo de 752,97 €**.

## Lo que se sabe

**Plazos (comprobar en diciembre con el calendario del contribuyente de 2027, que aún no está publicado):**
- El 303, el 130, el 349 y el 390 vencen el 30/01/2027, que es sábado: el plazo pasa al **lunes 1 de febrero de 2027**.
- Domiciliación: la regla general del 303 es del 1 al 25 de enero, aunque para el 4T de 2025 la AEAT la dejó hasta el 27 (calendario de 2026). IVAn calcula el **27/01/2027** (fin del plazo − 5 días). Si el calendario de 2027 da otra fecha, se cambia.

**El saldo de IVA (acordado con la gestoría el 29/11/2026):**
- La gestoría no arrastró en el 303 del 2T el saldo que venía de 2025, y lo reconoció por escrito el 27/11. Se acordó **aplicarlo en el 303 del 4T 2026 y pedir la devolución**, sin rectificar el 2T ni el 3T.
- **Cifra: 752,97 €**, la del 390 de 2025 ([97]). No 755,53 €: los 2,56 € de más que el 303 del 4T de 2025 metió en su [110] no tienen origen. Es la misma cifra del aviso de IVAn (fase F).
- En el último periodo del año se puede pedir la devolución del saldo a favor (art. 115 LIVA). Para pedirla entera, en la última autoliquidación se aplica todo lo pendiente en la [78] ([87] = 0) y el resultado ([71]) queda negativo por el total. **Comprobarlo con las instrucciones del 303 del 4T de 2026** (salen en diciembre o enero) y con lo que proponga la «Cartera de cuotas a compensar» de la Sede.
- Hacienda tiene seis meses desde el fin del plazo para devolver (hacia agosto de 2027). Puede llegar un requerimiento: se contesta con los 303, el 390 de 2025 y los correos de la gestoría.

**Lo presentado de 1T-3T 2026** (justificantes de la gestoría; en `presentaciones.casillas` desde la fase D, migración 008):

| 303 | [110] | [78] | [87] | [71] |
|---|---|---|---|---|
| 1T | 755,53 | 0 | 755,53 | −2,42 (compensar) |
| 2T | 2,42 | 0 | 2,42 | −0,42 (compensar) |
| 3T | 2,84 | 2,84 | 0 | 207,46 (ingreso) |

- El 130 del 4T ya resta lo pagado de verdad (4.433,46 €). La gestoría pagó 30,12 € de más en el 2T; el 4T lo recupera solo.
- Hoy `modelo303` **recalcula** la cadena de compensación con las cifras de IVAn (ignora la [110] del 1T, el error del 2T y la [78] del 3T). Por eso el 4T y el 390 no saldrían como hay que presentarlos.

**Cifras a 30/11/2026** (cambiarán con los gastos de diciembre y la 00338): 303 del 4T con [46] ≈ −30,49 € (el IVA de la luz e internet de 2026 al 20,15 %; el resto es ISP neutro). Con la devolución: [110] 752,97, [78] 752,97, [87] 0, **[71] ≈ −783,46 € a devolver**. 130 del 4T ≈ 21,48 €. 349 del 4T ≈ 6.210 € (Zapflow octubre y noviembre + Anthropic Ireland), más diciembre.

**Quién presenta:** la gestoría da por hecho que ella. La recomendación es que presente Jose con IVAn: el panel de la gestoría tiene mal el 130 del 1T (1.473,66 € en vez de 1.503,78 €) y su cifra del saldo es 755,53 €. Decide Jose en diciembre.

Fuentes: calendario del contribuyente de 2026 (domiciliación del 303: regla general del 1 al 25 de enero; 4T de 2025, hasta el 27): https://sede.agenciatributaria.gob.es/Sede/ayuda/contenidos-lectura-facil/calendario-contribuyente-2026-simplificado-personas-fisicas/plazos-presentacion-autoliquidaciones-domiciliacion-bancaria.html · Pre303 y cartera de cuotas a compensar (110, 78, 87): https://sede.agenciatributaria.gob.es/Sede/iva/pre-303/preguntas-frecuentes/cuestiones-especificas-sobre-servicio-pre303_.html · Compensación en periodos posteriores dentro de los cuatro años: TEAC 24/10/2023, RG 272/2021.

## A. Lo que hace Jose

**Diciembre**
1. Decidir quién presenta el 4T. Si es Jose, avisar a la gestoría (por escrito) de que se deja en enero, de que el saldo a aplicar es **752,97 €** y de que rectifique los 349 (clave I y «Zapflow Oy»).
2. Mandar al bot las facturas de luz y Pepephone que falten de 2026 y, a final de mes, la 00338 de Selfconta y los gastos de diciembre (incluida la factura de Pepephone de noviembre, que llega el 01/12).
3. Ejecutar el SQL de la parte B (antes de fusionar su PR).
4. Cuando salga, mirar con Claude el calendario de 2027 (domiciliación) y las instrucciones del 303 y el 390 de 2026.
5. Descargar de Selfconta todo lo de 2026 (facturas emitidas en PDF, gastos y exportes).

**Enero de 2027**
1. Del 2 al ~22/01: revisar en el panel el 4T (303, 130 y 349) y el 390. Claude lo compara con lo que precarga la Sede («Cartera de cuotas a compensar» incluida).
2. En la Sede, con Cl@ve: **303 del 4T con solicitud de devolución** (IBAN de Jose), 130 y 349 del 4T y 390. Si el 130 sale a ingresar, **domiciliarlo antes del ~27/01** o pagarlo hasta el 1/02.
3. Pasar a Claude los justificantes en PDF para meter las casillas en `presentaciones` (o decírselo al bot: «presentado el 303 del 4T…»).
4. `/ajustes emitir_desde: ninguno` y emitir con IVAn la **00339** (enero).
5. Salir de la gestoría: aviso por escrito con fecha; pedir el histórico (303, 130, 349, 390 y Renta de cuatro años, libros y justificantes) y sus facturas de 2026; revocar sus apoderamientos en la Sede (Registro de apoderamientos); comprobar si es autorizado RED de tu NAF en la Seguridad Social y rescindirlo; anular la domiciliación de su cuota tras el último pago.
6. Darse de baja de Selfconta.

**Después:** la devolución (hasta unos seis meses) y la Renta de 2026 (abril-junio de 2027).

## B. Cambios en IVAn (para Claude Code)

En la rama `plan/cierre-4t`, desde `wip/v0`.

### B1 · Aviso de la domiciliación
- `lib/recordatorios.ts`: aviso a 3 días de `finDomiciliacion`, una vez por trimestre (clave `AAAA-TT-domiciliacion`): «Si quieres domiciliar el pago del {t}T, preséntalo antes del {fecha}». Solo si el 303 o el 130 calculados salen a ingresar.
- La fecha de domiciliación del 4T de 2026 en una constante fácil de cambiar (`DOMICILIACION_EXCEPCIONES = { "2026-4": "2027-01-27" }`, por defecto fin del plazo − 5), para ajustarla cuando salga el calendario.

### B2 · Aviso si lo presentado no cuadra
- Para cada 303 presentado con `casillas`: si su [71] difiere en más de 1 € del [71] que calcula IVAn con lo presentado de antes (ver B3), aviso en la página del trimestre y en «Por hacer»: «El 303 del {t}T que presentaste dio X y IVAn calcula Y. Revísalo antes del cierre». Para el 130, solo informativo (el 4T ya usa lo pagado).
- Con los datos de 2026, el 1T-3T no deben dar aviso por céntimos (el redondeo del BCE). Si salen diferencias reales, apuntarlas en las notas, no esconderlas.

### B3 · El 303 del 4T y el 390 con lo presentado y el saldo

**Datos: migración `013_cierre_iva.sql`:**
```sql
alter table ajustes add column if not exists iva_saldo_recuperado numeric(10,2);
comment on column ajustes.iva_saldo_recuperado is 'Saldo de IVA a compensar que no se arrastró en un 303 ya presentado y se aplica en el primer trimestre sin presentar (2026: 752,97 €, acordado con la gestoría el 29/11/2026).';
alter table ajustes add column if not exists iva_ultimo_periodo text not null default 'compensar';
alter table ajustes drop constraint if exists ajustes_iva_ultimo_periodo_check;
alter table ajustes add constraint ajustes_iva_ultimo_periodo_check check (iva_ultimo_periodo in ('compensar', 'devolver'));
```
**SQL para Jose (antes de fusionar):** la migración y
```sql
update ajustes set iva_saldo_recuperado = 752.97, iva_ultimo_periodo = 'devolver' where id = 1;
select iva_saldo_recuperado, iva_ultimo_periodo from ajustes;
```

**Cálculo (`lib/calculo.ts`, puro, con tests):**
- `DatosCalc` gana `presentado303: (anio, t) => { c110, c78, c87, c71 } | null` (de `presentaciones.casillas`), `ivaSaldoRecuperado: number` y `ivaUltimoPeriodo: "compensar" | "devolver"`. `libro.ts` carga las casillas de los 303 del año (con el reintento sin columna, como siempre).
- `modelo303(d, anio, t)`:
  - **Trimestre presentado con casillas:** las bases y cuotas se siguen calculando (para B2 y el 390), pero [110], [78], [87] y [71] son los presentados, y lo que pasa al siguiente trimestre es lo real: [87] + (−[71] si fue «a compensar»).
  - **Primer trimestre del año sin presentar:** [110] = lo que deja el anterior (presentado o calculado) **+ `ivaSaldoRecuperado`**.
  - **4T con `ivaUltimoPeriodo = "devolver"`:** [78] = [110] entero, [87] = 0, [71] = [46] − [110]; si [71] < 0, es lo que se pide devolver. Con «compensar», como hoy.
  - Sin presentaciones ni saldo (otros años, tests), todo igual que hoy.
- `modelo390`: usa esos mismos trimestres. [85] (compensación de cuotas del ejercicio anterior) = lo aplicado en [78] durante el año que venga de años anteriores (el inicial y `ivaSaldoRecuperado`); [98] a devolver o [97] a compensar según `ivaUltimoPeriodo`; [662] con lo que quede. `cuadra` tiene que seguir siendo `true`. **Comprobar las casillas del 390 con sus instrucciones de 2026 y con lo que precargue la Sede en enero**; si algo no encaja, apuntarlo.

**Panel y bot:**
- Página del 4T (`/impuestos/2026/4`): nota bajo la [110]: «Incluye 752,97 € que no se arrastraron en el 303 del 2T (acordado con la gestoría el 29/11/2026)». Si es «devolver»: «Solicitud de devolución: {−[71]} € a tu IBAN {iban}» y el aviso de que Hacienda puede pedir justificarlo.
- «Preparar el 4T» lista las casillas que hay que teclear en la Sede, en orden (incluidas 110, 78, 87, 71 y la casilla de devolución con el IBAN).
- El aviso «A revisar en el cierre» de Impuestos cambia cuando `ivaSaldoRecuperado` está puesto: «752,97 € se aplican en el 303 del 4T» (ya no es un «a revisar»).
- El bot (consulta del 4T) dice lo mismo.

## Cómo sabremos que está bien

**Tests:**
- B1: el 24/01/2027 sale el aviso de domiciliación del 4T de 2026 y no se repite el 25; si todo sale a 0, no sale.
- B2: un 303 presentado con [71] 10 € y calculado −0,42 € da aviso; con −0,42 €, no.
- B3, con la serie real de 2026 (casillas de arriba) y un 4T con [46] = −30,49 €:
  - 1T, 2T y 3T devuelven sus casillas presentadas (−2,42 / −0,42 / 207,46);
  - 4T con «devolver» y saldo 752,97: [110] 752,97, [78] 752,97, [87] 0, [71] −783,46;
  - 4T con «compensar»: [110] 752,97, [78] 0, [87] 752,97, [71] −30,49;
  - sin saldo ni presentaciones: igual que hoy (los tests de la hoja y la gestoría no cambian);
  - el 390 de 2026 con «devolver»: `cuadra` es `true` y [98] = 783,46.
- `npm test`, typecheck, build, `npm run humo` (con `/impuestos/2026/4` y `/impuestos/2026/390`) e integración en el Mac de Jose.

## Riesgos y dudas

- **Instrucciones del 4T y del 390 de 2026:** si no permiten aplicar en la [78] más que la [46] en el último periodo, o el 390 pide las casillas de otra forma, se ajusta en enero antes de presentar.
- **Fecha de domiciliación:** se confirma con el calendario de 2027.
- **Si presenta la gestoría:** IVAn sirve para comprobar sus borradores; hay que darles la cifra de 752,97 € y el 130 del 1T bueno.
- **Requerimiento por la devolución:** previsible y contestable; la documentación ya está reunida.

## Notas de ejecución

Parte B ejecutada en `plan/cierre-4t`, en PR contra `wip/v0` (sin fusionar).

**B1 — Aviso de domiciliación.** `DOMICILIACION_EXCEPCIONES` en `lib/fiscal.ts` (hoy solo tiene
`"2026-4": "2027-01-27"`, que coincide con el valor por defecto). `avisosDeHoy` recibe un tercer
parámetro `saleAIngresar` (por defecto `false`, para no romper otras llamadas); `lib/cron.ts` lo
calcula cargando el libro del trimestre abierto y mirando si el 303 o el 130 salen a ingresar antes
de llamar a `avisosDeHoy`.

**B2 — Aviso de discrepancia.** Nuevo campo `c71Calculado` en `Modelo303` (lo que saldría con el
arrastre real, sin pisar por lo presentado) y `discrepancias303()` en `lib/libro.ts`, que compara
`presentaciones.importe` contra `c71Calculado` con un margen de 1 €. Añade el paso `revision303` a
`siguientesPasos` (recorre el libro actual y, en enero, también el anterior) y, en
`/impuestos/[anio]/[t]`, el aviso «IVAn calcula X» usa `c71Calculado` en vez de `c71` (que tras la
parte B3 es trivialmente igual a lo presentado) y el umbral pasa a 1 € solo para el 303 (el 130
sigue en 0,01 €, informativo). Con los datos reales de 2026 (1T a 3T), ninguno de los tres avisa:
las diferencias están por debajo de 1 € de redondeo.

**B3 — 303/390 con lo presentado y el saldo recuperado.** `modelo303` acepta `presentado303`,
`ivaSaldoRecuperado` e `ivaUltimoPeriodo` en `DatosCalc` (todos opcionales, sin tocar los fixtures
existentes). Si el trimestre está presentado, [110]/[78]/[87]/[71] son exactamente los presentados;
si no, [110] del primer trimestre sin presentar del año suma `ivaSaldoRecuperado`, y si es el 4T con
`ivaUltimoPeriodo === "devolver"`, [78] = [110], [87] = 0 y [71] = [46] − [110] (puede salir
negativo, a devolver). `modelo390` suma `ivaSaldoRecuperado` a `ivaCompensarInicial` en [85] y
reparte [97]/[98]/[662] según `ivaUltimoPeriodo` (por defecto, el de `ajustes`). `lib/libro.ts`
carga `presentaciones.casillas` del 303 (con el mismo patrón tolerante que ya usa el resto del
código si la migración de esa columna no está aplicada) y lo pasa como `presentado303`; también lee
`ajustes.iva_saldo_recuperado` y `ajustes.iva_ultimo_periodo` (migración 013). Verificado contra el
fixture real (`tests/fixtures/datos_2026.json`, que llega hasta octubre): usé los importes exactos
que el propio fixture da para 1T–3T con sus casillas reales, y 752,97 € de saldo, para comprobar que
`cuadra` sigue `true` en los tres escenarios (sin saldo, compensar, devolver) — no usé las cifras
aproximadas de noviembre del plan porque el fixture no llega a esos meses; la lógica es la misma.

**Panel y bot.** `/impuestos`: la tarjeta «A revisar en el cierre» pasa a «IVA a tu favor» (tono
informativo, sin fondo de aviso) en cuanto `ajustes.iva_saldo_recuperado` tiene valor.
`/impuestos/[anio]/4`: nota bajo las casillas con el importe que no se arrastró y, si
`iva_ultimo_periodo === "devolver"`, la nota de solicitud de devolución con el IBAN. `/impuestos/[anio]/390`:
`ultimo` por defecto viene de `ajustes.iva_ultimo_periodo` si no se pasa por la URL. El bot
(`resumen` del 4T) incluye las mismas dos notas (`nota_saldo_iva`, `nota_devolucion`) en el JSON que
ve el agente, para que las diga con sus palabras.

**Comprobado:** `npm test` (207/207), `npx tsc --noEmit` limpio, `npm run build`, `npm run humo`
(18/18 rutas) y `scripts/integracion/conversaciones.ts` (66/66) — todo contra el Postgres local de
pruebas, con la migración 013 aplicada solo ahí por `reset-db.sh`. **No se ha tocado el Supabase
real**: falta que Jose aplique `supabase/migrations/013_cierre_iva.sql` y el `update ajustes set
iva_saldo_recuperado = 752.97, iva_ultimo_periodo = 'devolver' where id = 1;` a mano antes de
fusionar.

**Revisión del PR #34:** `iva_saldo_recuperado` ya no depende de acordarse de borrarlo. Nueva
columna `ajustes.iva_saldo_recuperado_anio` (el año al que corresponde, 2026) y la función pura
`ivaSaldoRecuperadoDe(ajustes, anio)` en `lib/libro.ts`, que solo lo cuenta si `anio` coincide con
ella; se usa en `cargarLibro` y en las notas del panel (`/impuestos`, `/impuestos/[anio]/4`) y del
bot. Así, el 1T de 2027 no vuelve a sumar los 752,97 € del 4T de 2026 aunque nadie toque el dato.
Test en `tests/libro.test.ts` (`describe("ivaSaldoRecuperadoDe")`).
