# Suministros de casa (luz, agua, gas, teléfono, internet) y gastos que llegan tarde

**Estado:** Hecho · **Fecha:** 30/11/2026 · **Prioridad:** antes del cierre del 4T (enero de 2027)

## Por qué

Jose trabaja siempre en casa (alquiler en El Masnou, 134 m²). La vivienda está **declarada en el censo como afecta al 20,15 %** desde el 29/08/2022 (Sede → Mis datos censales → Mis actividades económicas → Relación de locales). El 30/11/2026 dio de baja con un 036 el local antiguo de Barcelona (justificante 0367534028066), así que El Masnou queda como único local.

Hasta ahora no metía la luz ni internet como gasto. A partir de ahora se los quiere mandar al bot como un gasto más, y que IVAn aplique solo los porcentajes.

**Reglas** (comprobadas el 30/11/2026):
- **IRPF:** en los suministros de la vivienda habitual (agua, gas, electricidad, telefonía e internet) se deduce el **30 % de la proporción de superficie afecta** (art. 30.2.5ª.b LIRPF). Con el 20,15 %: 0,30 × 20,15 % = **6,045 %** de la base de cada factura.
- **IVA:** el Tribunal Supremo (2025) permite deducir el IVA de los suministros **en proporción a la superficie afecta**, sin el 30 %: **20,15 %** de la cuota.
- La factura tiene que estar **a nombre de Jose** (con su NIF). Si no lo está, no se deduce el IVA (como ya hace IVAn con «Sin IVA deducible»).
- El alquiler **no** se deduce: haría falta un contrato distinto para el despacho (el alquiler pasaría a llevar IVA y el casero perdería su deducción). Fuera de este plan.

**Problema de fondo que aparece con esto:** Jose quiere meter también las facturas de luz e internet de **enero a noviembre de 2026**. Hoy IVAn mete cada gasto en el 303 del trimestre de su fecha, y el 1T, el 2T y el 3T ya están presentados. El IVA soportado se puede deducir en un periodo posterior mientras no pasen cuatro años (art. 99.Tres LIVA), así que lo correcto es deducirlo en el **4T**. Pasa lo mismo con las facturas de Cursor 0007-0015, que se registraron el 23/11 con fechas de marzo a octubre: no estaban en los 303 de la gestoría y hoy IVAn las mete en 1T-3T. Son ISP, así que no cambian el resultado, pero descuadran las casillas con lo presentado.

## Alcance

**Sí:**
1. Porcentaje de afectación de la vivienda en ajustes.
2. Gastos marcados como «suministro de casa»: IRPF al 30 % × afectación y IVA × afectación.
3. El bot los detecta solo (categoría «Suministros») y lo dice en el borrador, con un botón para quitarlo si no es de casa.
4. **Periodo del IVA:** un gasto cuya fecha cae en un trimestre con el 303 ya presentado se deduce en el primer trimestre sin presentar del mismo año (en el IVA; en el IRPF sigue contando por su fecha).

**No:** alquiler, IBI u otros gastos de la vivienda; años anteriores a 2026; cambiar el 20,15 % por los 34 m² reales (si Jose presenta otro 036, basta con `/ajustes vivienda: 25,37`).

## Cambios

### Datos: migración `011_suministros_casa.sql`

```sql
alter table ajustes add column if not exists afectacion_vivienda_pct numeric(5,2);
comment on column ajustes.afectacion_vivienda_pct is '% de la vivienda afecta a la actividad, tal como está en el censo (036). Null = no trabaja en casa.';

alter table gastos drop constraint if exists gastos_uso_check;
alter table gastos add constraint gastos_uso_check check (uso in ('manutencion', 'atencion_cliente', 'vivienda'));

alter table gastos drop constraint if exists gastos_categoria_check;
alter table gastos add constraint gastos_categoria_check
  check (categoria in ('software_ia','email','publicidad','hosting_dominios','apis_datos','formacion','equipos','comidas','suministros','otros'));

alter table gastos add column if not exists periodo_iva date;
comment on column gastos.periodo_iva is 'Primer día del trimestre en que se deduce el IVA si no es el de la fecha (trimestre ya presentado). Null = el de la fecha.';
```
Comprobar el nombre real de las dos restricciones en 004 y 006 antes de escribir el `drop` (si no coinciden, parar y apuntarlo).

