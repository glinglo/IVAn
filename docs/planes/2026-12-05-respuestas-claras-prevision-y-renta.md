# Respuestas claras del bot, previsión del trimestre y Renta estimada

Estado: **Aprobado** (Jose, 05/12/2026)
05/12/2026 · Plan de Claude (proyecto IVAn)

**Se ejecuta por fases:** H.1 → H.2 → H.3, una por sesión de Claude Code y un PR por fase contra `wip/v0`. Este plan va en la rama `plan/respuestas-claras-h1`, donde se hace la H.1. Las siguientes, en `plan/respuestas-claras-h2` y `-h3`, cada una desde `wip/v0` con la anterior ya fusionada.

## Por qué

El 05/12 Jose preguntó al bot «¿cómo queda el 4T?» y recibió devengado, deducible, rendimiento acumulado y pagos anteriores, con los `**` del Markdown a la vista. Su conclusión: «al leer el mensaje no sé cuánto voy a pagar de cada modelo». Después, al comparar con lo que pagaba con la gestoría, surgieron tres preguntas que IVAn tendría que contestar solo:

1. **¿Cuánto pago o me devuelven de cada modelo?** Una línea por modelo, en lenguaje llano.
2. **¿Y al final del trimestre?** A 5 de diciembre falta la factura de diciembre (≈ 3.060 €), y el 130 pasa de ≈ 21 € a ≈ 570 €.
3. **¿Me va a dar un susto la Renta?** Jose prefiere pagar a cuenta durante el año a llevarse una sorpresa en junio. Con sus números de 2026, la Renta sale **a devolver ≈ 281 €**. El 7.744 € de la Renta 2025 vino casi entero de ≈ 38.000 € por la venta de una empresa (base del ahorro), no de la actividad.

## Decisiones (Jose, 05/12/2026)

- **El 130 se sigue calculando bien**, con la cuota de autónomo como gasto (casilla 02). No se paga de más a propósito: IVAn estima la Renta y dice cuánto apartar.
- **IVAn hace previsiones:** del trimestre en curso y del año, a partir de lo que se repite (clientes y suscripciones). Esto cambia la decisión del 23/11 «sin proyección de cierre de año». Toda previsión se marca con «≈» y dice qué ha supuesto.
- **Ingresos fuera de la actividad** (dividendos, venta de acciones o de un piso, intereses): Jose se los cuenta al bot y entran en la Renta estimada.

## Lo que NO cambia

- `lib/calculo.ts`: los modelos 303, 130, 349 y 390 se calculan igual. La previsión solo les pasa más datos.
- Lo que se presenta: las casillas de las páginas del trimestre y del 390 siguen siendo las de los datos reales, nunca las de la previsión.
- Regla técnica de Vela en páginas de servidor (sin funciones a componentes de Vela) y solo tokens de Vela, sin colores hex.

---

## Fase H.1 · Respuestas claras sobre impuestos (y sin `**`)

### El texto de un trimestre: `lib/textoBot.ts` (nuevo), con tests en `tests/textoBot.test.ts`

`textoTrimestre(r: DatosTextoTrimestre): string` es una función pura. Recibe las cifras ya calculadas y devuelve el mensaje. Formato (con los datos reales del 05/12):

```
4T de 2026 · hasta hoy
🟢 303 (IVA): te devuelven 785,00 € (incluye 752,97 € del 2T)
🔴 130 (IRPF): pagas 21,07 € (en 1T-3T adelantaste 802,96 € de más; se descuentan aquí)
⚪ 349: informativo, sin pago
⚪ 390: resumen del año, sin pago
Se presenta del 1 de enero al 1 de febrero. Domiciliación hasta el 27/01.
¿Quieres el detalle con las casillas?
```

**Reglas por modelo:**
- **303:**
  - [71] > 0 → 🔴 «pagas X»;
  - < 0 con «devolver» (4T) → 🟢 «te devuelven X»;
  - < 0 en los demás casos → 🟡 «a compensar X (se descuenta en el siguiente)»;
  - 0 → ⚪ «sin pago».
  - Si `ivaSaldoRecuperadoDe` > 0 en ese trimestre: «(incluye X € del 2T)».
