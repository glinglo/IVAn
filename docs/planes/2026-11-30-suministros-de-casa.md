# Suministros de casa (luz, agua, gas, teléfono, internet) y gastos que llegan tarde

**Estado:** Aprobado · **Fecha:** 30/11/2026 · **Prioridad:** antes del cierre del 4T (enero de 2027)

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