**SQL para Jose** (Supabase, **antes de fusionar**, porque el código nuevo lee estas columnas):
1. La migración 011.
2. `update ajustes set afectacion_vivienda_pct = 20.15 where id = 1;`
3. Gastos ya registrados en trimestres presentados (revisar el `select` antes del `update`):
   ```sql
   select fecha, proveedor, base, tipo, created_at from gastos
    where estado = 'confirmado' and fecha between '2026-01-01' and '2026-09-30' and created_at >= '2026-11-22'
    order by fecha;
   -- Si la lista son solo los gastos mandados al bot después de la carga del 22/11 (Cursor…):
   update gastos set periodo_iva = '2026-10-01'
    where estado = 'confirmado' and fecha between '2026-01-01' and '2026-09-30' and created_at >= '2026-11-22';
   ```

### Cálculo (`lib/calculo.ts`, puro y con tests)

- `GastoCalc`: `uso` admite `"vivienda"`; campo nuevo `periodo_iva?: string | null`.
- `DatosCalc`: `afectacionVivienda: number` (0 si es null).
- Función nueva **`gastosAjustados(d, hasta)`**: aplica `limitesRestauracion` (como hoy) y después, a los gastos con `uso === "vivienda"`:
  - **vista IVA:** `base`, `iva` y cada línea del desglose × `afectacionVivienda / 100` (redondeo a céntimos línea a línea y la suma de líneas manda, como en `limitesRestauracion`);
  - **vista IRPF:** campo nuevo `baseIrpf = round2(baseOriginal × 0,30 × afectacionVivienda / 100)`.
  
  Si `afectacionVivienda` es 0, un gasto `vivienda` no cuenta ni en el IRPF ni en el IVA (y el bot avisa al registrarlo; ver abajo).
- `pyg` usa `gastosAjustados` y suma `g.baseIrpf ?? g.base`.
- `modelo303` y `modelo390` usan `gastosAjustados` y filtran por **`g.periodo_iva ?? g.fecha`** en vez de `g.fecha`. `pyg` y el 130 siguen con `g.fecha`.
- `libro.ts`: pedir `periodo_iva` en el `select` de gastos y `afectacion_vivienda_pct` de ajustes. Si la columna no existe, null (mismo patrón que `casillas` en la fase D).

### Bot

- **Extracción** (`lib/claude.ts`, `lib/categorias.ts`): categoría nueva `suministros` («Suministros»: luz, agua, gas, teléfono, internet), con su etiqueta y color. Descripción en el esquema: «suministros de la vivienda u oficina: electricidad, agua, gas, telefonía fija o móvil e internet».
- **Al construir el gasto** (`lib/gastos.ts`): si `categoria === "suministros"` y hay `afectacion_vivienda_pct`, `uso = "vivienda"`.
- **Borrador** (`lib/bot.ts`, `textoGasto`): línea nueva
  «🏠 Suministro de casa: cuenta el 6,05 % en el IRPF (X €) y se deduce el 20,15 % del IVA (Y €).» (los porcentajes salen de ajustes, con coma decimal) y botón **«No es de casa (100 %)»** → `uso = null`. Si `afectacion_vivienda_pct` es null: «🏠 Parece un suministro de casa, pero no tengo el % de tu vivienda: ponlo con /ajustes vivienda: 20,15».
- **Periodo del IVA** al confirmar cualquier gasto: si ya hay un 303 presentado (`presentaciones`, modelo 303, mismo año, `fecha` no nula) para el trimestre de su fecha, `periodo_iva` = primer día del primer trimestre de ese año sin 303 presentado. Línea en el borrador: «📅 El 1T ya está presentado: su IVA entra en el 303 del 4T.» Si todos los trimestres del año están presentados, no se toca y se avisa («el 4T ya está presentado: habría que rectificar»).
- **`/ajustes vivienda: 20,15`** para cambiar el porcentaje (y aparece en el listado de `/ajustes`).