- **130:** `resultado130Mostrado(c07)`.
  - > 0 → 🔴 «pagas X»; 0 → ⚪ «sin pago».
  - Si `adelantadoDeMas`: «adelantaste X € de más: se recupera en la Renta».
  - **Línea de lo adelantado:** si los 130 presentados de los trimestres anteriores suman más de 1 € por encima de los que calcula IVAn sin pagos reales (`modelo130` con `pagado130 = () => null`), añadir «(en 1T-3T adelantaste X € de más; se descuentan aquí)». Con los datos de hoy: 4.433,46 − (1.218,51 + 1.271,69 + 1.140,30) ≈ 802,96 €. Calcularlo, no copiar la cifra.
- **349:** «informativo, sin pago» si tiene líneas; si no tiene, no sale.
- **390:** solo en el 4T: «resumen del año, sin pago».
- **Presentados:** si un modelo ya está presentado, «presentado el dd/mm: pagaste X / te devuelven X», sin emoji de estado.
- **Plazo:**
  - «Se presenta del {apertura} al {fin}». Si algo sale a pagar, también «Domiciliación hasta el {finDomiciliacion}».
  - Si el plazo ya está abierto, «Quedan N días».
  - Si todo está presentado, nada.
- **Cabecera:** «{t}T de {año} · hasta hoy» si el trimestre está en curso; «{t}T de {año}» si está cerrado.
- `DatosTextoTrimestre` tiene campos opcionales `prevision` (H.2) y `renta` (H.3). Con ellos, la función añade una línea (ver esas fases); sin ellos, no la añade.

### El bot

- **Herramienta `resumen`** (`lib/agente.ts`): además de lo de ahora, devuelve `texto: textoTrimestre(...)`.
- **`SISTEMA`:**
  - «Cuando Jose pregunte cómo va o cómo queda un trimestre, o cuánto paga, contesta con el campo `texto` de `resumen` tal cual. Solo añade una frase si preguntó algo concreto. Las casillas, el devengado y el deducible, solo si pide el detalle.»
  - «En Telegram puedes usar **negrita**; nada de tablas ni de títulos con #.»
