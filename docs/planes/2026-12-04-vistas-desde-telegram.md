# Vistas desde Telegram: preguntas al bot que abren una página hecha para esa pregunta

**Estado:** Aprobado (06/12/2026) · **Fecha:** 04/12/2026 (revisado el 05/12, tras el cierre y las fases H) · **Prioridad:** 2

## Por qué

Jose lo hace todo por Telegram. Hoy, si pregunta «¿cómo va el 3T?», el bot contesta con el texto fijo del trimestre (H.1). La idea es que, además de ese texto, el bot le dé un botón a una **vista**: una página del panel montada para esa pregunta, con las cifras, los gráficos y lo que conviene mirar. En vez de un panel fijo, cada pregunta tiene su página.

Por qué ahora: es el «wow» del proyecto para construir en público (vídeo de 15 segundos: pregunta → botón → página). El 03/12 Abacum presentó «Sparks», que hace algo parecido para equipos de finanzas desde su propio panel. IVAn lo hace para un autónomo y desde Telegram.

Diseño en el lienzo del panel, fila «Idea 04/12 · Vistas que crea el bot desde Telegram» (https://claude.ai/artifact/M9CekvBAAgtGMCAjgatDMf). Las cifras de las maquetas son orientativas (hoja de 2026, redondeadas); las de verdad salen del código.

## Decisiones (Jose, 04/12/2026)

- **Primera versión con tres vistas:** trimestre, previsión del año y camino al objetivo.
- **Compartir sin euros: fuera** de esta versión (va con la vista previa en Telegram, ver «Fuera»).
- **Las vistas son vivas:** se guarda la pregunta y sus parámetros, no las cifras. Al abrir el botón días después, las cifras se recalculan. (Cuando exista «Compartir», ese enlace sí guardará una foto fija.)

## Qué cambia respecto al borrador del 04/12

El cierre (PR #34) y las fases H (PR #35-#37) ya están en `wip/v0`. Eso simplifica el plan:
- **La previsión no inventa una regla nueva:** usa `prevision()` de `lib/prevision.ts` (clientes recurrentes y suscripciones activas), la misma que el bot. Diciembre sale como la última factura de Zapflow.
- **La Renta estimada** (`rentaDelAnio`, H.3) entra en la vista de previsión.
- **El 303 del 4T ya lleva el saldo** de 752,97 € y la devolución: la vista lo enseña sin hacer nada.
- **La migración es la 015** (la 014 es `otros_ingresos`).
- **El trimestre no necesita herramienta nueva:** `resumen` crea la vista sola, como pidió Jose al principio («me da el resumen que me da ahora y además un link»).

## Principios

1. **Claude no escribe cifras.** Claude elige el tipo de vista y el periodo. Las cifras, la frase de resumen y los avisos los calcula el código.
2. **La vista y el texto del bot no se pueden contradecir.** Los dos salen de las mismas funciones. Lo que hoy calcula el caso `resumen` de `lib/agente.ts` (303, 130 y 349 del trimestre, presentado o no, y la previsión a fin de trimestre) se saca a una función compartida, y la usan el bot y la vista.
3. **Bloques, no páginas a medida.** Una vista es una lista de bloques de un catálogo pequeño (cifra, barras por mes, desglose, aviso, impuestos…). En esta versión el código decide qué bloques van en cada tipo según los datos. Que Claude elija los bloques queda para cuando haya más tipos.
4. **Cada cifra lleva a su origen.** Las líneas del desglose se tocan y abren un `Sheet` con las facturas, los gastos o las cuotas que la forman.
5. **No se toca `lib/calculo.ts`.**

## Alcance

**Sí:**
1. Tabla `vistas` (migración `015_vistas.sql`).
2. `lib/vistas.ts`: catálogo de bloques y composición de las tres vistas (puro, con tests), más crear y cargar.
3. `resumen` crea la vista del trimestre; herramienta nueva `crear_vista` para la previsión y el objetivo (y para un trimestre si Jose la pide así: «enséñame el 2T»).
4. Página `/vistas/[id]` en el panel, con componentes de Vela.
5. El bot manda su respuesta de siempre con un botón «📊 Abrir la vista».
6. `/acceso`: si el enlace ha caducado pero hay sesión, entra igual (para reabrir una vista días después).

**Fuera:**
- **Compartir sin euros** y la **vista previa con miniatura en Telegram.** Las dos necesitan una página pública (o una imagen generada) fuera de la sesión. Hoy la vista está detrás de la cookie, así que Telegram no puede hacer la miniatura de la maqueta: en esta versión sale un botón.
- **Preguntas sugeridas** al pie de la vista («Compáralo con el 3T de 2025»). Telegram no deja abrir un chat con un texto ya escrito; habría que usar `/start` con códigos. Para otra vuelta.
- Lista de vistas anteriores en el panel.
- Que Claude elija los bloques.

## Cambios, archivo por archivo

Rama `plan/vistas-desde-telegram`, desde `wip/v0`.

### Datos: migración `015_vistas.sql`

```sql
-- Vistas que crea el bot al responder una pregunta. Se guarda la pregunta y sus parámetros, no
-- las cifras: la vista se recalcula cada vez que se abre.
create table if not exists vistas (
  id uuid primary key default gen_random_uuid(),
  titular_id uuid not null default titular_unico() references titulares(id),
  tipo text not null check (tipo in ('trimestre', 'prevision', 'objetivo')),
  anio int not null,
  trimestre int check (trimestre between 1 and 4),
  pregunta text,
  created_at timestamptz not null default now()
);
alter table vistas enable row level security;
create index if not exists vistas_titular_idx on vistas (titular_id, created_at desc);
```

Los permisos de `service_role` ya los dan los privilegios por defecto de la 005.

**SQL para Jose (en Supabase, antes de fusionar):** el contenido de la migración y, para comprobarlo, `select count(*) from vistas;` (debe dar 0).

### Cálculo compartido del trimestre

- Sacar de `ejecutar("resumen")` en `lib/agente.ts` el cálculo del trimestre a una función pura, p. ej. `trimestreCompleto(libro, anio, t, hoy)` en `lib/libro.ts` (o un archivo nuevo `lib/trimestre.ts`). Devuelve lo que ya se calcula: `m303`, `m130`, `m349`, lo presentado de cada modelo, `enCurso`, la previsión a fin de trimestre (`prevision` + `modelo303`/`modelo130` con sus `supuestos`) y la nota del saldo/devolución del 4T.
- `resumen` pasa a usarla. **Lo que devuelve `resumen` y su `texto` no cambian** (los tests de `textoBot` y las conversaciones de integración tienen que seguir igual).

### `lib/negocio.ts`

- `bolsilloMes(libro, mes, prev?: Prevision)`: si llega `prev`, suma al facturado y a los gastos del mes los `supuestos` de ese mes (los gastos de vivienda con la afectación, como hoy) y calcula el IRPF con `prev.datos`. Sin `prev`, exactamente igual que hoy (los tests de Inicio no cambian).
- `escenarioObjetivo(b: Bolsillo, deltaFacturacionMensual: number): number` = `round2(b.alMes + 0,8 × delta)`. Es la misma aproximación que `facturacionParaObjetivo` (IRPF al 20 % del beneficio, gastos y cuota iguales).

### `lib/vistas.ts` (nuevo)

```ts
export type TipoVista = "trimestre" | "prevision" | "objetivo";
export interface ParamsVista { id: string; tipo: TipoVista; anio: number; trimestre: number | null; pregunta: string | null; creada: string }

export type Bloque =
  | { tipo: "cifra"; titulo: string; valor: number; unidad?: "al mes"; aprox?: boolean; nota?: string; comparaciones?: { texto: string; pct: number | null }[] }
  | { tipo: "barrasMes"; titulo: string; meses: { mes: string; estimado?: boolean; abierto?: boolean; porCliente: { cliente: string; base: number }[] }[] }
  | { tipo: "desglose"; titulo: string; lineas: LineaDesglose[]; total: { texto: string; valor: number } }
  | { tipo: "aviso"; tono: "atencion" | "info" | "bien"; texto: string }
  | { tipo: "impuestos"; titulo: string; filas: FilaImpuesto[]; nota?: string; plazo?: string }
  | { tipo: "anioAnio"; anios: { anio: number; valor: number; estimado?: boolean }[] }
  | { tipo: "progreso"; actual: number; objetivo: number }
  | { tipo: "escenarios"; filas: Escenario[]; nota: string }
  | { tipo: "supuestos"; lineas: string[] };

export interface LineaDesglose { texto: string; valor: number; origen: { texto: string; valor: number; href?: string }[] } // valor con signo
export interface FilaImpuesto { modelo: "303" | "130" | "349"; casilla: string; importe: number; estado: "presentado" | "calculado" | "previsto"; frase: string; fecha?: string }
export interface Escenario { texto: string; teQuedaAlMes: number; pctObjetivo: number; dependenciaPct: number | null; llega: boolean; destacado?: boolean }

export interface VistaCompuesta { titulo: string; frase: string; periodo: string; bloques: Bloque[]; datos: Record<string, number | string | null> }

export function vistaTrimestre(ctx: CtxVista, anio: number, t: number): VistaCompuesta
export function vistaPrevision(ctx: CtxVista, anio: number): VistaCompuesta
export function vistaObjetivo(ctx: CtxVista, anio: number): VistaCompuesta
export async function cargarCtxVista(anio: number, hoy: string): Promise<CtxVista> // libro del año (y del anterior si hace falta), histórico de ingresos
export async function crearVista(p: Omit<ParamsVista, "id" | "creada">): Promise<string> // inserta y devuelve el id
export async function cargarVista(id: string): Promise<ParamsVista | null>
```

`frase` es el resumen de una o dos frases que va arriba de la página. `datos` son cifras clave ya redondeadas, por si Claude necesita alguna para contestar.

Las frases de impuestos («pagas», «te devuelven», «a compensar») salen de los mismos textos de `lib/textoBot.ts` / `lib/impuestos.ts` que usa el bot, para que diga lo mismo. Sin `**`: la página no es Telegram.

**Vista «trimestre» (`anio`, `t`):**
- Título «Tu {t}T de {anio}»; periodo «julio–septiembre».
- Frase: «Facturaste {X}, un {N} % más/menos que en el {t−1}T» y, si hay histórico, «y un {M} % más/menos que en el {t}T de {anio−1}». El trimestre anterior al 1T es el 4T del año anterior (otro `cargarLibro`). El mismo trimestre del año anterior sale de `cargarHistoricoIngresos` (acumulado del 130 del {t}T menos el del {t−1}T) o del libro de ese año si tiene facturas.
- Bloques:
  1. `cifra` facturado del trimestre (base), con las dos comparaciones.
  2. `barrasMes` con los tres meses, apilado por cliente.
  3. `aviso` si el cliente principal del año facturó en algún mes del trimestre menos del 75 % de su mediana mensual del año: «En agosto {cliente} facturó {X}, un {N} % menos que un mes normal ({mediana})». Y si en el trimestre hay clientes que no estaban en el anterior: «Sin {cliente}, el trimestre habría bajado un {N} %».
  4. `desglose` «Te quedó limpio», con `bolsillo(libro, mesesCerrados(anio, t, hoy))`: facturado (origen: sus facturas, con enlace al PDF por `/api/archivo` si la factura tiene archivo guardado), gastos (origen: sus gastos, con «Casa 20,15 %» en los de vivienda), cuota de autónomo (origen: los meses) e IRPF a cuenta (origen: «20 % del beneficio de cada mes», enlace a «Cómo se calcula»). Total y «≈ {alMes} al mes».
  5. `impuestos` con `trimestreCompleto`: 303 [71], 130 [19] y 349. Presentado: el importe presentado y su fecha. Sin presentar: el calculado y el plazo. En el 4T, la nota del saldo de 752,97 € y de la devolución, como en el bot.
- **Trimestre en curso** (p. ej. el 4T en diciembre): el facturado y las barras llevan lo que haya hasta hoy, con el mes abierto marcado; el desglose solo los meses cerrados (como Inicio); los impuestos como «previsto a fin de trimestre» con sus supuestos (`resumenSupuestos`), igual que el texto del bot.

**Vista «previsión» (`anio`):**
- Para el año en curso. Para un año cerrado, la misma vista sin meses estimados (título «Tu {anio}»).
- Con `prev = prevision(libro, \`${anio}-12-31\`, hoy)`.
- Frase: «Si se repite lo de siempre, cierras {anio} con ≈ {X} facturados, un {N} % más/menos que en {anio−1}». Si los tres años anteriores ya bajaban, añade «Es el tercer año seguido que facturas menos» (solo si es verdad con el histórico).
- Bloques:
  1. `cifra` ≈ total del año, con «{real} ya facturados + ≈ {previsto} en {meses}».
  2. `barrasMes` de los 12 meses, con los estimados marcados.
  3. `anioAnio`: histórico del 130 del 4T de los tres años anteriores más el actual estimado.
  4. `cifra` «Te quedará limpio» (≈ al mes): `bolsillo` de los meses cerrados más los que faltan con `bolsilloMes(libro, mes, prev)`. Con `progreso` si hay objetivo.
  5. `impuestos` del 4T: el 303 y el 130 previstos a fin de trimestre con `trimestreCompleto` (con los datos del 05/12, el 303 ≈ 785 € a devolver y el 130 ≈ 592 €), y la nota del saldo.
  6. `cifra` «Renta {anio} estimada» con `rentaDelAnio`: «te devuelven ≈ X» o «pagas ≈ X», y «aparta ≈ {apartar}» si toca. Con la nota de que es una estimación.
  7. `supuestos`: `resumenSupuestos(prev.supuestos)` y «ningún cliente nuevo».

**Vista «objetivo» (`anio`):**
- Si no hay `ajustes.objetivo_neto_mensual`: la vista dice cómo ponerlo (`/ajustes objetivo: 3000`) y nada más.
- Frase: «Te faltan ≈ {X} limpios al mes» o «Ya llegas a tu objetivo»; y cuál es el camino que más ayuda.
- Bloques: `cifra` «Hoy te queda limpio» (`bolsillo` de los meses cerrados del año) con `progreso`; `cifra` doble «Facturas {facturado/n} al mes · Harían falta ≈ {facturacionParaObjetivo}» (la misma función que Inicio); `escenarios`; nota del cálculo.
- **Escenarios** (con `escenarioObjetivo`):
  - «Subir a {cliente principal} un 10 %»: delta = 10 % de su media mensual.
  - «Un proyecto como el de {otro cliente} cada mes»: delta = la base media de las facturas de los clientes que no son el principal. Solo si hay alguno.
  - «Un cliente nuevo de {D} al mes»: D = lo que falta entre 0,8, redondeado hacia arriba a 50 €, así que siempre llega. Se marca como `destacado`.
  - Para cada uno, la parte del cliente principal después del cambio (riesgo desde el 70 %, como `dependencia`).

### Agente: `lib/agente.ts`

- **`resumen`:** gana una propiedad opcional `pregunta` («La pregunta de Jose tal cual»). Al final crea la vista del trimestre (`crearVista({ tipo: "trimestre", anio, trimestre: t, pregunta })`) y la deja preparada para el botón (ver abajo). **No** añade el enlace al JSON que ve Claude, para que no lo pegue en el texto.
- **Herramienta nueva `crear_vista`:**
  ```ts
  {
    name: "crear_vista",
    description: "Prepara una página del panel para la pregunta de Jose; el bot pone el botón para abrirla. Úsala cuando pregunte cómo cerrará el año (prevision) o qué le falta para su objetivo (objetivo). Para cómo va un trimestre usa resumen, que ya la prepara; usa tipo trimestre solo si pide ver un trimestre sin preguntar por los impuestos.",
    input_schema: { type: "object", properties: {
      tipo: { type: "string", enum: ["trimestre", "prevision", "objetivo"] },
      anio: { type: "integer" }, trimestre: { type: "integer", minimum: 1, maximum: 4 },
      pregunta: { type: "string", description: "La pregunta de Jose tal cual" } }, required: ["tipo", "pregunta"] },
  }
  ```
  Devuelve `{ ok, titulo, frase, datos }` (sin enlace). Por defecto: año actual; trimestre actual.
- En `SISTEMA`: «Cuando prepares una vista, contesta como siempre (en un trimestre, el `texto` de `resumen` tal cual; en la previsión o el objetivo, 2-4 frases a partir de su `frase` y sus `datos`). No pegues enlaces: el botón lo pone el bot.»
- `responder` devuelve `{ texto: string; vista?: { url: string; titulo: string } }` en vez de `string`. `url` = `enlacePanel(\`/vistas/${id}\`)`. Si en la misma respuesta se crean varias vistas, va la última.

### Bot: `lib/bot.ts`

- Donde hoy responde con `aHtmlTelegram(respuesta)` y `parse_mode: "HTML"`: si hay `vista`, añade `reply_markup: new InlineKeyboard().url("📊 Abrir la vista", vista.url)` y `link_preview_options: { is_disabled: true }`. **También en el reenvío en texto plano** cuando falla el HTML.
- `AYUDA`: «📊 "¿Cómo va el 3T?", "¿cómo cierro el año?", "¿qué me falta para los 3.000 €?" → te contesto y te preparo una página con los detalles».
- Adaptar los demás sitios que llaman a `responder` (y `scripts/integracion`) al nuevo tipo de vuelta.

### Acceso: `app/acceso/route.ts` y `app/sin-acceso/page.tsx`

- Si el token del enlace no vale **pero hay cookie de sesión válida**, redirige a `rutaSegura(ir)` en vez de a `/sin-acceso`. Así el botón de una vista funciona días después mientras dure la sesión (30 días). (`/vistas/{uuid}` ya pasa `rutaSegura`.)
- Si no hay sesión: `/sin-acceso?caducado=1` con «El enlace ha caducado. Pídele la vista otra vez a IVAn o escribe /panel».

### Página: `app/(panel)/vistas/[id]/page.tsx` y `components/vistas/*`

- Dentro del grupo `(panel)`: mismo layout (sesión, menú, cabecera móvil).
- `cargarVista(id)` (si el id no es un uuid o no existe: «Esta vista no existe» y un enlace a Inicio). Calcula con `cargarCtxVista` y la función de su tipo.
- Cabecera: chip con la pregunta, título, frase y «Creada el {fecha} a las {hora} · cifras de hoy». Botón «Volver al bot» (`https://t.me/Ivanelgestorbot`, como en Inicio).
- Un componente por tipo de bloque en `components/vistas/`: `BloqueCifra`, `BloqueBarrasMes` (`BarChart` o `StackedBar` de Vela), `BloqueDesglose` (`ListGroup` y `Sheet` con el origen), `BloqueAviso` (`NoticeCard`), `BloqueImpuestos`, `BloqueAnioAnio`, `BloqueProgreso` (`Meter`), `BloqueEscenarios`, `BloqueSupuestos`. Y `Bloques.tsx`, que recorre la lista.
- **Regla aprendida (G.3):** los componentes de Vela son de cliente. A los bloques se les pasan datos (los `Bloque` son serializables), nunca funciones. Solo tokens de Vela, sin colores hex.
- Móvil primero (las maquetas son de 390 px); en escritorio, una columna centrada de ancho de lectura.

### Copia de seguridad: `lib/copia.ts`

- Añadir `vistas` a `TABLAS` (después de `mensajes`) y a `CLAVE_ORDEN` (`id`).

## Cómo sabremos que está bien

**Tests (`tests/vistas.test.ts`, con un libro de prueba con las facturas 00326-00337 de la hoja de 2026, como en `tests/prevision.test.ts`):**
- Trimestre 3T de 2026: facturado 8.580 €; meses 3.020 / 2.540 / 3.020; Zapflow 7.560 € y Volta 1.020 €; frente al 2T (8.760 €) −2 %; sale el aviso de agosto (Zapflow 1.520 €) y el de «Sin Volta, habría bajado un 14 %».
- Trimestre en curso (hoy 2026-12-04, 4T): desglose solo con octubre y noviembre; diciembre marcado como abierto; impuestos «previsto a fin de trimestre».
- **Mismas cifras que el bot:** para el mismo libro y trimestre, los importes del bloque `impuestos` son los mismos que usa el `texto` de `resumen`.
- Previsión con hoy 2026-12-04: real 32.520 €; diciembre previsto 3.060 € (Zapflow recurrente); total 35.580 €; frente a 2025 (46.263,55 € del histórico) −23 %; la Renta del bloque es la de `rentaDelAnio`.
- `bolsilloMes(libro, mes)` sin `prev` da lo mismo que antes; con `prev`, un mes sin facturas reales lleva la factura prevista.
- Objetivo: `escenarioObjetivo(b, 0)` = `b.alMes`; el escenario del cliente nuevo siempre da `llega: true`; sin objetivo, la vista solo trae el aviso de cómo ponerlo.
- Los `Bloque` pasan por `JSON.stringify` sin perder nada (ni funciones ni fechas como objetos).
- Agente: `resumen` crea una fila en `vistas` y `responder` devuelve `vista`; `crear_vista` con tipo desconocido devuelve error y no crea fila.
- Acceso: enlace caducado con cookie válida → redirige a `ir`; sin cookie → `/sin-acceso?caducado=1`.
- No cambian `calculo.test.ts`, `textoBot.test.ts`, `prevision.test.ts`, `renta.test.ts` ni `negocio.test.ts`.

**Integración (en el Mac de Jose):** conversaciones nuevas en `scripts/integracion/conversaciones.ts`: «¿cómo va el tercer trimestre?» → contesta con el texto de siempre, hay una fila en `vistas` y la respuesta lleva el botón con `/acceso?…&ir=/vistas/…`; «¿cómo cierro el año?» → `crear_vista` con tipo `prevision`. Las conversaciones que ya existen siguen pasando.

**Humo:** añadir a `npm run humo` una vista de cada tipo (con datos falsos).

**Revisión visual:** en la vista previa de Vercel, en móvil y escritorio, comparando con las maquetas del lienzo. Y la prueba de verdad: hacerle al bot de producción las tres preguntas de la maqueta.

`npm test`, typecheck y build en verde.

## Riesgos y dudas

- **Que Claude no llame a `crear_vista`** cuando toca (o la llame para todo). En el trimestre no depende de Claude (lo hace `resumen`). Para lo demás, se ajusta la descripción tras unos días de uso.
- **Un botón en cada respuesta de trimestre:** si Claude usa `resumen` para otra cosa (p. ej. «¿cuánto llevo facturado?»), también saldrá el botón. Se acepta; si molesta, solo se pone cuando la pregunta es sobre el trimestre.
- **El enlace caduca a los 15 minutos** si no hay sesión en ese navegador. Telegram abre los enlaces en su navegador interno, que puede no tener la cookie del panel: la primera vez entra por el token y después dura 30 días. Comprobarlo en el iPhone de Jose.
- **Las cifras de la maqueta no son las de la vista:** la maqueta usó la hoja (sin los Cursor añadidos el 23/11 ni los suministros). Que no sorprenda una diferencia de unos euros.
- **La previsión se equivoca un poco por arriba** en el 130 (Anthropic Ireland y Supabase aún no cuentan como suscripciones; ver H.2). La vista dice lo mismo que el bot.
- **Coste:** una fila más por pregunta y, en previsión y objetivo, una llamada a la herramienta más; céntimos.

## Notas de ejecución

Ejecutado el 06/12/2026 en la rama `plan/vistas-desde-telegram`. Sin commit ni push (pendiente del
OK de Jose); la migración 015 no se ha aplicado a ningún Supabase real, solo al Postgres de
pruebas de `scripts/integracion/`.

**Archivos nuevos:**
- `supabase/migrations/015_vistas.sql` (tal cual el plan).
- `lib/trimestre.ts`: extrae `trimestreCompleto()` de lo que antes estaba inline en el caso
  `resumen` de `lib/agente.ts`, para que `resumen` y `lib/vistas.ts` compartan exactamente el mismo
  cálculo.
- `lib/vistas.ts`: el catálogo de `Bloque`, `cargarCtxVista`, `crearVista`/`cargarVista` y las tres
  vistas (`vistaTrimestre`, `vistaPrevision`, `vistaObjetivo`), como describe el plan.
- `app/(panel)/vistas/[id]/page.tsx` y `components/vistas/*` (`Bloques` + un componente por tipo de
  bloque): cabecera con la pregunta, el título, la frase, «Creada el… · cifras de hoy» y el botón
  «Volver al bot»; cada bloque en su `Card` (menos `aviso`, que ya es tarjeta con `NoticeCard`).
- `tests/vistas.test.ts`: fixture de 2026 con las cifras exactas del plan (3T = 8.580 €, Zapflow
  7.560 € + Volta 1.020 €, agosto 1.520 €; real a noviembre 32.520 €; previsión 35.580 €; −23 %
  frente al histórico de 2025). 14 pruebas, todas las del apartado «Cómo sabremos que está bien»
  que son función pura; ver más abajo las que no lo son.

**Archivos modificados:** `lib/agente.ts` (`pregunta` en `resumen`, herramienta `crear_vista`,
`ContextoEjecucion` para que `responder()` devuelva `{texto, vista?}` sin que Claude vea nunca la
URL), `lib/textoBot.ts` (exporta `fraseResultado303`/`fraseResultado130` para que `lib/vistas.ts`
use las mismas frases que el bot), `lib/negocio.ts` (`bolsilloMes` acepta una `Prevision` opcional;
`escenarioObjetivo`), `lib/bot.ts` (botón «📊 Abrir la vista» cuando `responder()` trae `vista`;
`AYUDA` menciona las preguntas nuevas), `app/acceso/route.ts` y `app/sin-acceso/page.tsx` (enlace
caducado con sesión válida → `rutaSegura(ir)`; sin sesión → `/sin-acceso?caducado=1`), `lib/copia.ts`
(`vistas` en `TABLAS` y `CLAVE_ORDEN`), `scripts/humo.ts` (crea una vista de cada tipo por
`@supabase/supabase-js` antes de pedir las rutas, y comprueba también un id que no existe),
`scripts/integracion/conversaciones.ts` (las dos conversaciones del plan más una tercera: tipo
desconocido en `crear_vista` no crea fila).

**Decisiones donde el plan dejaba margen:**
- Título de `vistaPrevision`: «Tu previsión de {año}» cuando el año sigue abierto (hay meses que
  previsionar) y «Tu {año}» cuando ya cerró (sin meses nuevos que estimar): la palabra «previsión»
  solo si hay algo previsto.
- El bloque «Te quedó limpio» (`desglose`) reutiliza `mesesCerrados()` tal cual (lo mismo que
  Inicio) en vez de añadir un filtro propio: ya hace lo que pide el plan («solo los meses
  cerrados»).
- El 349 del bloque `impuestos` nunca pasa a `estado: "previsto"` (solo el 303 y el 130): es
  informativo y el texto del bot (`textoTrimestre`) tampoco lo previsiona; la vista no puede decir
  algo que el bot no dice.
- `BloqueBarrasMes`/`BloqueAnioAnio` usan `BarChart` de Vela en modo apilado (`stacked`) con un
  color por cliente/año, en el orden en que aparecen (sin paleta fija más allá de las variables de
  Vela).
- `BloqueDesglose` abre un `Sheet` por línea con su `origen` (como pide «con Sheet para el origen»);
  los que tienen `href` enlazan al PDF con `target="_blank"`, como `VisorArchivo.tsx`.

**Lo que no se ha podido probar con `npm test`** (son de infraestructura, no de cálculo puro) **y
sí se ha probado a mano, contra el Postgres + PostgREST de pruebas:**
- `scripts/integracion/conversaciones.ts`: las 72 conversaciones pasan, incluidas las 3 nuevas
  (botón con el enlace a `/vistas/…`, fila en `vistas` con la pregunta tal cual, y `crear_vista` con
  un tipo desconocido que no crea fila).
- `npm run humo`: las 22 rutas dan 200, incluidas las tres vistas (trimestre, previsión, objetivo)
  y un id inexistente (que pinta «Esta vista no existe», no un 500).
- La copia semanal y su restauración (ya en `conversaciones.ts`) incluyen `vistas` sin tocar nada
  más: confirma que `lib/copia.ts` quedó bien.

**Sin discrepancias plan↔código:** todo lo del plan encajó con el código tal cual estaba; no hizo
falta pararse a improvisar ninguna pieza.

`npm test` (257/257), `npx tsc --noEmit` y `npm run build` en verde.

### Vela 1.1 (07/12/2026)

Antes del PR, se puso la rama al día con `wip/v0` (que ya traía Vela 1.1, planes
[beta](2026-12-07-vela-1-0-beta.md), [1.0.0](2026-12-07-vela-1-0-0.md) y
[1.1.0](2026-12-07-vela-1-1-0.md)): `git merge origin/wip/v0`, con un único conflicto esperado en
`app/sin-acceso/page.tsx` (resuelto con el estilo de `wip/v0` más el mensaje de enlace caducado de
este plan). `npm install` completó `resolved` e `integrity` de la entrada de Vela 1.1.0 del
`package-lock.json` (en `wip/v0` se habían escrito a mano, sin el token de GitHub Packages; aquí sí
estaba disponible).

`app/(panel)/vistas/` y `components/vistas/` ya usaban casi todo tokens de Vela (los `BarChart`,
`StackedBar`, `Meter`, `NoticeCard`, `ListGroup`/`ListItem` y `Sheet` de la librería no cambiaron de
API entre 0.10 y 1.1, así que no hubo que tocarlos): solo quedaban `font-semibold` → `font-medium`
y `rounded-md` → `rounded-control` en `BloqueDesglose` y `BloqueEscenarios`, y el destacado del
escenario del «cliente nuevo» (antes `bg-brand-100`/`bg-gray-100`) pasó a panel normal con borde
izquierdo de 2 px en acento, como las tarjetas destacadas de Ventas e Impuestos.

Además, siguiendo la regla de «cifras clave en `Grid`/`GridCell`» (como el Inicio de la segunda
pasada del plan de la beta), `components/vistas/Bloques.tsx` agrupa ahora las cifras consecutivas
de una vista en un `Grid` con una `GridCell` por cifra (con su `progreso` pegado debajo si lo
lleva, igual que «Te queda limpio» en Inicio); esto solo afecta a la vista «objetivo» («Hoy te
queda limpio» + el `Meter`, «Facturas al mes» y «Harían falta», los tres en una rejilla de 3
columnas). Las demás vistas no tienen cifras consecutivas, así que siguen viéndose igual, cada una
en su `Card`. Es un cambio solo de pintado en `Bloques.tsx`: no toca `lib/vistas.ts` ni sus tests.

Validado: `npm test` (257/257), `npx tsc --noEmit`, `npm run build`, `npm run humo` (22/22 rutas,
incluidas las tres vistas) y las 72 conversaciones de `scripts/integracion/conversaciones.ts`,
contra el Postgres + PostgREST de pruebas (no contra ningún Supabase real).

Todo en 4 commits sobre `plan/vistas-desde-telegram`, sin push ni PR (a la espera del OK de Jose):
el trabajo de las vistas, el merge con `wip/v0`, el `package-lock.json` y este estilo de Vela 1.1.
Sin discrepancias plan↔código.

### Arreglos de la revisión del PR #41 (07/12/2026)

Los 5 puntos de la revisión de Claude al PR #41, en la misma rama:

1. **`plazo` de un trimestre cerrado sin presentar.** `vistaTrimestre` decía siempre «Hasta fin de
   trimestre, previsto…», también si el trimestre ya había cerrado. Ahora solo dice eso si
   `tc.enCurso`; si está cerrado y sin presentar el 303, el plazo real, con el mismo texto que usa
   el bot (se extrajo `frasePlazo` de `textoTrimestre` a `lib/textoBot.ts`, para que no puedan
   divergir). Si ya está presentado, sin nota de plazo. Test: 4T de 2026 con hoy `2027-01-10`.
2. **Mes en curso vacío en `vistaPrevision`.** La barra del mes en curso tomaba solo
   `libro.facturas` (reales), así que salía vacía aunque `prev.datos.facturas` (lo que ya cuenta el
   total) tuviera la factura prevista. Ahora el mes en curso usa `prev.datos.facturas` como los
   futuros, y solo se marca `estimado` si de verdad hay un supuesto de factura ese mes. Test: hoy
   `2026-12-04`, la barra de diciembre lleva los 3.060 € de Zapflow marcados como estimados.
3. **1T sin histórico del trimestre anterior.** Si el libro del año anterior no tiene facturas del
   4T, `vistaTrimestre` no caía al histórico para el trimestre anterior (solo lo hacía para «el
   mismo trimestre del año anterior»): nueva función `valorTrimestreDeAnio` (libro si tiene
   facturas de ese trimestre, si no histórico) que usan ambos cálculos. Se aprovechó para arreglar
   también un bug latente en el propio histórico: si falta el acumulado del trimestre anterior
   (necesario para aislar uno solo), ahora da `null` en vez de tratarlo como 0 (inflaba el valor).
   Sin dato, ni la frase ni las `comparaciones` lo mencionan (nada de «un 0 % más»); el aviso de
   «sin cliente X» tampoco se dispara sin datos reales por cliente del periodo anterior. Tests: 1T
   de 2026 con el libro de 2025 vacío (sin mención) y con histórico con el 3T de 2025 también
   (si aparece).
4. **`crearVista` fallando en `resumen`.** Si `crearVista` lanza (p. ej. la base de datos falla),
   ahora un try/catch con `console.error` deja que `resumen` conteste igual, solo sin el botón de
   la vista. Probado por integración: nuevo fallo simulado `fallos.siguienteVista` en
   `scripts/integracion/fakes.ts` (un 500 a la siguiente inserción en `vistas`), con una
   conversación que comprueba que el texto sale igual, sin `reply_markup`, y sin fila a medias.
5. Menores: (a) `notaCierre4T` usa el 303 previsto cuando hay previsión, no el calculado solo con
   lo de hasta hoy (afectaba a `vistaTrimestre` y al bloque del 4T en `vistaPrevision`); (b) nuevo
   texto de `/sin-acceso?caducado=1`; (c) `vistaObjetivo` ya no ofrece el escenario del «cliente
   nuevo» si ya se llega al objetivo (salía un cliente nuevo de 0 €).

(b) es un cambio de texto literal en una página sin lógica que probar, y el proyecto no tiene
pruebas de componentes de página (ni vitest configurado para JSX en `tests/`): se dejó sin test
dedicado, verificado a mano y con `npm run build`.

Validado: `npm test` (262/262, con los 5 tests nuevos de este punto; el del punto 4 se probó por
integración), `npx tsc --noEmit`, `npm run build`, `npm run humo` (22/22 rutas) y las 73
conversaciones de `scripts/integracion/conversaciones.ts` (72 + 1 nueva), contra el Postgres +
PostgREST de pruebas.

### Segunda vuelta: vistas ligeras (07/12)

Jose aprobó el 07/12 un segundo diseño en el lienzo del panel, fila «Propuesta 07/12 · Vistas
ligeras» (artboards `VistaLigera3T`, `VistaLigeraPrevision`, `VistaLigeraObjetivo`). Idea: arriba
solo la respuesta (frase y una o dos cifras); el resto, detrás de pestañas. No cambia ningún
cálculo fiscal ni de negocio — solo cómo `lib/vistas.ts` agrupa y da formato a los mismos bloques,
y los componentes que los pintan — salvo un cambio explícito en `vistaObjetivo` (ver más abajo).

1. **Forma de `VistaCompuesta`.** `bloques: Bloque[]` se parte en `arriba: Bloque[]` (la respuesta)
   y `pestanas: { id, titulo, bloques }[]` (vacío si no hay, como en «objetivo»). El catálogo
   `Bloque` cambia: el `Meter` del objetivo pasa a ser un campo `progreso?` dentro de la propia
   cifra (se quita el tipo `progreso` suelto); `barrasMes` gana `notas?: string[]` (avisos y
   supuestos que antes eran su propio bloque); `anioAnio` gana `nota?`; `escenarios` gana
   `clientePrincipal?`; se quita el tipo `supuestos` (su contenido pasa a `barrasMes.notas`).
   - **Trimestre**: arriba, la cifra «Facturado» y, como mucho, el primer aviso de tono
     "atencion"; el resto de avisos (y los de tono "info", como «Sin Volta…») se convierten en
     notas de `barrasMes`. Pestañas: «Meses» (`barrasMes`), «Limpio» (`desglose`), «Impuestos»
     (`impuestos`, con su nota y su plazo).
   - **Previsión**: arriba, dos cifras — «Facturarás»/«Facturado» (si cerrado) con su nota de lo ya
     facturado, y «Te quedará limpio» con su `progreso` pegado. La frase de "tercer año seguido"
     se mueve a la nota del bloque `anioAnio`. Pestañas: «Meses» (`barrasMes`, con las notas de la
     previsión — clientes recurrentes, suscripciones, "Ningún cliente nuevo" — en vez del bloque
     `supuestos`), «Años» (`anioAnio`), «Impuestos» (el 4T), «Renta» (la cifra de la Renta).
   - **Objetivo**, sin pestañas: «Hoy te queda limpio» con su `progreso`, debajo «Facturas al mes»
     y «Harían falta» (dos cifras, agrupadas), y los escenarios. **Una sola cuenta para lo que
     falta**: `incrementoMensual = Math.ceil(max(0, facturacionNecesaria − facturadoAlMes) / 50) *
     50` — la misma Y en la frase («tendrías que facturar unos Y € más al mes») y en el escenario
     de «cliente nuevo» (antes cada uno calculaba su propio redondeo con fórmulas distintas). El
     bloque `escenarios` lleva el nombre corto del cliente principal (`clientePrincipal`), para
     pintar «el X % de Zapflow» en vez de «el X % de un cliente».
   - Frases y cifras grandes, sin céntimos (`eurosSinCentimos` en vez de `euros`), con «≈» solo
     donde ya lo había. Los céntimos se quedan donde ya estaban: `lib/textoBot.ts` (texto
     compartido con el bot: `fraseResultado303`, `fraseResultado130`, `lineaRenta`, sin tocar), los
     importes de impuestos (`FilaImpuesto`, `notaCierre4T`) y todo el bloque «Te quedó limpio»
     (líneas, origen, total).
2. **Página** (`app/(panel)/vistas/[id]/page.tsx`): sin el botón «Volver al bot» (el avión de la
   cabecera del panel ya lleva al bot); la etiqueta de la pregunta con `self-start` (no ocupa toda
   la columna); «Creada el… · cifras de hoy» al final, después de las pestañas.
3. **Pestañas** (`components/vistas/Pestanas.tsx`, nuevo): cliente, `SegmentedControl
   variant="tabs"`; recibe los paneles ya pintados en el servidor como `ReactNode`.
4. **`Arriba.tsx`** (nuevo): agrupa las cifras de `arriba` en "rachas" — una cifra con `progreso`
   cierra la racha justo después de ella (nunca es la de en medio de un grupo). 1 cifra → su
   `Card`, `text-display`; 2 o más → `Grid`/`GridCell`, `text-metric`, el `Meter` pegado en su
   celda. `Bloques.tsx` (pestañas) se simplifica: ya no hace falta la lógica de agrupar cifra +
   progreso, porque nunca hay más de una cifra por pestaña.
5. **Escenarios**: `BloqueEscenarios` pasa a cliente; el destacado (o el primero) bajo «El camino
   más corto», el resto detrás de un botón «Ver N caminos más» / «Ver menos» (44 px en móvil).
6. Tests de `lib/vistas.ts` adaptados a `arriba`/`pestanas`, más los nuevos del punto del objetivo
   (la Y de la frase y la del escenario coinciden) y de las notas de `barrasMes`.

**Ejecución.** Se implementó entero en la misma rama, sin desviarse del diseño anterior salvo en un
matiz de la regla de agrupación de `Arriba.tsx`: estaba descrita en prosa («racha de cifras
consecutivas… en cuanto una trae `progreso`, la racha se cierra justo después»), y se verificó a
mano contra las tres vistas antes de escribir el código — previsión da una racha de 2 (Grid),
objetivo da una racha de 1 (sola) y luego una de 2 (Grid), trimestre da una racha de 1 — porque es
la única forma de que «Hoy te queda limpio» salga sola arriba y «Facturas»/«Harían falta» salgan
juntas debajo, en vez de las tres cifras de objetivo en un único `Grid` de 3. `BloqueProgreso.tsx`
se borró (su JSX pasó a vivir dentro de `BloqueCifra.tsx`, bajo el `progreso` de la cifra);
`BloqueSupuestos.tsx` también, al no quedar ningún bloque `supuestos`.

El cambio de texto de la página (quitar el botón, `self-start`, mover la fecha) no tiene lógica que
probar con un test unitario (el proyecto no tiene pruebas de componentes de página), así que se
verificó con `npm run build`, `npm run humo` y, además, a mano: contra el Postgres/PostgREST de
pruebas, con un objetivo puesto (`ajustes.objetivo_neto_mensual = 3000`, que ni el seed de
`scripts/integracion/` ni `scripts/humo.ts` dejan puesto por defecto, así que esa parte de
`vistaObjetivo` — tres cifras, el `Meter`, los escenarios con el botón «Ver N caminos más» — no la
ejercita `npm run humo` tal cual está hoy), se montó `next start` igual que hace `scripts/humo.ts`
y se comprobó la página real: 200, con «El camino más corto», el botón «Ver N caminos más»/«Ver
menos», «Harían falta» y `text-metric` en el HTML, y sin pestañas (no hay `SegmentedControl`).

Validado: `npm test` (265/265, con los tests de `lib/vistas.ts` reescritos a `arriba`/`pestanas` y
3 nuevos: la Y del objetivo, y las notas de `barrasMes` para el aviso de «Sin Volta…» y para la
previsión de diciembre), `npx tsc --noEmit`, `npm run build`, `npm run humo` (22/22 rutas,
incluidas las tres vistas) y las 73 conversaciones de `scripts/integracion/conversaciones.ts`,
contra el Postgres + PostgREST de pruebas (no contra ningún Supabase real). Sin tocar
`lib/calculo.ts`, `lib/trimestre.ts`, `lib/prevision.ts`, `lib/negocio.ts`, `lib/renta.ts`,
`lib/textoBot.ts` ni `lib/fiscal.ts`.