### Panel y Excel

- **Gastos:** los de `uso = "vivienda"` llevan una etiqueta «Casa 20,15 %». El importe que se ve sigue siendo lo pagado.
- **Cómo se calcula:** línea «Suministros de casa: X € pagados → Y € de gasto en el IRPF (30 % del 20,15 %) e Z € de IVA deducible».
- **Excel**, hoja Gastos: columna «Uso» (Manutención / Cliente / Casa 20,15 %) y columna «Periodo IVA» si no coincide con la fecha.

## Cómo sabremos que está bien

**Tests nuevos (`tests/calculo.test.ts` o uno nuevo):**
- Factura de luz del 15/12/2026: base 82,64 €, IVA 17,36 € al 21 %, `uso = "vivienda"`, afectación 20,15:
  - `pyg`: 5,00 € de gasto (82,64 × 0,06045 = 4,9956);
  - 303 del 4T: base deducible 16,65 € en la [28] y cuota 3,50 € en la [29].
- La misma con afectación 0: no suma nada.
- Gasto del 15/03/2026 con `periodo_iva = "2026-10-01"`: no está en el 303 del 1T y sí en el del 4T; en `pyg` del 1T sí cuenta.
- Un gasto sin `uso` ni `periodo_iva` da lo mismo que hoy.
- **Los tests que ya existen no cambian** (reproducen la hoja y el P&L de la gestoría). Si alguno cambia, parar y apuntarlo.

**Integración (`scripts/integracion/conversaciones.ts`):**
- Factura de luz (el Claude simulado devuelve `categoria_gasto: "suministros"`): el borrador lleva la línea 🏠 y el botón; al confirmar, la fila queda con `uso = 'vivienda'`.
- Botón «No es de casa»: `uso` vuelve a null.
- Gasto con fecha en un trimestre con 303 presentado: `periodo_iva` = primer trimestre sin presentar.

## Riesgos y dudas

- **Criterio del IRPF:** se aplica el 30 % × afectación sobre la base. Algún criterio suma también el IVA no deducible; la diferencia son céntimos al año.
- **IVA de los suministros:** el criterio viene del Supremo (2025); Hacienda lo acepta desde entonces, pero conviene tener a mano el censo con el 20,15 %. 
- **Facturas que abarcan dos meses o dos trimestres:** cuenta la fecha de la factura, como cualquier gasto.
- **El 303 del 4T y el plan del cierre (B3):** con `periodo_iva`, el cálculo de 1T-3T vuelve a parecerse a lo presentado, lo que facilita B3. No toca el saldo de IVA a compensar.

## Notas de ejecución (las rellena Claude Code)

**30/11/2026, rama `plan/suministros-casa`, desde `wip/v0`:**

- **Migración:** `supabase/migrations/011_suministros_casa.sql` (011 estaba libre en `wip/v0`: la 010 es la última, de la fase G.1 de titulares). Tal cual el plan, sin cambios; los nombres de las restricciones `gastos_uso_check` y `gastos_categoria_check` de las migraciones 004 y 006 coincidían.
- **`lib/categorias.ts`:** categoría `suministros` añadida a `CATEGORIAS_GASTO`, `ETIQUETA_CATEGORIA` («Suministros») y `COLOR_CATEGORIA` (`--color-blue-700`, para no repetir el azul de «Hosting y dominios»).
- **`lib/claude.ts`:** la descripción de `categoria_gasto` en el esquema explica cuándo usar «suministros» (ya cubría el enum entero vía `CATEGORIAS_GASTO`, así que no hacía falta tocar el esquema de zod).
- **`lib/calculo.ts`:**
  - `GastoCalc.uso` admite `"vivienda"`; campos nuevos `periodo_iva` y `baseIrpf` (este último lo pone `gastosAjustados`, no viene de la base de datos).
  - `DatosCalc.afectacionVivienda: number` (0 si no hay % en ajustes).
  - Función nueva `gastosAjustados(d, hasta)`: aplica `limitesRestauracion` y, a los gastos `uso === "vivienda"`, el ajuste de IVA (base/iva/desglose × afectación) y de IRPF (`baseIrpf` = base × 0,30 × afectación). Con afectación 0, el gasto no cuenta en ninguna de las dos vistas.
  - `pyg` usa `gastosAjustados` y suma `g.baseIrpf ?? g.base`. `modelo303` y `modelo390` usan `gastosAjustados` y filtran por `g.periodo_iva ?? g.fecha`. El 130 y `modelo349` siguen con `g.fecha` (no estaba en el alcance del plan).