- **Formato en Telegram:**
  - Nueva `aHtmlTelegram(texto)` en `lib/texto.ts`:
    - escapa `&`, `<` y `>`;
    - convierte `**x**` en `<b>x</b>` y `` `x` `` en `<code>x</code>`;
    - quita los `#` de inicio de línea.
  - Las respuestas del agente (la de `lib/bot.ts` línea ~246 y cualquier otra que mande texto del agente) van con `parse_mode: "HTML"`.
  - Si Telegram rechaza el HTML («can't parse entities»), se reenvía en texto plano sin los `**`.
  - Tests de `aHtmlTelegram`: negrita, código, `<` y `&` en el texto, y `**` sin cerrar (queda literal y escapado).

### Comprueba

- Tests de `textoTrimestre`:
  - el caso de arriba;
  - un 3T presentado («presentado el 15/10: pagaste 207,46 € / 1.399,14 €»);
  - un trimestre con el 303 a compensar;
  - un trimestre sin 349.
- Integración: en la conversación «¿cómo queda el 4T?», la respuesta contiene «te devuelven» y «pagas», y no contiene `**`. Añadir la conversación a `scripts/integracion/conversaciones.ts`.
- `npm test`, typecheck, build, `npm run humo` y la integración en el Mac de Jose.
- Jose lo prueba en Telegram después de fusionar.

---

## Fase H.2 · Previsión a fin de trimestre (y de año)

### `lib/prevision.ts` (nuevo, puro), con tests en `tests/prevision.test.ts`

`prevision(libro: Libro, hasta: string, hoy: string): { datos: DatosCalc; supuestos: Supuesto[] }` devuelve los datos del libro más filas estimadas para los meses que faltan, desde el mes en curso incluido hasta `hasta` (fin del trimestre o del año):

- **Facturas:**
  - Un **cliente recurrente** es el facturado en al menos 2 de los 3 meses anteriores al mes en curso (el mismo criterio que `suscripciones`).
  - Por cada mes que falta sin factura a ese cliente, una factura con la base, el tipo, el IVA y la retención de su última factura, con fecha el último día del mes.
  - Hoy: Zapflow, 3.060 € en diciembre. Volta no es recurrente.
- **Gastos:**
  - Las suscripciones activas de `suscripciones(...)` (`lib/recordatorios.ts`).
  - Por cada mes que falta sin gasto de ese proveedor, un gasto que copia el último de ese proveedor (base, tipo, IVA, desglose y **`uso`**, para que la luz e internet sigan contando al 20,15 %), con fecha en ese mes.
- **Cuota de autónomo:** ya sale de `cuotaMes`.
- **`supuestos`:** lista legible de lo añadido: `{ tipo: "factura" | "gasto", nombre, mes, base }`. El texto la resume: «Supone: factura de diciembre a Zapflow (3.060 €) y N suscripciones (≈ X €)».
- **Trimestre o año ya cerrados:** sin supuestos; se devuelven los datos reales tal cual.

### Dónde se ve

- **`textoTrimestre`** (si el trimestre está en curso y hay supuestos), justo después de la línea del modelo que cambia:
  - «   → a fin de trimestre, ≈ X €»;
  - al final: «Previsión: supone {resumen de supuestos}».
  - Solo para el 303 y el 130, y solo si la diferencia con lo de hoy pasa de 5 €.
- **Página del trimestre en curso** (`/impuestos/[anio]/[t]`): bajo la cifra grande, «A fin de trimestre, ≈ X €» con un ⓘ que lista los supuestos. Las casillas para la Sede siguen siendo las reales.
- **Herramienta del bot `resumen`:** campo `prevision: { m303: c71, m130: aIngresar, supuestos }`.

### Comprueba (con los datos reales del 05/12)

- 4T de 2026: 130 ≈ 570 € (Claude calculó 568,78 € con una estimación de diciembre parecida); 303 ≈ −785/−790 €.
- **Tests:**
  - un cliente con 2 de 3 meses facturados entra y uno con 1 de 3 no;
  - un mes que ya tiene factura no se duplica;
  - un gasto con `uso = "vivienda"` conserva el `uso`;
  - con un trimestre cerrado no hay supuestos;
  - la previsión al 31/12 suma los meses que faltan del año.
- `npm test`, typecheck, build, humo e integración.

---

## Fase H.3 · La Renta estimada y «cuánto apartar»

### Datos: migración `014_otros_ingresos.sql`

```sql
create table if not exists otros_ingresos (
  id uuid primary key default gen_random_uuid(),
  titular_id uuid not null default titular_unico() references titulares(id),
  fecha date not null,
  concepto text not null,
  tipo text not null check (tipo in ('ahorro', 'general')),
  importe numeric(12,2) not null,
  retencion numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
alter table otros_ingresos enable row level security;
comment on table otros_ingresos is 'Ingresos fuera de la actividad que cuentan en la Renta: ahorro (dividendos, intereses, ganancias por venta de acciones, participaciones o inmuebles) o general (p. ej. un alquiler, ya en neto). importe = lo que tributa (la ganancia, no el precio de venta).';
```

- Añadir la tabla a `lib/copia.ts` (`TABLAS`, después de `titulares`; `CLAVE_ORDEN` = `id`) y a `lib/libro.ts` (`otrosIngresos` del año).
- **SQL para Jose, antes de fusionar:** la migración. Sin `update`: hoy no hay otros ingresos en 2026. Si Jose dice que sí los hay, los registra con el bot.

### Cálculo: `lib/renta.ts` (nuevo, puro), con tests en `tests/renta.test.ts`

- **Escalas por año en constantes**, con su fuente en un comentario. Si no hay escala para el año, se usa la última y la estimación lo dice («con las escalas de 2026»).
  - **Estatal 2026** (art. 63.1 LIRPF): 9,5 % hasta 12.450 €; 12 % hasta 20.200 €; 15 % hasta 35.200 €; 18,5 % hasta 60.000 €; 22,5 % hasta 300.000 €; 24,5 % a partir de ahí.
  - **Cataluña 2025-2026** (Decret-llei 5/2025): 9,5 % hasta 12.500 €; 12,5 % hasta 22.000 €; 16 % hasta 33.000 €; 19 % hasta 53.000 €; 21,5 % hasta 90.000 €; 23,5 % hasta 120.000 €; 24,5 % hasta 175.000 €; 25,5 % a partir de ahí.
  - **Ahorro 2026** (la estatal y la autonómica juntas): 19 % hasta 6.000 €; 21 % hasta 50.000 €; 23 % hasta 200.000 €; 27 % hasta 300.000 €; 30 % a partir de ahí.
  - **Mínimo personal:** 5.550 € (estatal y catalán).
  - La comunidad es Cataluña, fija. Con un comentario: si algún día hay titulares de otras comunidades, pasa a `ajustes`.
- **`estimarRenta(e: EntradaRenta): Renta`**, donde `EntradaRenta = { anio, rendimientoActividad, otrosGeneral, otrosAhorro, pagosACuenta }`:
  - **base general** = rendimiento de la actividad + `otrosGeneral`; **base del ahorro** = `otrosAhorro` (si es negativa, 0; las pérdidas no se compensan en esta versión).
  - **cuota general** = escala estatal(base general) − escala estatal(mínimo) + escala catalana(base general) − escala catalana(mínimo). El mínimo se aplica primero a la base general; si esta es menor que el mínimo, lo que sobra se aplica a la base del ahorro con su escala.
  - **cuota del ahorro** = escala del ahorro(base del ahorro), menos la parte del mínimo que haya ido ahí.
  - **resultado** = cuota total − pagos a cuenta. Positivo = a pagar en la Renta.
  - Devuelve también: tipo efectivo sobre la base general, **`apartar` = max(0, resultado)** y `supuestos` (los de abajo).
- **`pagosACuenta`** = 130 del año (los presentados y, para el resto, los de la previsión al 31/12 de la H.2) + retenciones de las facturas del año (con las previstas) + retenciones de `otros_ingresos`.
- **`rendimientoActividad`** = `pyg(prevision(libro, "{año}-12-31", hoy).datos, "{año}-12-31").rendimientoNeto`.
- **Supuestos, siempre a la vista:** declaración individual; sin hijos ni familiares a cargo; sin plan de pensiones; sin deducciones autonómicas; sin reducciones del art. 32.2. Es una estimación, no la Renta.

**Tests:**
- rendimiento 25.776,21 € y nada más → cuota estatal 2.421,93 €, catalana 2.451,94 €, total **4.873,87 €** (18,91 %); con 5.155,24 € pagados a cuenta → resultado **−281,37 €** (a devolver) y `apartar` 0;
- 38.000 € de ahorro sin retención → cuota del ahorro **7.860 €**: el caso de la Renta 2025;
- base general por debajo de 5.550 € → el mínimo que sobra se aplica al ahorro;
- año sin escala → usa la última y lo dice.

### Bot

- **Herramienta `registrar_otro_ingreso`** (fecha, concepto, tipo, importe, retención):
  - El agente pregunta lo que falte. En una venta, lo que tributa es la **ganancia** (precio de venta − lo que costó), no el precio de venta.
  - Si Jose no sabe si hubo retención, se guarda 0 y el agente lo advierte («si te retuvieron, dímelo y lo corrijo»).
  - Confirma: «Apuntado: X € de {concepto} (ahorro). Renta {año} estimada: …».
- **Herramienta `renta_estimada(anio)`:** devuelve `estimarRenta` y un texto corto.
- **`textoTrimestre`:** última línea antes del plazo: «Renta {año} (estimada): te devuelven ≈ X €» o «Renta {año} (estimada): ≈ X € a pagar en junio → aparta ≈ X €».

### Panel

- **`/impuestos`**, columna derecha, después de «Próximo», tarjeta «Renta {año} estimada»:
  - la cifra («te devuelven ≈ 281 €» o «≈ X € a pagar»);
  - si `apartar` > 0, «Aparta ≈ X € para junio», en amarillo;
  - el tipo efectivo;
  - los otros ingresos, si los hay;
  - el enlace «Cómo se calcula ›».
- **`/detalle/como-se-calcula`**, sección nueva «La Renta estimada»: bases, las dos escalas, el mínimo, los pagos a cuenta, el resultado y los supuestos.
- **«Por hacer» de Inicio:** si `apartar` > 0, un paso `info`: «Aparta ≈ X € para la Renta {año}».

### Comprueba

- Con los datos reales del 05/12: Renta 2026 ≈ **281 € a devolver** (cálculo de Claude del 05/12, con diciembre estimado); «Aparta» no sale.
- Por el bot, registrar «dividendos 1.000 €, sin retención»: la estimación sube 190 € (19 %). Borrarlo después: la integración tiene que poder hacerlo en la base de pruebas, no en la real.
- `npm test`, typecheck, build, humo (con `/impuestos` y `/detalle/como-se-calcula`) e integración.

---

## Riesgos y dudas

- **Previsión con un mes raro** (un cliente que no factura en diciembre, una suscripción cancelada): la previsión se equivoca y lo dice con sus supuestos. Apify, ya cancelado, puede seguir saliendo un mes como «suscripción», la misma falsa alarma conocida.
- **Las escalas cambian cada año:** en enero de 2027 hay que añadir las de 2027 cuando salgan. Hasta entonces se usan las de 2026, avisando.
- **Lo que no cuenta la estimación:** deducciones (vivienda antigua, donativos, autonómicas), mínimos familiares, plan de pensiones y tributación conjunta. Si Jose tiene alguno, la estimación sale más alta de lo real (lado prudente).
- **Ganancias y pérdidas patrimoniales:** en esta versión no se compensan; se apunta la ganancia neta a mano.

## Fuera de este plan

- Las vistas generadas desde Telegram (plan aparte). La previsión del año de la H.2 les sirve.
- Notas de voz (falta la clave de OpenAI).
- Más de una comunidad autónoma y tributación conjunta.

## Notas de ejecución (las rellena Claude Code)

**Fase H.1 ejecutada el 05/12/2026, en `plan/respuestas-claras-h1`.**

- `lib/textoBot.ts` (nuevo): `textoTrimestre(r: DatosTextoTrimestre)`, pura, con `tests/textoBot.test.ts` (4 casos del plan). Decisiones no detalladas en el plan:
  - El 349 y el 390 son informativos: si ya están presentados, la línea es «349: presentado el dd/mm» / «390: presentado el dd/mm» (sin «pagaste/te devuelven», que no les pega). El 303 y el 130 presentados sí usan «pagaste X / te devuelven X» como pide el plan.
  - El saldo de IVA no arrastrado (`saldoRecuperado`) siempre dice «del 2T»: como ya hacía `nota_saldo_iva` en `agente.ts`, es el único caso real (2026) y no hay en la base un campo de qué trimestre lo originó. Si algún año fuera de otro trimestre, habría que añadir ese dato a `ajustes`.
  - «¿Quieres el detalle con las casillas?» se añade siempre al final (el plan no dice cuándo omitirlo).
  - La línea de plazo (y su «Domiciliación hasta…») se omite solo si 303, 130, 349 (si tiene líneas) y 390 (si aplica) están TODOS presentados; si falta alguno, se muestra.
  - `adelantadoAnteriores` (lib/libro.ts) se calcula comparando el `[05]` de `modelo130(t)` con pagos reales y con `pagado130 = () => null`: son exactamente las dos sumas que pide el plan, sin tener que sumar trimestre a trimestre a mano.
- `lib/fiscal.ts`: `fechaCorta(iso)` ("27/01", sin año) para el plazo y los «presentado el dd/mm».
- `lib/texto.ts`: `aHtmlTelegram(texto)` + tests (negrita, código, `<`/`&`, `**` sin cerrar, `#` de título).
- `lib/agente.ts`: la herramienta `resumen` añade `texto` (vía `datosTextoTrimestre` + `textoTrimestre`); `SISTEMA` dice que conteste con ese campo tal cual y que puede usar `**negrita**` en Telegram.
- `lib/bot.ts`: la respuesta del agente se manda con `aHtmlTelegram(...)` y `parse_mode: "HTML"`; si Telegram rechaza el HTML (`GrammyError` con «can't parse entities»), se reenvía en texto plano sin `**`.
- `scripts/integracion/conversaciones.ts`: nueva conversación «¿cómo queda el 4T?» que reproduce el cierre del 4T (casillas del 1T-3T + saldo de 752,97 € + «devolver», como en `tests/calculo.test.ts`) para que el 303 salga a devolver y el 130 a pagar a la vez; comprueba que la respuesta del bot lleva «te devuelven» y «pagas» y no lleva `**`. El caso deja el estado (ajustes y casillas) como estaba, para no afectar a los casos siguientes.
- Comprobado: `npm test` (220/220), `npm run typecheck`, `npm run build`, `npm run humo` (18/18 rutas) y `npx tsx scripts/integracion/conversaciones.ts` (67/67 casos) en el Mac de Jose.
- Pendiente (fuera de esta fase): probarlo en Telegram de verdad, que lo hace Jose tras fusionar, como dice el plan.

**Fase H.2 ejecutada el 05/12/2026, en `plan/respuestas-claras-h2` (desde `wip/v0` con la H.1 ya fusionada).**

- `lib/prevision.ts` (nuevo): `prevision(libro, hasta, hoy)`, pura, con `tests/prevision.test.ts` (los 5 casos del plan, más uno extra para la distinción «recurrente» vs. «activa» de los gastos). Decisiones no detalladas en el plan:
  - **Clientes recurrentes:** se agrupan por `nif_cliente` normalizado (o, si no hay, por el nombre) y se exige facturado en 2 de los 3 meses anteriores al mes en curso, **sin** exigir factura en el último mes cerrado (a diferencia de las suscripciones de abajo): el plan solo pide esa condición para los clientes, y así entra Zapflow aunque su última factura sea la de noviembre.
  - **Suscripciones activas:** el plan dice «las suscripciones activas de `suscripciones(...)`», pero esa función (lib/recordatorios.ts) solo devuelve nombre y coste, no la fila completa (base, tipo, IVA, desglose, uso) que hay que copiar. En vez de llamarla y luego tener que volver a buscar esa fila por nombre (frágil: `suscripciones` no expone la clave de agrupación), `prevision.ts` reimplementa el mismo criterio exacto directamente sobre `GastoLista` (2 de los 3 meses anteriores **y** gasto confirmado en el último mes cerrado, que es justo lo que hace `suscripciones` para separar «activa» de «sin factura del último mes»). Para no duplicar la normalización del proveedor, se exporta `claveProveedor` de `lib/recordatorios.ts` (antes privada) y la reutiliza.
  - **Fecha de la factura o gasto previsto:** el último día del mes en los dos casos. El plan solo lo pide explícitamente para las facturas («con fecha el último día del mes»); para los gastos solo dice «con fecha en ese mes», así que se usó el mismo criterio por simplicidad (no afecta al trimestre en el que cuenta).
  - `resumenSupuestos(supuestos)`: una frase por factura («factura de {mes} a {cliente} ({base})») y, si hay gastos, «N suscripciones (≈ {suma de sus bases})» en singular o plural. Varias partes se unen con «y».
- `lib/textoBot.ts`: nuevo campo opcional `prevision` en `DatosTextoTrimestre` (`{ m303?, m130?, resumen }`). `textoTrimestre` añade «   → a fin de trimestre, ≈ X €» justo después de la línea de cada modelo presente en `prevision`, y al final «Previsión: supone {resumen}.» — pero solo si `r.prevision` existe. Decisión: quien llama (`lib/agente.ts`) solo pone el objeto `prevision` si al menos uno de los dos modelos pasa el umbral de 5 €; si hay supuestos pero ninguno mueve la cifra más de 5 €, no se añade nada (ni la frase final), para no mostrar un «Previsión: supone…» sin ningún número que lo acompañe. Tests nuevos en `tests/textoBot.test.ts`.
- `lib/agente.ts`: en la herramienta `resumen`, cuando el trimestre está en curso y `prevision(...)` devuelve supuestos, se calculan `modelo303`/`modelo130` con los datos previstos y se pasan dos vistas distintas: a la herramienta (JSON que puede leer el agente) `{ m303: c71, m130: aIngresar, supuestos }` tal como pide el plan (aIngresar nunca negativo); a `datosTextoTrimestre` (para el umbral y la línea del texto) `{ m303: c71, m130: c07 }` crudo, coherente con el campo `c07` que ya usa esa función para «lo de hoy».
- Página `/impuestos/[anio]/[t]`: bajo la cifra grande, si el trimestre es el que está en curso y el modelo mostrado es 303 o 130 (no el 349), «A fin de trimestre, ≈ X €» con una ⓘ (`Tooltip`, mismo patrón que `app/(panel)/page.tsx`) con «Supone: {resumen}.». A diferencia del texto del bot, aquí no se aplica el umbral de 5 €: se muestra siempre que haya supuestos, porque el plan solo pide el umbral «en textoTrimestre». Las casillas de la Sede siguen siendo las reales (no se tocan).
- Verificación de las cifras reales del plan («130 ≈ 570 €; 303 ≈ −785/−790 €»): no reproducibles contra la base de pruebas local de `scripts/integracion` (un fixture propio, más pequeño, no los datos reales de producción). Se comprobó en su lugar, con un script suelto contra esa base de pruebas, que la lógica se comporta como se espera: el único supuesto detectado es la factura de diciembre a Zapflow (el mismo hueco que describe el plan), el 303 no cambia (cliente UE/ISP, sin IVA español) y el 130 sube de forma notable con el ingreso previsto — igual de cualitativo que el ejemplo del plan, aunque con otras cifras por ser otra base de datos.
- Comprobado: `npm test` (232/232), `npm run typecheck`, `npm run build`, `npm run humo` (18/18 rutas) y `npx tsx scripts/integracion/conversaciones.ts` (67/67 casos, incluida «¿cómo queda el 4T?» que ya ejercita la previsión del 4T en curso) en el Mac de Jose.
- Pendiente (fuera de esta fase): que Jose compruebe en producción que «130 ≈ 570 €; 303 ≈ −785/−790 €» con sus datos reales, y la H.3 (Renta estimada).
- A petición de Jose durante la revisión: el `SISTEMA` de `lib/agente.ts` ya no deja que el agente añada `nota_saldo_iva` ni `nota_devolucion` (del `m303` de la herramienta `resumen`) al contestar con `texto` tal cual, porque esas notas ya van dentro de `texto` (vía `textoBot.ts`); solo se usan si Jose pide el detalle.

**Fase H.3 ejecutada el 05/12/2026, en `plan/respuestas-claras-h3` (desde `wip/v0` con la H.1 y la H.2 ya fusionadas).**

- `supabase/migrations/014_otros_ingresos.sql`: tal cual el plan. **No se ha aplicado a Supabase** (ni prod ni staging): la aplica Jose antes de fusionar, como pedía. Sí se aplicó a la base de pruebas local (`scripts/integracion/reset-db.sh` la recorre entera), para poder pasar `npm run humo` y la integración.
- `lib/copia.ts`: `otros_ingresos` en `TABLAS` (después de `titulares`) y en `CLAVE_ORDEN` (`id`), tal cual el plan.
- `lib/libro.ts`: `OtroIngreso` (interfaz) y `Libro.otrosIngresos`; `cargarLibro` la carga con el mismo patrón defensivo que `bienes_inversion`/`presentaciones.casillas` (si la tabla no existiera por no haber aplicado la 014, no tumba el panel: se queda en `[]`). Nuevo `clave: "renta"` en `Paso` y `ContextoPasos.rentaApartar?: { anio, importe }`; `siguientesPasos` añade el paso `info` «Aparta ≈ X € para la Renta {año}» si `rentaApartar.importe > 0`; `contextoPasos` lo calcula con `rentaDelAnio(libro, hoy)` (import a nivel de módulo: sin ciclo real, porque `lib/renta.ts` solo importa `Libro` como tipo).
- `lib/renta.ts` (nuevo, puro): `estimarRenta` y `rentaDelAnio`, tal cual el plan. Las 4 cifras de prueba del plan (estatal 2.421,93 €, catalana 2.451,94 €, total 4.873,87 €, 18,91 %, resultado −281,37 €; cuota del ahorro 38.000 € → 7.860 €) comprobadas a mano antes de escribir el test y salen exactas. Decisiones no detalladas en el plan:
  - `rentaDelAnio` suma el 130 de los 4 trimestres (presentado o, si no, `modelo130(datosPrevistos, anio, t).aIngresar`) **y además** las retenciones de las facturas y de `otros_ingresos`: no es doble cuenta, porque el `[07]` del 130 ya resta las retenciones del año (igual que `irpfACuenta` en `lib/libro.ts`, que suma lo mismo); juntos dan el total que de verdad ha llegado a Hacienda por cuenta de Jose.
  - Dos tests de más, sin pedirlos el plan: uno de `estimarRenta` con pérdidas en el ahorro (confirma que la base nunca es negativa) y tres de `rentaDelAnio` con un `Libro` mínimo (una sola factura de enero, sin recurrencia, para que la previsión no añada nada y las cifras sean exactas a mano).
- `lib/textoBot.ts`:
  - **A petición de Jose, de paso con esta fase:** la línea «→ a fin de trimestre» (de la H.2) ya no muestra un importe con signo; usa las mismas palabras que la línea de su modelo. Nuevas `fraseResultado303(c71, devolucion, aproximado?)` y `fraseResultado130(c07, aproximado?)`, que `linea303`/`linea130` y las dos líneas de previsión comparten — así no hay dos sitios con la lógica de «pagas/te devuelven/a compensar/sin pago». La del 130 usa `resultado130Mostrado(c07).aIngresar`, como pedía Jose. Test de H.2 actualizado al nuevo formato (`pagas ≈ X €` en vez de `≈ X €`) y tests nuevos para las cuatro frases del 303 y la del 130.
  - `DatosTextoTrimestreRenta` y `lineaRenta` (exportada, la usa también `lib/agente.ts`): «Renta {año} (estimada): te devuelven ≈ X €» o «… ≈ X € a pagar en junio → aparta ≈ X €», como última línea antes del plazo.
- `lib/agente.ts`:
  - `registrar_otro_ingreso` inserta en `otros_ingresos` tal cual lo manda el agente (sin más validación: la tabla ya tiene el `check` de `tipo`) y devuelve `renta_estimada: { anio, resultado, apartar, texto }` con el texto de `lineaRenta`, más `aviso` si no se dio retención. `renta_estimada(anio)` devuelve `estimarRenta`/`rentaDelAnio` con ese mismo `texto` añadido (el plan pedía «devuelve estimarRenta y un texto corto»).
  - `SISTEMA`: dos frases nuevas, para pedir lo que falte en `registrar_otro_ingreso` (con el matiz de la ganancia, no el precio de venta, y el aviso de retención desconocida una sola vez) y para que la Renta no se confunda con la Renta ya hecha.
  - La herramienta `resumen` añade siempre el campo `renta` (y lo pasa a `datosTextoTrimestre`), para cualquier año y trimestre que se consulte, no solo el año en curso: el plan no lo acota, y `rentaDelAnio` no hace nada raro con años cerrados (la previsión no tiene nada que extrapolar si `hoy` ya pasó del 31/12 de ese año).
- Panel:
  - `/impuestos`: tarjeta «Renta {año} estimada» en la columna derecha de escritorio (el `<aside>` que ya existe solo para pantallas grandes), después de «Próximo», como pide el plan; no se duplica en la vista de móvil porque el plan dice «columna derecha» y esa sección no tiene equivalente móvil hoy (como «Pagado cada año», que sí lo tiene por separado). Los «otros ingresos, si los hay» se resumen como «incluye X € de ahorro» (no se desglosa general/ahorro: con una sola cifra ya se entiende que hay algo más que la actividad).
  - `/detalle/como-se-calcula`: sección «La Renta estimada» añadida solo con `periodo === null` (vista del año completo): la Renta es un concepto anual, no tiene sentido por trimestre, y el plan no lo dice explícitamente pero el resto de la página sí distingue año/trimestre en todas sus demás secciones.
  - «Por hacer» de Inicio: sin cambios de código aparte de lo de `lib/libro.ts` de arriba; `components/AvisosInicio.tsx` ya pinta cualquier `Paso` de forma genérica, así que el nuevo paso `renta` no necesitó tocar ese componente.
- `scripts/integracion/conversaciones.ts`: dos casos nuevos, antes de «/panel da un enlace firmado» — «¿Cómo queda la Renta?» (usa `renta_estimada`) y «Dividendos 1.000 €, sin retención» (usa `registrar_otro_ingreso` y comprueba que la estimación sube exactamente 190 € = el 19 % del primer tramo del ahorro, porque en los datos de prueba el mínimo ya lo agota la actividad); borra la fila de `otros_ingresos` al final para no afectar a los casos de copia/restauración que vienen después.
- Comprobado: `npm test` (243/243), `npm run typecheck`, `npm run build`, `npm run humo` (18/18 rutas, incluidas `/impuestos` y `/detalle/como-se-calcula` con las tarjetas nuevas) y `npx tsx scripts/integracion/conversaciones.ts` (69/69 casos) en el Mac de Jose.
- Pendiente (fuera de esta fase): que Jose aplique la migración 014 en Supabase antes de fusionar, y compruebe en producción la cifra real de la Renta 2026 (≈ 281 € a devolver) y el registro de un otro ingreso de verdad.