- **`lib/db.ts`:** `Ajustes.afectacion_vivienda_pct: number | null`; `Gasto.uso` admite `"vivienda"` y campo nuevo `Gasto.periodo_iva: string | null`.
- **`lib/libro.ts`:** `GastoLista.periodo_iva`; el `select` de gastos pide `periodo_iva`, con el mismo patrón de reintento sin la columna que ya usaban los bienes de inversión (si la migración 011 no está aplicada, no rompe el panel). `DatosCalc.afectacionVivienda` sale de `ajustes.afectacion_vivienda_pct` (`getAjustes()` hace `select *`, así que no necesita el reintento: si falta la columna, simplemente no viene y queda `undefined` → 0).
- **`lib/gastos.ts`:**
  - `construirFila`/`aFila` aceptan `afectacionVivienda` y ponen `uso = "vivienda"` si `categoria_gasto === "suministros"` y hay % en ajustes.
  - `periodoIvaDeGasto` (pura) y `calcularPeriodoIva` (con base de datos): si el trimestre de la fecha ya tiene su 303 presentado (con fecha, no solo calculado), mueve el IVA al primer trimestre del año sin presentar; si no queda ninguno, `avisoRectificar`.
  - `fijarPeriodoIva(id, fecha)`: al confirmar, guarda `periodo_iva` si corresponde.
  - `quitarUsoVivienda(id)`: para el botón «No es de casa».
- **`lib/bot.ts`:**
  - `textoGasto`: línea 🏠 con los dos porcentajes (si `uso === "vivienda"`) o el aviso de que falta el % en ajustes (si la categoría es «suministros» pero no hay afectación declarada); línea 📅 con el periodo de IVA si procede, o el aviso de que habría que rectificar si ya no queda trimestre libre. Estas comprobaciones corren para cualquier gasto con fecha, no solo los de casa (el punto 4 del alcance es general).
  - Botón «🏠 No es de casa (100 %)» (`g:uso:no_vivienda:…`) además de Guardar/Descartar cuando `uso === "vivienda"`.
  - Al pulsar ✅ Guardar se llama a `fijarPeriodoIva`.
  - `/ajustes vivienda: 20,15` (o «ninguno») y la línea «Vivienda: …» en el resumen de `/ajustes`.
  - **Cuidado con el redondeo:** `0,3 × 20,15` en coma flotante da `6,0449999...`, que `round2` redondea a 6,04 en vez de 6,05. El IRPF mostrado en el borrador se calcula en céntimos de punto (`Math.round(Math.round(afectacion * 100) * 0,3) / 100`) para evitarlo. El cálculo de euros (`baseIrpf`, en `gastosAjustados`) no tiene este problema porque no cae justo en el borde de un redondeo a mitad de céntimo.
- **Panel:**
  - Gastos: la fila de un gasto `uso === "vivienda"` añade «· Casa 20,15 %» a la descripción.
  - `/detalle/como-se-calcula`: línea nueva bajo «Gastos con factura» con lo pagado, el gasto en el IRPF y el IVA deducible de los suministros de casa del periodo (solo si hay alguno). No se ha tocado la cascada de abajo ni el párrafo de por qué no coinciden: esta página sigue siendo la del rediseño F, anterior al Inicio v4 de la G.3, y el plan no pedía más.
- **Excel** (`lib/exportar.ts`): columnas «Uso» (Manutención / Cliente / Casa X %) y «Periodo IVA» (solo si no coincide con la fecha) en la hoja Gastos.
- **Tests:** `tests/suministros.test.ts` (4 tests: afectación 20,15 % en IRPF e IVA, afectación 0, `periodo_iva` movido de trimestre, y un gasto sin `uso` ni `periodo_iva` igual que antes). Ajustados los fixtures de `DatosCalc`/`Ajustes` en `tests/calculo.test.ts`, `tests/inicio.test.ts`, `tests/iva-gastos.test.ts`, `tests/libro.test.ts` y `tests/modelo390.test.ts` para los dos campos nuevos (`afectacionVivienda` y `afectacion_vivienda_pct`); los tests que ya existían no han cambiado sus expectativas.
- **Integración** (`scripts/integracion/conversaciones.ts`): 5 casos nuevos después de «/ajustes enseña los datos…»: `/ajustes vivienda: 20,15`; una factura de luz que el borrador detecta como suministro de casa (con el botón «No es de casa»); confirmarla con `uso = vivienda`; el botón quitando el uso; y un gasto de marzo cuyo IVA se mueve al 4T porque el 1T, 2T y 3T de 2026 ya están presentados (el 3T lo deja presentado un caso anterior del guion; el 1T y el 2T los marca este caso, con `update`, no `insert`: el seed de `datos_2026.sql` ya trae esas filas sin fecha, como pendientes, y el `insert` directo chocaba con la clave única `(modelo, anio, trimestre)`).
- **Comprobado en el Mac de Jose:** `npm test` (169 tests), `npm run typecheck` y `npm run build`, todo en verde. `scripts/integracion/reset-db.sh` + `arrancar.sh` + `npx tsx scripts/integracion/conversaciones.ts`: **61 conversaciones, 0 mal** (las 56 de antes más las 5 nuevas).
- **`docs/PUESTA_EN_MARCHA.md`:** añadida la migración 011 al paso 2 (junto a las 006-010, que ya estaban listadas desde la fase G.1).
- **No tocado:** `lib/copia.ts` (copia por `select *`, así que las columnas nuevas viajan solas) y `scripts/integracion/grants.sql` (concede permisos `on all tables in schema public`, no columna a columna).
- PR abierto contra `wip/v0`, sin fusionar.

**30/11/2026, revisión del PR #31 (misma rama):**

- **Regresión corregida en `aplicarCorreccion`** (`lib/gastos.ts`): `aFila` siempre recalcula `uso` a partir de `categoria_gasto`, y una corrección de texto lo estaba pisando. Ahora se conserva lo que ya había dicho Jose con los botones: si `g.uso` era `"manutencion"` o `"atencion_cliente"`, se mantiene (y para atención a cliente sigue aplicándose `sinIvaPorAtencionCliente`); si `g.uso` era `null` y `g.categoria === "suministros"` (pulsó «No es de casa»), se queda en `null`. Solo en los demás casos se usa el `uso` que recalcula `aFila` (por ejemplo, si la corrección cambia la categoría).
- **`textoGasto`** (`lib/bot.ts`): quitado el `!` de `ajustes.afectacion_vivienda_pct!`. Si un gasto tiene `uso === "vivienda"` pero el % ya no está (lo quitó con `/ajustes vivienda: ninguno` después de marcarlo), enseña el aviso de que falta el % en vez de calcular con `null`.
- **Tests de integración nuevos** (`scripts/integracion/conversaciones.ts`), antes del PDF de Paddle: un restaurante marcado «Comí trabajando fuera» corregido por texto sigue con `uso = "manutencion"` y el botón ✅ Guardar; uno marcado atención a cliente corregido por texto sigue con `uso = "atencion_cliente"` y sin IVA deducible; y una factura de luz con «No es de casa» corregida por texto sigue sin `uso`. Este último caso necesitaba el % de la vivienda ya declarado (si no, `categoria_gasto: "suministros"` no marca `uso = "vivienda"` al leer la factura), así que adelanta un `/ajustes vivienda: 20,15` antes de la factura; el caso que declara el % "oficialmente" sigue más abajo, sin duplicar nada (fijar el mismo valor dos veces no da error).
- **Comprobado en el Mac de Jose:** `npm test` (169 tests), `npm run typecheck` y `npm run build`, todo en verde. Integración completa en local: **64 conversaciones, 0 mal** (las 61 de antes más las 3 de esta revisión).
