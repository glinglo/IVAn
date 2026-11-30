# Panel v4: tu negocio en un vistazo, menú en móvil, Impuestos con filtros y campo de titular

Estado: **Aprobado** (Jose, 25/11/2026)
25/11/2026 · Plan de Claude (proyecto IVAn)

**Se ejecuta por fases:** G.1 → G.4, una por sesión de Claude Code y un PR por fase contra `wip/v0`. Este plan va en la rama `plan/panel-v4-g1`, donde se hace la G.1. Las siguientes, en `plan/panel-v4-g2`, `-g3` y `-g4`, cada una desde `wip/v0` con la anterior ya fusionada. Jose revisa cada fase en la vista previa de Vercel antes de la siguiente.

## Por qué

- **Inicio contesta «¿qué dice Hacienda?» y Jose pregunta «¿cuánto me queda limpio?».** La cifra grande es el rendimiento neto (jerga y antes del IRPF), «Te queda» está casi al final de la tarjeta, y la tarjeta tiene unas 12 piezas y tres notas al pie.
- **«Te queda» mezcla cuenta fiscal y dinero real:** resta la amortización y el 5 % de difícil justificación, que no salen de la cuenta del banco.
- **Los semáforos de margen y gastos siempre salen en verde** (≈ 70 % y < 10 %): no avisan de nada. Lo que sí importa (la facturación baja respecto a 2025 y Zapflow es el 97 %) está escondido en Ventas.
- **Móvil:** la barra inferior ocupa altura fija para algo que se usa poco (casi siempre se entra con `/panel` desde el bot).
- **Impuestos:** una fila por trimestre junta el 303 y el 130, y el 349 y el 390 no salen. Solo se ve un año.
- **Titular:** Jose quiere poder vender IVAn a gestorías más adelante. Marcar cada fila con su titular ahora, con un solo titular, es barato; hacerlo después, con datos dentro, no.

## Diseño

- **Lienzo:** https://claude.ai/artifact/M9CekvBAAgtGMCAjgatDMf, fila «Propuesta 25/11 · v4: tu negocio en un vistazo». Tableros `InicioEscritorio4`, `InicioMovil4`, `MenuMovil`, `ImpuestosEscritorio4` e `ImpuestosMovil4`.
- **Copia en el repo** (Claude Code no ve el lienzo): `docs/planes/referencia/panel-v4/*.html`. Son maquetas estáticas: se abren con el navegador, sin servidor. Las cifras son de ejemplo (de enero a octubre de 2026); las buenas salen del código.
- Si el plan y una maqueta no coinciden, **manda el plan**. Apúntalo en las notas.

## Decisiones (Jose, 25/11/2026)

- **«Te queda» es dinero real:** facturado − gastos − cuota de autónomo − IRPF. **Sin la Renta** por ahora: sigue la decisión «sin proyección de cierre de año». El IVA no cuenta (no es de Jose).
- **El IRPF de cada mes es el 20 % de su beneficio fiscal** (lo que va al 130). Así el mes en que se paga el 130 no sale hundido, y los errores de arrastre de la gestoría no afectan.
- **Solo meses cerrados.** El mes en curso no entra en las cifras hasta que termina (Jose mete los gastos el último día).
- **Objetivo: 3.000 € netos al mes.** Se guarda en `ajustes` y se cambia por el bot.
- **Móvil sin barra inferior.** Cabecera con «IVAn», el icono del bot y una hamburguesa que abre un panel lateral con todas las secciones, el Excel, el perfil, Configuración y Cerrar sesión. El escritorio no cambia.
- **Impuestos:** una fila por presentación, con filtros en desplegables (año, modelo y estado); el saldo de IVA a favor, en la columna derecha.
- **Un solo selector de periodo** (desplegable) en lugar de año + segmentos.
- **Chat en el panel: no en esta fase.** Primero se prueba en Telegram (plan aparte).
- **Titular:** columna en todas las tablas desde ya, sin cambiar todavía lo que lee el código ni las claves únicas.
- **Umbrales nuevos** (propuestos por Claude y confirmados por Jose al aprobar el plan):
  - **Objetivo:** «bien» si lo que queda al mes llega al objetivo; si no, «atención».
  - **Ritmo frente al año anterior** (de enero al último trimestre cerrado, el mismo dato que Ventas): «bien» si es ≥ 0 %; «atención» de 0 % a −10 % (incluido); «riesgo» por debajo de −10 %.
  - Los demás, como ya estaban: dependencia de un cliente ≥ 70 % = riesgo; gastos ≤ 20 % de lo facturado = bien.

## Lo que NO cambia

- `lib/calculo.ts` no se toca y `tests/calculo.test.ts` sigue pasando igual.
- **Regla técnica de Vela en páginas de servidor** (plan del rediseño): sigue igual. Ninguna función cruza de una página de servidor a un componente de Vela; los componentes con funciones van envueltos en uno propio con `"use client"`.
- El bot, salvo `/ajustes objetivo:` (G.3).
- `/impuestos/[anio]/[t]` y `/impuestos/[anio]/390`.
- Ventas y Gastos, salvo el selector de periodo (G.3).
- La barra lateral de escritorio.
- El saldo de 752,97 € sigue siendo solo un aviso: no entra en ningún cálculo hasta el plan del cierre del 4T.

---

## Fase G.1 · Campo de titular (sin cambios visibles)

### Qué se busca

Que cada fila diga de quién es, aunque hoy solo haya un titular. Cuando llegue un segundo (una gestoría con clientes), lo que faltará será filtrar en el código y cambiar las claves únicas, pero los datos ya estarán marcados.

### Migración `supabase/migrations/010_titulares.sql`

```sql
-- Titular de los datos. Hoy solo hay uno (Jose); prepara IVAn para tener varios.
create table if not exists titulares (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  nif text not null unique,
  telegram_user_id bigint unique,
  created_at timestamptz not null default now()
);
alter table titulares enable row level security;

-- El titular sale de ajustes si ya existe (base en marcha). En una base nueva, el seed lo crea.
insert into titulares (nombre, nif)
select nombre, nif from ajustes where id = 1
on conflict (nif) do nothing;

-- Mientras haya un solo titular, las filas nuevas se marcan solas con él.
-- Con 0 o con 2 o más titulares, falla: así nadie mezcla datos sin decir de quién son.
create or replace function titular_unico() returns uuid
language plpgsql stable as $$
declare
  n int;
  v uuid;
begin
  select count(*) into n from titulares;
  if n <> 1 then
    raise exception 'Hay % titulares: indica titular_id', n;
  end if;
  select id into v from titulares limit 1;
  return v;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'ajustes', 'clientes', 'facturas', 'gastos', 'cuotas_autonomo',
    'bienes_inversion', 'presentaciones', 'mensajes', 'recordatorios_enviados'
  ] loop
    execute format('alter table %I add column if not exists titular_id uuid references titulares(id)', t);
    execute format('update %I set titular_id = titular_unico() where titular_id is null and exists (select 1 from %I)', t, t);
    execute format('alter table %I alter column titular_id set default titular_unico()', t);
    execute format('alter table %I alter column titular_id set not null', t);
  end loop;
end $$;

create index if not exists facturas_titular_idx on facturas (titular_id);
create index if not exists gastos_titular_idx on gastos (titular_id);
create index if not exists presentaciones_titular_idx on presentaciones (titular_id);
```

- **Probado por Claude el 25/11/2026** en un Postgres 16 limpio, con las migraciones 001-009:
  - **Base vacía:** la migración pasa.
  - **Con `ajustes.prueba.sql` y `datos_2026.sql`:**
    - 1 titular; 11 facturas y 71 gastos con `titular_id`;
    - una fila nueva toma el titular sola;
    - con dos titulares, el insert falla con «Hay 2 titulares: indica titular_id»;
    - el trigger `facturas_inmutables` no bloquea el `update` de las facturas emitidas, porque no mira `titular_id`.
  - Hay que repetirlo en el Mac de Jose con `reset-db.sh`.
- Los permisos de `service_role` sobre la tabla nueva salen de los `alter default privileges` de la 005. Si `scripts/integracion/grants.sql` concede permisos tabla a tabla, añadir `titulares`.

### Lo que NO se cambia todavía (y por qué)

Estas claves únicas siguen como están porque el código hace `upsert` con ellas (`lib/agente.ts`, `lib/copia.ts`, `lib/cron.ts`). Se cambiarán cuando haya un segundo titular, junto con el código:

- `facturas.numero` (único en toda la tabla);
- `presentaciones (modelo, anio, trimestre)`;
- `cuotas_autonomo.mes` (clave primaria);
- `recordatorios_enviados.clave` (clave primaria);
- `ajustes.id = 1` (una sola fila).

El código **no filtra** por `titular_id` en ninguna consulta. No se añade nada a `lib/db.ts` en esta fase.

### Archivos

- **Seeds:** `supabase/seed/ajustes.ejemplo.sql` y `scripts/integracion/ajustes.prueba.sql`. Antes del `insert into ajustes`, una línea que cree el titular con el mismo nombre y NIF (`insert into titulares (nombre, nif) values (…) on conflict (nif) do nothing;`). Buscar con `grep` cualquier otro `insert into ajustes`.
- **`lib/copia.ts`:**
  - `TABLAS` empieza por `"titulares"` (las referencias primero) y `CLAVE_ORDEN.titulares = "id"`.
  - **Restaurar una copia antigua** (sin `titulares`): antes de insertar nada, crear el titular con el `nombre` y el `nif` de la fila de `ajustes` de la copia. Así las filas sin `titular_id` toman el valor por defecto. La `version` de la copia se queda en `1`: una copia sin la tabla se sigue pudiendo restaurar.
- **`scripts/restaurar.ts`:** si el paso anterior vive ahí y no en `lib/copia.ts`, va ahí. Actualizar el comentario de cabecera (migraciones hasta la 010).
- **`docs/PUESTA_EN_MARCHA.md`:** migración 010 y el alta del titular en una base nueva.
- **Tests:** en `tests/` (donde estén los de la copia, o uno nuevo `tests/copia.test.ts`): restaurar una copia sin `titulares` crea el titular desde `ajustes`; `TABLAS` empieza por `titulares`.

### SQL que ejecuta Jose en Supabase (después de fusionar el PR)

1. El contenido de `010_titulares.sql` en el SQL Editor.
2. Su ID de Telegram en el titular:
   ```sql
   update titulares set telegram_user_id = 593355817;
   ```
3. Comprobación (todas las filas con titular; tiene que salir 0 en la segunda columna de cada tabla):
   ```sql
   select 'titulares' as tabla, count(*) as filas, 0 as sin_titular from titulares
   union all select 'facturas', count(*), count(*) filter (where titular_id is null) from facturas
   union all select 'gastos', count(*), count(*) filter (where titular_id is null) from gastos
   union all select 'presentaciones', count(*), count(*) filter (where titular_id is null) from presentaciones
   union all select 'cuotas_autonomo', count(*), count(*) filter (where titular_id is null) from cuotas_autonomo
   union all select 'clientes', count(*), count(*) filter (where titular_id is null) from clientes;
   ```
   `titulares` = 1 fila.

### Comprueba

- `npm test`, `npm run typecheck` y `npm run build`.
- `scripts/integracion/reset-db.sh` en el Mac de Jose (crea la base con las migraciones y los seeds) y **las 56 conversaciones**. Después, la prueba de restauración (`reset-db.sh --vacia` y restaurar una copia de antes de esta fase).
- Un gasto nuevo por el bot y una factura en modo paralelo se guardan con `titular_id` sin tocar el código que inserta.

---

## Fase G.2 · Menú en móvil

Maqueta: `MenuMovil.html` y la cabecera de `InicioMovil4.html`.

- **`components/PanelNav.tsx`:** `NavMovil` pasa a ser `CabeceraMovil` (`"use client"`), solo por debajo de `lg`:
  - A la izquierda, «IVAn».
  - A la derecha, dos botones de 44 × 44 px:
    - **Bot:** icono `Send`, fondo lila claro, `aria-label="Abrir el bot"`, enlace a `https://t.me/Ivanelgestorbot` en otra pestaña.
    - **Menú:** icono `Menu` de lucide, `aria-label="Abrir el menú"`. Si hay `trimestreAviso`, un punto amarillo en la esquina y el `aria-label` lo dice («Abrir el menú (hay un aviso en Impuestos)»).
  - El menú es un `Sheet` de Vela con `side="right"`:
    1. Cabecera con «IVAn» y el botón de cerrar.
    2. «Abrir el bot», botón principal lila a todo el ancho.
    3. Inicio, Ventas, Gastos e Impuestos (con la etiqueta amarilla `{t}T` si hay aviso), con la sección activa marcada como en la barra lateral.
    4. Separador y «Excel {año}» (`/api/exportar?anio=…`).
    5. Abajo: el nombre de `ajustes` con su inicial, «Configuración» y «Cerrar sesión» en rojo. Salen de `menuCuenta`, como en escritorio.
  - Se cierra con la X, al tocar fuera, con Esc y al navegar.
- **`app/(panel)/layout.tsx`:**
  - Fuera el `tabBar`.
  - La cabecera móvil va arriba, fija al hacer scroll (`sticky top-0`, con fondo blanco y borde inferior). Si `AppShell` de Vela no tiene sitio para una cabecera móvil, se pinta encima de `children` con `lg:hidden`.
  - `mainClassName`: `pb-24` pasa a `pb-8` (era el hueco de la barra).
- **`components/AccionesCabecera.tsx`:** fuera el avatar con menú (`lg:hidden`), que ahora está en el panel lateral. Si el componente se queda sin nada que pintar, se borra (G.3 quita también el desplegable del año).
- El nombre del perfil sale de `ajustes.nombre`: el layout ya carga datos en el servidor y se lo pasa como texto.

### Comprueba

- A 390 px: no hay barra inferior; la hamburguesa abre el panel desde la derecha; el punto sale con el 4T pendiente; cerrar con X, tocando fuera y con Esc; tocar una sección navega y cierra; el icono del bot abre Telegram.
- A 1440 px: nada cambia.
- `npm test`, typecheck, build y `next start` + `curl` a `/`, `/ventas`, `/gastos`, `/impuestos` y `/ajustes`: todas dan `200`.

---

### G.2.1 · Retoques tras la revisión de Jose (30/11/2026) — Aprobado

Jose lo vio en un móvil de 390 px (vista previa del PR #30). En la misma rama `plan/panel-v4-g2`:

1. **Más aire debajo de la cabecera.** «Hola, Jose» queda pegado a la cabecera. La cabecera móvil deja **24 px** de separación con el contenido (`mb-6` en el `<header>`, o el equivalente en el layout). En escritorio no cambia nada.
2. **El menú no ocupa todo el ancho y se anima.** Depende de **Vela 0.10.0** (plan `docs/planes/2026-11-30-vela-0-10-0.md` en `glinglo/vela-ds`: `Sheet size="sm"` de 360 px, como mucho el 85 % del ancho, y animación de entrada y salida). Cuando esté publicada:
   - `@glinglo/vela-ds` a `0.10.0` en `package.json` (y `npm install`).
   - En `CabeceraMovil`, `<Sheet … side="right" size="sm">`. Se ve la página a la izquierda con el fondo oscurecido.
   - Si Vela 0.10.0 aún no está publicada cuando se ejecute esto, hacer los puntos 1, 3, 4 y 5 y dejar el 2 apuntado en las notas.
3. **Colores de Vela, no a mano.** Cambiar los hexadecimales de `CabeceraMovil` (`#F5EFFF`, `#5D4E7F`, `#1E293B`, `#94A3B8`, `#E2E8F0`, `#EAB308`, `#B91C1C`) por los tokens de Vela con el lila de IVAn: activo como en la barra lateral (`bg-nav-active` / `text-nav-item-active`), texto `text-primary` / `text-secondary`, separadores con el borde de Vela, el punto con el amarillo de «pendiente» y «Cerrar sesión» con el rojo de peligro. Si algún token no existe, apuntarlo en las notas en vez de inventarlo.
4. **Separación entre la tarjeta de aviso y la franja «Por hacer»** (`components/AvisosInicio.tsx`): hoy van pegadas (son hermanas dentro de un fragmento). Envolverlas en un contenedor con `gap` de 12 px (`flex flex-col gap-3`).
5. **Zona segura de iOS:** la cabecera móvil respeta `env(safe-area-inset-top)` por si el panel se abre como app guardada en la pantalla de inicio.

**Comprueba (390 px):** hay aire entre la cabecera y «Hola, Jose»; el menú deja ver un trozo de la página, entra y sale deslizando desde la derecha (sin animación con «reducir movimiento»); la tarjeta amarilla y la franja lila están separadas; los colores siguen siendo los mismos que ahora a simple vista. En 1440 px, nada cambia.

## Fase G.3 · Inicio v4

Maquetas: `InicioEscritorio4.html` e `InicioMovil4.html`.

> **Ajustes del 30/11/2026 (aprobados por Jose), por lo que ha cambiado desde el 25/11:**
> - La migración 011 ya la usó el plan de los suministros de casa (PR #31): **esta es la 012**, y su SQL se ejecuta **antes de fusionar** (el código nuevo lee la columna).
> - **Suministros de casa** (`uso = "vivienda"`, luz, agua, gas, teléfono, internet): en «Gastado» y en «Te queda» cuenta **solo la parte del despacho**, `base × afectacion_vivienda_pct / 100` (20,15 %). El resto es un gasto de casa, no del negocio. Sin porcentaje en ajustes, no cuentan.
> - **Colores:** solo tokens de Vela (como en la G.2.1), nada de hexadecimales.
> - Las cifras de «Comprueba» son del 25/11; desde entonces hay más gastos (noviembre, Cursor, suministros). Si no cuadran exactamente, apuntar las que salgan y comprobar que los cuadres internos se cumplen al céntimo.

### Datos

- **Migración `supabase/migrations/012_objetivo.sql`:**
  ```sql
  alter table ajustes add column if not exists objetivo_neto_mensual numeric(10,2);
  ```
  Campo `objetivo_neto_mensual: number | null` en `Ajustes` (`lib/db.ts`).
- **SQL para Jose antes de fusionar:** el contenido de la 012 y
  ```sql
  update ajustes set objetivo_neto_mensual = 3000 where id = 1;
  select objetivo_neto_mensual from ajustes;
  ```
- **Bot, `/ajustes`** (`lib/bot.ts`):
  - Acepta `objetivo`: `/ajustes objetivo: 3000` (o `3.000`, `3000 €`) guarda el número; `ninguno` lo borra.
  - Responde «✅ Objetivo: 3.000 € limpios al mes».
  - El resumen de `/ajustes` sin argumentos añade una línea «Objetivo: 3.000 € al mes» (o «sin objetivo») y el ejemplo de uso.
- **Configuración** (`/ajustes`): grupo «Tu objetivo» con «Te queda al mes: 3.000 €» (o «Sin objetivo»), y debajo «Tu vivienda»: «20,15 % afecta a la actividad (censo)» (o «Sin declarar»), que se cambia con `/ajustes vivienda: …`.

### Funciones nuevas: `lib/negocio.ts`, con tests en `tests/negocio.test.ts`

Todas puras, a partir de `Libro` y de `pyg` (sin tocar `lib/calculo.ts`).

1. **`mesesCerrados(anio, periodo, hoy)`**: los meses `YYYY-MM` del periodo (`periodo` = `null` para el año, o 1-4) que ya han terminado.
   - En un año pasado, todos los meses del periodo.
   - Si el periodo no tiene ningún mes terminado (enero, o el trimestre recién empezado), devuelve el mes en curso marcado como `abierto: true`.
2. **`bolsilloMes(libro, mes)`** → `{ facturado, gastos, cuota, irpf, teQueda }`:
   - **facturado:** suma de la base de las facturas del mes. La subvención del Mac no entra: no es dinero que llegue este año.
   - **gastos:** suma de la `base` de los gastos confirmados del mes, **sin** el límite de comidas de `limitesRestauracion` (es lo que salió de la cuenta). El IVA deducible no cuenta, porque se recupera en el 303. En «Sin IVA deducible» el IVA ya va dentro de la `base` (`lib/gastos.ts`). **Suministros de casa** (`uso === "vivienda"`): solo `base × afectacionVivienda / 100`.
   - **cuota:** `datos.cuotaMes(mes)`.
   - **irpf:** `max(0, 20 % × (rendimiento neto acumulado a fin de mes − el acumulado a fin del mes anterior))`, con `pyg`, igual que `seriesMensuales`. Ese rendimiento incluye la amortización, el 5 % y la subvención, porque es la base del 130.
   - **teQueda** = facturado − gastos − cuota − irpf. Puede ser negativo.
3. **`bolsillo(libro, meses)`**: las sumas de los meses, más `alMes` (teQueda entre el número de meses) y `meses` (para los textos).
4. **`reparto100(b)`**: `{ paraTi, autonomo, irpf, gastos }` en euros enteros que suman exactamente 100, con el método del resto mayor. Si `teQueda ≤ 0`, `paraTi` = 0 y el resto se reparte entre los otros tres.
5. **`facturacionParaObjetivo(b, objetivo)`** = `objetivo / 0,8 + (gastos + cuota) / meses`, redondeado a decenas. Aproximación: ignora que la amortización y el 5 % bajan un poco el IRPF; se queda del lado prudente.
6. **`saludNegocio(...)`** → lista de indicadores `{ clave, estado: "bien" | "atencion" | "riesgo" | "info", titulo, detalle, enlace: { texto, href } }`, ordenada: riesgo, atención, info y bien.
   - **objetivo:**
     - sin objetivo: `info`, «Ponte un objetivo» con el detalle «Dile al bot: /ajustes objetivo: 3000».
     - con objetivo y sin llegar: `atencion`. Título «Te faltan {objetivo − alMes} € al mes para tu objetivo». Detalle «Para quedarte {objetivo} € limpios, tendrías que facturar ≈ {facturacionParaObjetivo} € al mes. Hoy facturas {facturado/meses} €». Enlace «Ver ventas» → `/ventas`.
     - si llega: `bien`, «Llegas a tu objetivo».
   - **ritmo:** de `comparativaAnual(...)`, con los umbrales de arriba.
     - Título: «Facturas un 26 % menos que en 2025» (o «más»).
     - Detalle: «De enero a septiembre: 26.400 €, frente a 35.804 € en 2025 y 41.399 € en 2024», con los años que haya.
     - Enlace: «Ver la comparativa» → `/ventas`.
     - Sin comparativa (primer trimestre del año), no sale.
   - **dependencia:** de `dependencia(libro)`.
     - Título: «Zapflow es el 97 % de lo que facturas», con `nombreCorto` y el porcentaje redondeado como en Ventas.
     - Detalle: «Si se va, te quedas casi sin ingresos. A partir del 70 % lo marcamos como riesgo».
     - Enlace: «Ver clientes» → `/ventas`.
   - **gastos:** gastos entre facturado del periodo. «bien» si es ≤ 20 % («Gastos: 8 % de lo facturado»); si no, «atención».
   - **impuestos al día:** «bien» si todos los 303 y 130 del año cuyo plazo ya terminó están en `presentaciones`; si falta alguno, «riesgo», con el enlace a `/impuestos`.
   - El margen deja de ser un indicador de Inicio.

**Tests** (con fixtures pequeños, más uno con la forma de los datos de 2026):
- un mes normal, un mes sin facturas (teQueda negativo) y un mes con una comida por encima del límite (cuenta entera);
- una factura de luz de 82,64 € de base con `uso = "vivienda"` y afectación 20,15: cuenta 16,65 € en «gastos»; con afectación 0, no cuenta;
- la suma de los `bolsilloMes` de un año = `bolsillo` del año;
- `reparto100` suma 100 en varios casos, incluido `teQueda` negativo;
- `facturacionParaObjetivo` con 3.000 €, gastos 2.251 €, cuota 4.529,30 € y 10 meses → 4.430 €;
- `mesesCerrados`: 25/11/2026 con «Año» → enero a octubre; con 4T → octubre; 15/01/2027 con «Año» → enero de 2027 abierto;
- `saludNegocio`: el orden, −10 % es «atención» y −10,1 % es «riesgo», y sin objetivo sale «info».

### Selector de periodo único

- **`components/SelectorPeriodo.tsx`** (`"use client"`), con el `Dropdown` de Vela:
  - Opciones por año con datos (el año en curso y los anteriores con facturas en IVAn): «Año 2026» y los trimestres que ya tengan algún mes (1T…4T).
  - Mismos parámetros de URL que hoy: `?anio=` y `?periodo=`.
  - La etiqueta del botón la pasa la página. En Inicio: «Año 2026 · ene–oct» / «4T 2026 · octubre» (solo meses cerrados). En Ventas y Gastos: «Año 2026» / «4T 2026».
- Sustituye a `Periodo` y al desplegable del año de `AccionesCabecera` en **Inicio, Ventas y Gastos**. Lo que cuenta cada periodo en Ventas y Gastos no cambia: su «Año» sigue llegando hasta hoy.
- `Periodo.tsx`, `AccionesCabecera.tsx` y `BloqueResultados.tsx` se borran si se quedan sin uso. Si `BloqueResultados` sigue haciendo falta para atenuar mientras carga, se queda.

### Pantalla `/`

**Escritorio** (la misma rejilla: contenido + columna de 320 px):

1. **`PageHeader`:**
   - Título «Tu negocio» (fuera «Hola, Jose»).
   - Subtítulo «Lo que facturas, lo que gastas y lo que te queda limpio».
   - A la derecha, `SelectorPeriodo`.
2. **Tarjeta «Resultados»:**
   - **A la izquierda:**
     - Eyebrow «Te queda limpio» con ⓘ. El tooltip dice: «Lo que entra menos lo que sale de tu cuenta: gastos, cuota de autónomo e IRPF (el 20 % de tu beneficio, lo que va al 130). Sin el ajuste de la Renta».
     - Cifra grande: `alMes`, con «al mes» al lado.
     - Debajo: «{teQueda} de enero a octubre, ya restados gastos, cuota de autónomo e IRPF». Con un solo mes: «… en octubre».
     - Barra del objetivo (`Meter` de Vela) con «{pct} % de tu objetivo de 3.000 € al mes» y, a la derecha, «Faltan X €» (amarillo) o «Lo cumples» (verde).
     - Sin objetivo: ni barra ni texto. Solo «Ponte un objetivo ›», que abre el bot.
   - **A la derecha**, separadas por una línea vertical:
     - «Facturado», con «≈ X € al mes · sin IVA».
     - «Gastado» (gastos + cuota), con «Gastos X € + autónomo Y €».
   - **Debajo**, tras un separador: «De cada 100 € que facturas», con `StackedBar` (el de Ventas) de cuatro partes. Leyenda con euros: Para ti · Autónomo · IRPF · Gastos.
   - **Nota al pie, una sola:** «El IVA no cuenta: no es tuyo. El IRPF es el 20 % de tu beneficio de cada mes (lo que va al 130), sin el ajuste de la Renta. {Mes en curso} entra cuando cierres el mes. Cómo se calcula ›».
3. **Tarjeta «Salud del negocio»:**
   - Eyebrow y, a la derecha, «N a revisar · M bien».
   - Una fila por indicador que no está en «bien»: icono en un círculo del color del estado, título con su `Badge` («Atención» amarillo, «Riesgo» rojo), detalle y enlace.
   - Los «bien», al final, en una fila de pastillas verdes («Bien: Gastos: 8 % de lo facturado · Impuestos presentados al día»).
   - Si todo está bien: «Todo en verde» y las pastillas.
4. **Tarjeta «Te queda cada mes»:**
   - Una barra por mes cerrado del periodo (con un trimestre, solo sus meses, como la regla de la B.3) y el mes en curso con borde discontinuo y «abierto».
   - Línea discontinua en el objetivo, con la etiqueta «Objetivo 3.000 €».
   - Tooltip: «Octubre · Facturado 3.060 € · Te queda 2.026 €».
   - A la derecha del eyebrow, «Mejor mes: octubre, X €».
   - Un mes negativo se pinta a 0 y el tooltip enseña la cifra negativa.
   - Si `BarChart` de Vela no admite una línea de referencia, se dibuja encima en el componente de IVAn. Vela no se toca en esta fase.
5. **Columna derecha:** «Por hacer» como ahora (`PorHacerEscritorio`). **Fuera «Más detalle»**: la navegación ya está en la barra lateral y cada indicador enlaza a su página.

**Fuera de Inicio:** la cifra de rendimiento neto, la etiqueta de margen, la frase «De cada 100 €… antes del IRPF», la `Cascada`, las barras de ingresos y gastos (`Barras`) y «Más detalle» (móvil y escritorio). Los componentes que se queden sin uso se borran; `Cascada` sigue si la usa «Cómo se calcula».

**Móvil**, en este orden:
1. Título «Tu negocio».
2. `SelectorPeriodo` a todo el ancho.
3. `AvisosInicio` (franja o tarjeta, sin cambios).
4. «Resultados», con Facturado y Gastado lado a lado debajo de la cifra.
5. «Salud del negocio».
6. «Te queda cada mes».

### `/detalle/como-se-calcula`

- **Arriba, una sección nueva, «Lo que te queda»**, con las cuentas del periodo:
  - facturado;
  - − gastos;
  - − cuota de autónomo;
  - − IRPF («20 % de X € de beneficio»);
  - = te queda.
- **Debajo, lo que ya hay** (la cascada hasta el rendimiento neto), con el título «Lo que ve Hacienda: rendimiento neto, la base del 130 y de la Renta».
- **Un párrafo corto sobre por qué no coinciden:**
  - la amortización y el 5 % no salen de tu cuenta;
  - lo que has pagado de verdad es el 130 más las retenciones;
  - la Renta lo ajusta al final.

### Comprueba (con los datos reales a 25/11/2026)

- **«Año 2026 · ene–oct»:**
  - facturado **29.460,00 €**;
  - cuota **4.529,30 €** (10 × 452,93 €);
  - gastos, lo que dé la base (≈ 2.250 €): apuntarlo;
  - IRPF ≈ 4.250 €;
  - **te queda ≈ 18.400 €, ≈ 1.840 € al mes, ≈ 61 % de 3.000 €**.
- **Cuadres:**
  - facturado − gastos − cuota − IRPF = te queda, al céntimo;
  - la suma de los meses = el año;
  - el reparto suma 100.
- **«4T 2026 · octubre»:** facturado 3.060 €.
- **Salud:** «3 a revisar · 2 bien».
  - Objetivo «atención», con ≈ 4.430 € de facturación necesaria.
  - Ritmo −26 %, «riesgo».
  - Zapflow 97 % (28.440 / 29.460), «riesgo».
  - Bien: gastos ≈ 8 % e impuestos al día.
- **Bot:** `/ajustes objetivo: 3000` y `/ajustes objetivo: ninguno`. Añadir esos dos casos a las conversaciones de `scripts/integracion/conversaciones.ts`.
- **Pruebas:**
  - `npm test`, typecheck y build;
  - `next start` + `curl` a `/`, `/?anio=2026&periodo=4`, `/ventas`, `/ventas?anio=2026&periodo=3`, `/gastos`, `/ajustes` y `/detalle/como-se-calcula`, todas con `200`;
  - la integración en el Mac de Jose.
- **Revisión visual de Jose** a 1440 y 390 px, frente a las maquetas.

---

## Fase G.4 · Impuestos v4

Maquetas: `ImpuestosEscritorio4.html` e `ImpuestosMovil4.html`.

> **Ajustes del 30/11/2026 (aprobados por Jose), además de lo de abajo:**
> 1. **Retoque de la G.3, barra del objetivo** (`app/(panel)/page.tsx`): hoy sale naranja (`Meter tone="warning"`) y «Faltan X €» en rojo (`text-alert-warning-fg`). No llegar al objetivo no es urgente y el naranja es el color que Jose descartó. Cuando no se llega: `Meter tone="brand"` (lila) y «Faltan X €» en `text-secondary` con `font-medium`. Cuando se llega, como ahora (verde).
> 2. **Prueba de humo fija, `npm run humo`** (`scripts/humo.ts` o similar): automatiza lo que se hizo a mano en la revisión del PR #32. Arranca el servidor simulado de `scripts/integracion/fakes.ts` sobre el Postgres de pruebas, hace `next start` con un `PANEL_SECRET` de prueba inventado (nunca el de `.env.local`), firma una cookie de sesión con el algoritmo de `lib/sesion.ts` y hace `curl` a todas las páginas del panel (`/`, `/?anio=2026&periodo=4`, `/ventas`, `/gastos`, `/impuestos` con sus filtros, `/impuestos/2026/4`, `/impuestos/2026/390`, `/ajustes`, `/detalle/como-se-calcula`). Falla si alguna no da 200. Documentarlo en `docs/PUESTA_EN_MARCHA.md` (o en el README de `scripts/integracion`) y usarlo para el «Comprueba» de esta fase en vez de `next start` + `curl` a mano.
> 3. **Recordatorio de la G.3:** nada de pasar funciones de una página de servidor a un componente de Vela (son todos de cliente); si hace falta, un componente de cliente pequeño como `RepartoCien` o `GraficoTipoIva`. Solo tokens de Vela.
> 4. Las cifras de «Comprueba» son del 25/11; si cambian por los gastos metidos después, apuntar las que salgan.

### Funciones (en `lib/impuestos.ts`, con tests en `tests/impuestos.test.ts`)

1. **`filasPresentaciones(presentaciones, librosPorAnio, hoy)`** → `FilaPresentacion[]`, con `{ modelo, anio, periodo, fecha, resultado, calculado, estado, nota?, href }`:
   - **Modelo:** «303», «130», «349» o «390». **Periodo:** 1-4, o 0 si es anual.
   - **Filas presentadas:** una por fila de `presentaciones`, de todos los años.
   - **Filas pendientes**, sin fecha y con `calculado: true`:
     - del año en curso, los trimestres hasta el actual sin presentar;
     - en enero, también el 4T y el 390 del año anterior sin presentar;
     - el 349, solo si el trimestre tiene operaciones intracomunitarias (`modelo349(...)` devuelve alguna línea);
     - el 390 del año en curso, solo cuando el trimestre actual es el 4T.
   - **resultado:**
     - **303:** la [71] presentada o `modelo303(...).c71`.
     - **130:** `resultado130Mostrado(importe ?? modelo130(...).aIngresar).aIngresar`.
     - **349:** el importe presentado; si falta (hoy pasa en todos), la suma de `base` de las líneas de `modelo349(...)` cuando el año tiene datos. Si no, `null`.
     - **390:** el importe o `null`.
   - **estado:**
     - sin fecha → `pendiente`;
     - 303: > 0 `pagado`, < 0 `compensar`, 0 `sin_importe`;
     - 130: > 0 `pagado`, 0 `sin_importe`;
     - 349 y 390: `informativa`.
   - **nota:** en el 303 donde `saldoIvaCompensar` detecta lo que falta, «No arrastró {falta} a tu favor» (hoy, el 2T de 2026 con 752,97 €).
   - **href:** `/impuestos/{anio}/{t}`, o `/impuestos/{anio}/390`.
   - **Orden:** año y periodo de más reciente a más antiguo (el 390 con el 4T de su año), y dentro de cada periodo 303, 130, 349 y 390.
2. **`filtrarPresentaciones(filas, { anio, modelo, estado })`:**
   - `anio`: un año o `"todos"`;
   - `modelo`: `iva` (303 y 390), `irpf` (130) o `349`;
   - `estado`: `pendiente`, `pagado`, `compensar` o `informativa`.

**Tests**, con la serie real:
- 2026 da 13 filas y 4 pendientes (303, 130, 349 y 390 del 4T);
- `modelo=irpf` da 4 filas;
- `estado=compensar` da el 303 del 1T y el del 2T;
- la nota del 303 del 2T dice 752,97 €;
- en enero de 2027, el 4T de 2026 sale como pendiente.

### Pantalla `/impuestos`

**Escritorio:**
1. **`PageHeader`:** «Impuestos», con el subtítulo «Todo lo presentado y lo que te toca, desde {primer año en `presentaciones`}». Sin desplegable de año: el año pasa a ser un filtro.
2. **Fila de dos tarjetas**, para el año del filtro («Todos los años» usa el año en curso):
   - **«Pagado en {año}»:** la cifra y «IRPF a cuenta X · IVA Y», como ahora.
   - **«De cada 100 € que facturas»: «X € al IRPF».**
     - X = `irpfACuenta(año, null).total` entre lo facturado en el año hasta hoy.
     - Debajo: «130 pagados y retenciones (Y €). El IVA no cuenta».
     - Solo en años con datos en IVAn; en los demás no sale.
3. **Tarjeta «Presentaciones»:**
   - Eyebrow y, a la derecha, el resumen: «2026 · 13 modelos, 4 pendientes».
   - **Filtros:** tres desplegables en fila, con su etiqueta encima. Van en `components/FiltrosImpuestos.tsx` (`"use client"`) y cambian la URL (`?anio=`, `?modelo=`, `?estado=`).
     - **Año:** «Todos los años» y cada año.
     - **Modelo:** «Todos los modelos», «IVA · 303 y 390», «IRPF · 130» e «Intracomunitarias · 349».
     - **Estado:** «Todos los estados», «Pendiente», «Pagado», «A compensar» e «Informativa».
   - **Tabla:**
     - **Modelo:** el número en negrita y el nombre debajo.
     - **Periodo:** «3T 2026» o «Año 2026».
     - **Presentado:** la fecha `dd/mm/aaaa`, o «—».
     - **Resultado**, a la derecha: el importe y, debajo, «a ingresar», «domiciliado», «a compensar», «declarado» o «calculado».
     - **Estado:** `Badge`:
       - «Pendiente» en amarillo;
       - «Pagado» en verde;
       - «A compensar», «Informativa» y «Sin importe» en gris;
       - la nota, si la hay, debajo, en amarillo y con icono de aviso.
     - Chevron. Toda la fila enlaza a `href` (un `<a>` por celda, como en la F).
     - Los pendientes llevan el importe en gris.
   - **Con «Todos los años»:** la tabla se agrupa por año, con un subtítulo por año.
   - **Con un solo año y otros con datos:** debajo, «Ver también 2023, 2024 y 2025 ›», que lleva a `?anio=todos`.
   - **Sin resultados:** «Nada con estos filtros» y «Quitar filtros».
4. **Columna derecha:**
   - «Próximo», sin cambios respecto a la F;
   - «A revisar en el cierre» (el aviso del saldo, como ahora, con el enlace «Ver el 303 del 2T ›»);
   - **«Pagado cada año»:**
     - todos los años, incluido el que se ve;
     - barra lila para el año en curso («2026 · hasta el 3T») y gris para los demás;
     - nota: «IRPF a cuenta e IVA ingresado, según lo presentado».

**Móvil**, en este orden:
1. Título.
2. «Próximo»: una franja de una línea («Próximo · abre en 37 días · 4T de 2026 · 303 y 130 ≈ 0,00 €»). Si es urgente (plazo abierto con ≤ 10 días), la tarjeta grande de ahora.
3. La tarjeta del saldo.
4. «Pagado en {año}».
5. Los filtros: tres botones-pastilla con desplegable, en una fila con scroll horizontal.
6. La lista, agrupada por periodo. Una tarjeta por grupo:
   - título «3T de 2026» y debajo «Presentado el 15/10/2026» o «Pendiente · se presenta en enero»;
   - una fila por modelo: «303 · IVA» (con la nota, si la hay), a la derecha el importe con su `Badge`, y el chevron.
7. «Pagado cada año», al final.

«De cada 100 €» no sale en móvil.

**Fuera:** la tabla de una fila por trimestre, «Pagado en {año}» y «Otros años» de la columna derecha (pasan a la fila de arriba y a «Pagado cada año») y el desplegable del año de la cabecera.

**Los años sin datos** (2023-2025) salen solo con lo presentado, como en la D.1.

### Comprueba (con los datos reales)

- **`/impuestos` (2026):**
  - 13 filas;
  - 303: 207,46 / −0,42 / −2,42 €, más el 4T calculado (≈ 0 €);
  - 130: 1.399,14 / 1.530,54 / 1.503,78 €, más el 4T (0 €);
  - nota de 752,97 € en el 303 del 2T.
- **Cifras de arriba y de la columna derecha:**
  - «Pagado en 2026»: **4.640,92 €**;
  - «De cada 100 €»: **16 €** (4.586,46 / 29.460 = 15,6);
  - «Pagado cada año»: 10.172 / 9.933 / 7.202 / 4.641 €.
- **Filtros:**
  - `?modelo=irpf` → 4 filas;
  - `?estado=compensar` → 2 filas;
  - `?anio=todos` → también las filas de 2023-2025, agrupadas.
- **Pruebas:**
  - `npm test`, typecheck y build;
  - `next start` + `curl` a `/impuestos`, `/impuestos?anio=todos`, `/impuestos?modelo=irpf`, `/impuestos?anio=2025`, `/impuestos/2026/4` y `/impuestos/2026/390`, todas con `200`;
  - la integración (comparte `lib/impuestos.ts` con el bot).
- **Revisión visual de Jose** a 1440 y 390 px, frente a las maquetas.

---

## Riesgos y dudas

- **El IRPF de «Te queda» no es lo pagado.** El 20 % del beneficio (≈ 4.250 € de enero a octubre) no coincide con los 130 presentados más las retenciones (4.586,46 €, porque la gestoría no restaba la cuota). Es lo buscado: así un mes no depende de cuándo se paga el 130. Lo explica «Cómo se calcula».
- **Los gastos sin el límite de comidas** hacen que «Te queda» use un gasto algo distinto del de `pyg`. También es lo buscado (dinero real). Hoy la diferencia es 0 o casi.
- **`titular_unico()` falla con dos titulares.** Es la protección que se quiere: nadie mete un segundo titular sin cambiar antes el código.
- **Vela 0.9.0** tiene `Dropdown`, `Sheet` con `side="right"`, `Meter` y `StackedBar` (CONTEXTO). Si `BarChart` no admite una línea de referencia, se resuelve en IVAn.
- **Justificantes:** la maqueta de Impuestos ya no lleva columna de justificante, porque IVAn no los guarda. Idea para más adelante: guardar el PDF cuando Jose le diga al bot «presentado el 303…».

## Fuera de este plan (más adelante)

- Preguntas a IVAn desde el panel («Pregúntale a IVAn» en cada indicador) y un simulador de «¿y si…?». Antes, probar en Telegram dándole al agente una herramienta de salud del negocio y el objetivo (plan aparte).
- El panel como Mini App de Telegram.
- Varios titulares: filtrar por `titular_id`, claves únicas por titular, acceso por titular y la mesa del gestor.
- Estimación de la Renta.
- Modo oscuro.

## Notas de ejecución (las rellena Claude Code)

**Fase G.1 · Campo de titular (25/11/2026, rama `plan/panel-v4-g1`):**

- `supabase/migrations/010_titulares.sql`: tal cual el plan, sin cambios.
- `lib/copia.ts`: `TABLAS` empieza por `"titulares"` y `CLAVE_ORDEN.titulares = "id"`. Restaurar una copia sin la tabla `titulares` (de antes de esta fase) crea el titular desde la primera fila de `ajustes` con una función pura nueva, `titularDeCopiaAntigua`, antes del bucle normal; así queda testeable sin base de datos. `version` de la copia se queda en `1`, como pedía el plan.
- `scripts/restaurar.ts`: comentario de cabecera actualizado (migraciones 001-010 y la nota de que las copias antiguas crean el titular solas).
- Seeds: `supabase/seed/ajustes.ejemplo.sql` y `scripts/integracion/ajustes.prueba.sql` llevan el `insert into titulares` antes del `insert into ajustes`. No había otros `insert into ajustes` en el repo.
- `docs/PUESTA_EN_MARCHA.md`: añadida la migración 010 al paso 2. De paso se ha corregido que al paso le faltaban las migraciones 006-009 (no estaban listadas desde antes de este plan; se apunta aquí porque no es parte del plan en sí).
- `scripts/integracion/grants.sql` no se ha tocado: concede permisos con `on all tables in schema public`, así que ya cubre `titulares` sin cambios.
- Tests nuevos: `tests/copia.test.ts` (unitarios, sin base de datos) comprueban que `TABLAS` empieza por `titulares` y los tres casos de `titularDeCopiaAntigua` (copia sin titulares, copia que ya los trae, copia sin ni ajustes ni titulares).
- Comprobado en el Mac de Jose: `npm test` (166 tests), `npm run typecheck` y `npm run build`, todo en verde. `scripts/integracion/reset-db.sh` (con datos y con `--vacia`) y las 56 conversaciones de `scripts/integracion/conversaciones.ts` pasan, incluida la restauración de una copia completa en una base vacía. Además, una prueba manual aparte (script temporal, borrado al terminar) confirmó el caso que no cubren las 56 conversaciones: restaurar una copia **sin** `titulares` (como las de antes de esta fase) crea el titular desde `ajustes` y las filas toman `titular_id` por defecto.
- No se ha tocado nada de `lib/db.ts` ni filtrado por `titular_id` en ninguna consulta, como pedía el plan.
- PR abierto contra `wip/v0`, sin fusionar.

**Fase G.2 · Menú en móvil (25/11/2026, rama `plan/panel-v4-g2`):**

- `components/PanelNav.tsx`: `NavMovil` sustituido por `CabeceraMovil` (`"use client"`, solo por debajo de `lg`), con la cabecera (IVAn, botón del bot y hamburguesa) y el `Sheet` lateral (`side="right"`) con el bot, Inicio/Ventas/Gastos/Impuestos (con la etiqueta `{t}T` si hay aviso), «Excel {año}» y, abajo, el nombre de `ajustes` con su inicial más las opciones de `menuCuenta` (Configuración y Cerrar sesión), igual que en escritorio. Se cierra con la X, al tocar fuera y con Esc (lo da el `<dialog>` de `Sheet`) y al navegar (un `useEffect` sobre `usePathname()`).
- `app/(panel)/layout.tsx`: fuera el `tabBar` de `AppShell` (no tiene hueco para una cabecera móvil, así que `CabeceraMovil` se pinta como primer hijo de `children`, con `-mx-4 -mt-4 sticky top-0` para ocupar el ancho y quedar fija al hacer scroll). `mainClassName` pasa `pb-24` a `pb-8`. El layout carga `getAjustes()` para pasarle `ajustes.nombre` a `CabeceraMovil` como texto.
- `components/AccionesCabecera.tsx`: fuera el `AvatarButton` con el `Menu` de cuenta (vivía solo en móvil); el componente ahora solo pinta el desplegable del año y devuelve `null` si no hay año que mostrar. No se ha borrado el componente porque el desplegable del año lo sigue usando Inicio, Ventas, Gastos e Impuestos (lo quita la G.3).
- No se ha tocado `Periodo.tsx` ni `BloqueResultados.tsx` (no son de esta fase).
- Comprobado: `npm test` (165 tests, los mismos que antes de la fase), `npm run typecheck` y `npm run build`, todo en verde. `next start` + `curl` a `/`, `/ventas`, `/gastos`, `/impuestos` y `/ajustes` dan `307` a `/acceso` (sin cookie de sesión; es el comportamiento normal de `exigirSesion`, no una regresión de esta fase). No se ha podido hacer la comprobación visual a 390 px y 1440 px (sin navegador en este entorno): queda para la vista previa de Vercel.
- `Periodo` y `AccionesCabecera` no se han borrado: el plan los deja para la G.3, cuando llegue el selector único.
- PR abierto contra `wip/v0`, sin fusionar.

**G.2.1 · Retoques tras la revisión de Jose (30/11/2026, misma rama `plan/panel-v4-g2`):**

- Fusionado `wip/v0` en la rama (sin conflictos): trae el PR #31 (suministros de casa y el periodo del IVA).
- **Vela a 0.10.0** (`@glinglo/vela-ds` en `package.json` y `package-lock.json`): ya estaba publicada, así que se hace el punto 2 completo, no solo apuntado.
- `components/PanelNav.tsx` (`CabeceraMovil`):
  1. **Aire bajo la cabecera:** `mb-6` en el `<header>` (24 px), además del `-mt-4` que ya cancelaba el `pt-4` del `main` para que la cabecera quedara a ras arriba.
  2. **`Sheet … side="right" size="sm"`** (360 px, como mucho el 85 % del ancho, con la animación de entrada y salida que da Vela 0.10.0 por su cuenta).
  3. **Colores por tokens:** `#F5EFFF`/`#5D4E7F` → `bg-nav-active`/`text-nav-item-active` (botón del bot, fila activa del menú, inicial del avatar); `#1E293B` → `text-secondary` (menú, hamburguesa, filas inactivas); `#94A3B8` → `text-tertiary` (iconos inactivos; el hex exacto no tiene un token propio en claro — ver abajo); `#E2E8F0` → `border-separator`/`bg-separator`; `#EAB308` → `bg-yellow-500` (coincide con el hex exacto del tema); `#B91C1C` en «Cerrar sesión» → `text-error` (el mismo que usa el `Menu` de Vela para `variant: "danger"`; el hex exacto es rojo-500, no rojo-700, pero es el token semántico correcto, no uno inventado).
  5. **Zona segura de iOS:** `paddingTop: "env(safe-area-inset-top)"` en el `<header>`, con `min-h-14` en vez de `h-14` fijo para que el alto crezca con el inset en vez de recortar el contenido.
- `components/AvisosInicio.tsx`: el `<>` de fuera pasa a `<div className="flex flex-col gap-3">`, así que la tarjeta de aviso y la franja «Por hacer» quedan separadas 12 px en vez de pegadas (son dos hijos de un único hueco del `grid` de Inicio, que no les daba gap).
- **Punto 3, duda apuntada:** no hay en el tema un token de texto que caiga exactamente en gris-400 (`#94A3B8`) para un icono «inactivo pero no deshabilitado»; los iconos inactivos de los demás componentes de Vela (`Input`, `Dropdown`…) usan `text-tertiary` (gris-500, `#64748B`) para ese mismo papel, así que se ha seguido ese criterio en vez de inventar un token. Visualmente es un gris algo más oscuro que el de la maqueta.
- No se ha tocado `app/(panel)/layout.tsx`: el `-mx-4 -mt-4` y el `pt-4` del `main` seguían encajando con el nuevo `mb-6`, sin que hiciera falta mover nada de la cabecera fuera de `CabeceraMovil`.
- Comprobado en el Mac de Jose: `npm test` (169 tests, los de la fusión de `wip/v0`), `npm run typecheck` y `npm run build`, todo en verde. Integración completa en local (`reset-db.sh` + `arrancar.sh` + `conversaciones.ts`): **64 conversaciones, 0 mal**. No se ha podido comprobar a 390 px en un navegador real en este entorno (la animación del `Sheet`, el 85 % de ancho máximo y si «reducir movimiento» la quita): queda para la vista previa de Vercel, como en la G.2.
- PR #30 actualizado (mismo PR, nuevo commit), contra `wip/v0`, sin fusionar.

**Fase G.3 · Inicio v4 (30/11/2026, rama `plan/panel-v4-g3`, desde `wip/v0`, con los ajustes del 30/11 incluidos):**

- **Migración `supabase/migrations/012_objetivo.sql`** (la 011 la usó el plan de suministros de casa, PR #31): `ajustes.objetivo_neto_mensual numeric(10,2)`. SQL para Jose, antes de fusionar, al final de estas notas.
- **`lib/db.ts`:** `Ajustes.objetivo_neto_mensual: number | null`.
- **`lib/bot.ts`:** `/ajustes objetivo: 3000` (admite `3.000`, `3000 €`, coma decimal) y `objetivo: ninguno`; línea «Objetivo: …» en el resumen de `/ajustes` y en el texto de ayuda para cambiarlo. Primer intento con `euros()` en el resumen daba «3.000,00 € al mes» en vez de «3.000 € al mes»: se cambió a `eurosSinCentimos()` (lo detectó la integración, no la revisión manual).
- **`lib/negocio.ts`** (nuevo, con tests en `tests/negocio.test.ts`, 16 tests): `mesesCerrados`, `bolsilloMes`, `bolsillo`, `reparto100`, `facturacionParaObjetivo` y `saludNegocio`, tal cual el plan. Reutiliza `comparativaAnual` y `dependencia` de `lib/libro.ts` en vez de reimplementarlos (ya existían con los umbrales correctos, usados en Ventas). `reparto100` usa el método del resto mayor sobre los cuatro importes en euros (que suman exactamente lo facturado cuando `teQueda > 0`, así que el reparto por euros y por porcentaje coinciden); con `teQueda ≤ 0`, reparte el 100 solo entre cuota/IRPF/gastos. `diaFin` se ha exportado desde `lib/inicio.ts` para reutilizarla (antes era privada).
- **`lib/inicio.ts`:** fuera `seriesMensuales`, `MesSerie`, `salud` e `Indicador` (sin uso ya en ningún sitio: los sustituye `lib/negocio.ts`). Se quedan `cascada`, `pygTrimestre`, `clasificarAvisos`, `avisosVisibles` y `diaFin` (ahora exportada), que siguen haciendo falta. Sus tests en `tests/inicio.test.ts` se han borrado con ellos (de 185 a 180 tests en total, con los 16 nuevos de `negocio.test.ts`).
- **`components/Barras.tsx`:** borrado (sin uso: era solo para el Inicio anterior).
- **`components/SelectorPeriodo.tsx`** (nuevo): un único `Dropdown` de Vela para año y trimestre, en vez del desplegable del año (`AccionesCabecera`) y el `SegmentedControl` de trimestres (`Periodo`) por separado. El `Dropdown` de Vela enseña en el botón la `label` de la opción seleccionada (no hay una prop de texto del botón aparte): para la etiqueta propia de cada página («Año 2026 · ene–oct» en Inicio), la opción que coincide con el valor actual lleva esa etiqueta en vez de «Año 2026»; las demás opciones de la lista se ven con su etiqueta normal. Sustituye a `Periodo` y a `AccionesCabecera` en **Inicio, Ventas y Gastos**; `Periodo.tsx` y `AccionesCabecera.tsx` no se borran porque los sigue usando Impuestos (`AccionesCabecera`) y «Cómo se calcula» (los dos), que no estaban en el alcance de esta fase.
- **`lib/libro.ts`:** `cargarAniosConDatos(anioActual)` (del primer año con facturas o gastos al actual), con el mismo patrón que `cargarAniosConPresentaciones`.
- **`components/GraficoTeQueda.tsx`** (nuevo): envuelve el `BarChart` de Vela, que **sí admite** una línea de referencia (`average`) — la duda del plan no hacía falta resolverla con un componente propio —, y le añade solo la etiqueta «Objetivo X €», que Vela no pinta. La posición de la etiqueta se calcula a mano (en píxeles, no en %) a partir del `height` fijo del gráfico y de la reserva de espacio de las etiquetas de los meses (`gap-2` + `text-caption`, 24 px), para que quede justo encima de la línea.
- **`app/(panel)/page.tsx`** (Inicio): reescrita entera según la maqueta y el texto del plan (con los ajustes del 30/11: suministros de casa solo la parte del despacho en «Gastado»/«Te queda», y solo tokens de Vela). «Hola, Jose» fuera; título «Tu negocio». Tarjeta «Resultados» (Te queda limpio + barra del objetivo, Facturado/Gastado, reparto de 100 € con `StackedBar`), «Salud del negocio» (con `saludNegocio`, iconos de Lucide y los tokens `bg-badge-*`/`text-badge-*-fg` de Vela para los tres estados) y «Te queda cada mes» (`GraficoTeQueda`). Columna derecha: solo «Por hacer» (fuera «Más detalle»: ya está en la barra lateral). El margen deja de ser indicador.
- **`app/(panel)/ventas/page.tsx` y `app/(panel)/gastos/page.tsx`:** cambiado `AccionesCabecera` + `Periodo` por `SelectorPeriodo` (desktop en la cabecera, móvil justo debajo); lo que cuenta cada periodo no cambia.
- **`app/(panel)/detalle/como-se-calcula/page.tsx`:** sección nueva arriba, «Lo que te queda» (facturado, gastos, cuota, IRPF del 20 % del beneficio del periodo, con `bolsillo()`), antes de la cascada de siempre, que ahora lleva el título «Lo que ve Hacienda: rendimiento neto, la base del 130 y de la Renta». Párrafo nuevo al final explicando por qué no coinciden (amortización y 5 % no salen de la cuenta; lo pagado de verdad es el 130 más las retenciones; la Renta ajusta al final). No se ha tocado el selector de esta página (sigue con `Periodo`/`AccionesCabecera`: no estaba en el alcance de la G.3).
- **`app/(panel)/ajustes/page.tsx`** (Configuración): grupos nuevos «Tu objetivo» («Te queda al mes: X €» o «Sin objetivo») y «Tu vivienda» («X % afecta a la actividad (censo)» o «Sin declarar»).
- **Colores:** todo por tokens de Vela, como pedían los ajustes del 30/11; nada de hexadecimales nuevos. Para los iconos de «Salud del negocio» se han usado `bg-badge-destructive`/`text-badge-destructive-fg` (riesgo), `bg-badge-onhold`/`text-badge-onhold-fg` (atención), `bg-badge-tertiary`/`text-badge-tertiary-fg` (info) y `bg-badge-success`/`text-badge-success-fg` (bien): existen como tokens semánticos de Vela, no había que inventar nada.
- **Integración** (`scripts/integracion/conversaciones.ts`): los dos casos que pedía el plan, `/ajustes objetivo: 3000` y `/ajustes objetivo: ninguno`, justo después de `/ajustes vivienda: 20,15`.
- **Comprobado en el Mac de Jose:** `npm test` (180 tests), `npm run typecheck` y `npm run build`, todo en verde. Integración completa en local (`reset-db.sh` + `arrancar.sh` + `conversaciones.ts`, con la migración 012 ya incluida en el reset): **66 conversaciones, 0 mal**.
- **No se ha podido hacer** `next start` + `curl` a las rutas del panel ni la revisión visual a 1440/390 px: las páginas del panel exigen sesión (`exigirSesion`), y generar una cookie de sesión válida habría necesitado leer `PANEL_SECRET` de `.env.local`, que el propio entorno de Claude Code bloquea por ser un secreto. Jose puede hacer esa comprobación en su Mac con su sesión ya iniciada en el navegador.
- PR abierto contra `wip/v0`, sin fusionar.

### SQL para Jose, antes de fusionar

```sql
alter table ajustes add column if not exists objetivo_neto_mensual numeric(10,2);
comment on column ajustes.objetivo_neto_mensual is 'Lo que Jose quiere quedarse limpio al mes. Null = sin objetivo.';

update ajustes set objetivo_neto_mensual = 3000 where id = 1;
select objetivo_neto_mensual from ajustes;
```

**30/11/2026, revisión del PR #32 (misma rama):**

- **Fallo corregido en `bolsilloMes`** (`lib/negocio.ts`): para enero, pedía `pyg(libro.datos, "{año anterior}-12-31")` para calcular el «acumulado del mes anterior», pero `pyg` es siempre desde el 1 de enero de **ese** año: para el 31/12 del año anterior calculaba un año entero sin ninguna factura, pero con las 12 cuotas y la amortización de ese año, y daba un rendimiento muy negativo (≈ −5.600 € con los datos reales) que inflaba el IRPF de enero en ≈ 1.100 €. Ahora, si `mes` termina en `-01`, el rendimiento del mes anterior es `0` directamente (igual que hacía `seriesMensuales`, a la que no le pasaba esto porque empezaba su acumulado en `{ ingresos: 0, … }` en vez de llamar a `pyg` de un mes "cero").
- **Tests nuevos** (`tests/negocio.test.ts`, +2, de 16 a 18 en el archivo):
  - Enero con cuota por defecto y un bien amortizándose desde el año anterior: el IRPF de `bolsilloMes` es exactamente el 20 % del `rendimientoNeto` de enero (`pyg` al 31/01), no del delta con un diciembre inflado; antes del arreglo salía por encima de 1.100 €, ahora por debajo de 400 €.
  - La suma de los IRPF de los 12 meses de un año sin meses negativos es exactamente el 20 % del rendimiento del año completo (el telescopado de los acumulados tiene que cuadrar al céntimo).
- **Cifras de «Año 2026 · ene–oct»**, calculadas con `bolsillo()`/`mesesCerrados()` sobre `tests/fixtures/datos_2026.json` (las 11 facturas y 71 gastos que reproducen la hoja de la gestoría; cuota 452,93 €, afectación de vivienda 20,15 %, objetivo 3.000 €; **sin** las facturas de suministros ni los Cursor histéricos que se han ido metiendo al bot desde el 22/11, que no están en este fixture — son una aproximación, no el panel real):
  - facturado: **29.460,00 €**
  - gastos: **2.041,44 €**
  - cuota: **4.529,30 €**
  - IRPF: **4.250,20 €**
  - te queda: **18.639,06 €**, **≈ 1.863,91 € al mes**, **62 % del objetivo de 3.000 €**
  - reparto de 100 €: 63 para ti · 15 autónomo · 15 IRPF · 7 gastos
- **Comprobado en el Mac de Jose:** primer intento con el puerto 54321 (el del servidor simulado de `scripts/integracion/fakes.ts`) ocupado por una conexión saliente efímera de otra cosa en el Mac (`netstat` la enseña como `ESTABLISHED` hacia un host remoto, no un servidor escuchando): 3 tests de `tests/claude-sin-tool-choice.test.ts` (sin relación con esta fase) se saltaron y `conversaciones.ts` no pudo arrancar. No se tocó nada para esquivarlo (ni matar el proceso, que no era mío, ni cambiar el puerto fijo de `fakes.ts`). Al reintentarlo, el puerto ya estaba libre: `npm test` (**182 tests, todos en verde**), `npm run typecheck` y `npm run build`, todo en verde. Integración completa en local (`reset-db.sh` + `arrancar.sh` + `conversaciones.ts`): **66 conversaciones, 0 mal**.
- PR actualizado (mismo PR #32, nuevo commit), contra `wip/v0`, sin fusionar.

**30/11/2026, segunda revisión del PR #32 (misma rama):**

- **Error 500 en `/` corregido:** `app/(panel)/page.tsx` le pasaba `format={(v) => eurosSinCentimos(v)}` a `StackedBar` de Vela (un componente de cliente): una función no se puede serializar del servidor al cliente (React #441). **`components/RepartoCien.tsx`** nuevo (`"use client"`, mismo patrón que `GraficoTipoIva.tsx`): recibe las `parts` y le pone el `format` él mismo. Revisados `page.tsx`, `ventas/page.tsx`, `gastos/page.tsx`, `ajustes/page.tsx` y `detalle/como-se-calcula/page.tsx`: no queda ninguna otra función pasada directamente a un componente de Vela desde una página de servidor.
- **Comprobado de verdad que las páginas abren**, con `next build && next start` y un `PANEL_SECRET` inventado en la propia línea de comandos (sin leer `.env.local`):
  - Cookie de sesión firmada a mano con ese secreto, siguiendo `crearToken()`/`verificarToken()` de `lib/sesion.ts` (payload `{t:"sesion", exp}` en base64url + HMAC-SHA256 en base64url).
  - Para los datos: el Postgres de pruebas (`scripts/integracion/reset-db.sh` + `arrancar.sh`, puerto 54322/3001). Primer intento apuntando `SUPABASE_URL` directo a PostgREST (puerto 3001) dio **500** en todas las rutas (`PGRST125 Invalid path specified`): el cliente de `@supabase/supabase-js` pide siempre `/rest/v1/…`, y PostgREST puro no tiene ese prefijo. Hace falta el servidor simulado de `scripts/integracion/fakes.ts` (puerto 54321), que sí quita el `/rest/v1` antes de reenviar a PostgREST — es el mismo que usa `conversaciones.ts`. Se ha arrancado solo, con un script de dos líneas (`F.arrancar()` + `F.jwt("service_role")`), sin tocar `fakes.ts`.
  - Con eso, `curl` con la cookie a `/`, `/?anio=2026&periodo=4`, `/ventas`, `/gastos`, `/impuestos`, `/ajustes` y `/detalle/como-se-calcula`: **las siete dan 200**, sin nada en el log del servidor. `/` trae «Tu negocio» en el HTML.
- **Comprobado además:** `npm test` (182 tests), `npm run typecheck` y `npm run build`, todo en verde. Integración completa en local (`conversaciones.ts`): **66 conversaciones, 0 mal**.
- PR actualizado (mismo PR #32, nuevo commit), contra `wip/v0`, sin fusionar.

**Fase G.4 · Impuestos v4 (30/11/2026, rama `plan/panel-v4-g4`, desde `wip/v0`, con los ajustes del 30/11 incluidos):**

- **Ajuste 1 (de la G.3):** `app/(panel)/page.tsx`, la barra del objetivo. Cuando no se llega, `Meter tone="brand"` (lila) en vez de `"warning"` (naranja), y «Faltan X €» con `text-secondary font-medium` en vez de `text-alert-warning-fg`. Cuando se llega, sigue en verde (`tone="success"`, `text-alert-success-fg`), sin cambios.
- **Ajuste 2, `npm run humo` (`scripts/humo.ts`):** automatiza lo que se hizo a mano en la revisión del PR #32. Reinicia el Postgres de pruebas, arranca (o reutiliza, si ya hay uno) el PostgREST de `scripts/integracion`, levanta el servidor simulado de `fakes.ts` en el mismo proceso Node (importado, no como script aparte), hace `next build && next start` con un `PANEL_SECRET` inventado en el propio script (nunca lee `.env.local`), firma una cookie de sesión con `createHmac` siguiendo el mismo algoritmo que `lib/sesion.ts` (sin importarlo directamente, para no arrastrar `./env` y sus variables obligatorias a un script que no las necesita) y hace `fetch` a 16 rutas del panel, incluidas las que pide esta fase (`/impuestos` con sus filtros, `/impuestos/2026/4`, `/impuestos/2026/390`) y las de las fases anteriores. Falla con `exit 1` si alguna no da `200`. Documentado en `docs/PUESTA_EN_MARCHA.md`. **Se ha usado para encontrar un fallo real** antes de tocar nada de esta fase: `/impuestos?anio=todos` ya daba 500 en el código de la F (`Number("todos")` → `NaN` → fecha inválida), porque esa pantalla todavía no sabía qué hacer con «todos los años»; lo arregla esta misma fase.
- **`lib/impuestos.ts`:** `filasPresentaciones(presentaciones, librosPorAnio, hoy)` y `filtrarPresentaciones(filas, filtro)`, con 24 tests nuevos en `tests/impuestos.test.ts` (con la serie real de 2026 y el histórico completo de `saldoIvaCompensar`). `librosPorAnio` es un `Map<año, Libro>` con los libros ya cargados (normalmente solo el año en curso, y el anterior en enero): para los demás años solo se enseña lo presentado, tal cual, sin calcular nada (los años sin datos en IVAn, como pide el punto de «Los años sin datos»). `cargarPresentaciones303` (lib/libro.ts) se ha borrado: sin uso una vez que `filasPresentaciones` recibe todas las presentaciones de golpe con `cargarTodasLasPresentaciones` (nueva, en `lib/libro.ts`) y filtra el 303 para `saldoIvaCompensar` ella misma.
- **`app/(panel)/impuestos/page.tsx`:** reescrita entera. Desplegable del año fuera de la cabecera (pasa a ser un filtro más, en `components/FiltrosImpuestos.tsx`, con año/modelo/estado); dos tarjetas arriba («Pagado en {año}» y «De cada 100 €… X € al IRPF», solo en años con datos); tabla de «Presentaciones» agrupada por año con «Todos los años», o plana con un año; lista por tarjetas en móvil, agrupada por periodo; «Ver también … ›» a `?anio=todos`; «Nada con estos filtros» + «Quitar filtros»; columna derecha con «Próximo», el aviso del saldo y «Pagado cada año» (barra lila para el año en curso, con `bg-nav-active`, no un hexadecimal).
- **Sub-etiqueta del resultado:** «a ingresar» (pagado), «a compensar», «declarado» (informativa) y «calculado» (pendiente) salen de `calculado`/`estado`. **«Domiciliado»**, que lista el plan como posible, no sale nunca: no hay ningún dato en IVAn hoy que distinga una presentación domiciliada de una pagada a mano, así que no se ha inventado una condición para forzarlo; apuntado aquí en vez de improvisar.
- **Colores:** solo tokens de Vela (recordatorio del punto 3): `bg-badge-onhold`/`text-badge-onhold-fg` (pendiente y la nota del saldo), `bg-badge-success`/`text-badge-success-fg` (pagado), `bg-nav-active` (la barra del año en curso en «Pagado cada año»). Ninguna función de una página de servidor pasada a un componente de Vela: `FiltrosImpuestos.tsx` es de cliente y resuelve sus propios `onSelect` por dentro, como pedía el punto 3; revisados `ventas/page.tsx`, `gastos/page.tsx` y `ajustes/page.tsx` también, sin tocar (no tenían ninguna).
- **Comprobado con `npm run humo`** en vez de `next start` + `curl` a mano (como pedía el ajuste 2): las 16 rutas, incluidas las de esta fase (`/impuestos`, `/impuestos?anio=todos`, `/impuestos?modelo=irpf`, `/impuestos?estado=compensar`, `/impuestos?anio=2025`, `/impuestos/2026/4`, `/impuestos/2026/390`), dan **200**.
- **Comprobado además:** `npm test` (190 tests), `npm run typecheck` y `npm run build`, todo en verde. Integración completa en local (`reset-db.sh` + `arrancar.sh` + `conversaciones.ts`): **66 conversaciones, 0 mal** (comparte `lib/impuestos.ts` con el bot, sin cambios en sus herramientas).
- **No se ha podido hacer** la revisión visual a 1440 y 390 px frente a las maquetas (sin navegador en este entorno): queda para la vista previa de Vercel, como en las fases anteriores. Las cifras exactas de «Comprueba» (752,97 € del 2T, etc.) se han comprobado en los tests con la serie real, no mirando la pantalla.
- PR abierto contra `wip/v0`, sin fusionar.

**30/11/2026, revisión del PR #33 (misma rama):**

- **Impuestos, escritorio:** fuera la tarjeta lila grande de «Próximo» de arriba. Ahora «Próximo» va solo en la columna derecha, con lo que tenía la grande (fechas del plazo, 303 y 130 estimados y el botón «Preparar el {t}T»). En móvil, sin cambios: la franja de una línea, y la tarjeta grande solo si el plazo está abierto y faltan ≤ 10 días.
- **«Pagado en {año}» corregido:** contaba también el 130 (y el 303 positivo) de los trimestres **pendientes** que calcula IVAn, no solo lo presentado de verdad; con los datos reales daba 4.662,40 € en vez de 4.640,92 €. **`pagadoDelAnio(filas, anio)`** nuevo en `lib/impuestos.ts` (con 2 tests): solo filas con `calculado: false`. Con esto, «Pagado en {año}» y la barra de 2026 de «Pagado cada año» coinciden en la práctica (4.640,92 €): `pagadoDelAnio` lee de `filasPresentaciones` y `cargarPagadoPorAnio` lee la tabla `presentaciones` directamente, pero las dos solo cuentan lo presentado de verdad.
- **Cabecera de la tabla:** `pr-6` en «Resultado» (ya alineado a la derecha) y `pl-2` en «Estado», para que no queden pegadas; lo mismo en las celdas del cuerpo.
- **Inicio, Ventas y Gastos con un año sin datos en IVAn** (p. ej. llegando desde el filtro de Impuestos, `?anio=2025`):
  - **(a)** `components/PanelNav.tsx`: `enlaces()` solo lleva el `?anio` de la URL a los enlaces del menú cuando la página actual es Inicio, Ventas o Gastos (donde `anio` es el mismo filtro compartido); desde Impuestos (donde puede ser `todos` o un año sin datos) o cualquier otra página, los enlaces del menú salen limpios.
  - **(b)** Las tres páginas comprueban, con los mismos `cargarAniosConDatos` que ya cargaban para el selector, si el año pedido tiene datos; si no (y no es el año en curso), `redirect()` a la página sin parámetros (el año en curso). `components/SelectorPeriodo.tsx` lleva además un `placeholder={etiqueta}` de red de seguridad, para que el desplegable nunca enseñe el «Select an option» de Vela si `anio` no estuviera en `anios` por algún otro motivo.
- **«Te queda cada mes»:** `components/GraficoTeQueda.tsx` con `pt-6` en el contenedor, para que la etiqueta «Objetivo X €» tenga hueco por encima del gráfico cuando el objetivo queda por encima de todas las barras (antes se montaba sobre el título de la tarjeta).
- **`npm run humo`:** añadidas `/?anio=2025`, `/ventas?anio=2025` e `/impuestos?anio=2025`. Las dos primeras llevan `redirigeA` (`/` y `/ventas`): el script sigue la redirección con `fetch` (lo hace solo) y comprueba que la URL final es esa, no solo que da 200 en cualquier sitio.
- **Comprobado en el Mac de Jose:** `npm test` (192 tests, +2 de `pagadoDelAnio`), `npm run typecheck` y `npm run build`, todo en verde. `npm run humo`: **18 rutas, todas en verde** (incluidas las dos que comprueban la redirección). Integración completa en local: **66 conversaciones, 0 mal**.
- PR actualizado (mismo PR #33, nuevo commit), contra `wip/v0`, sin fusionar.

**30/11/2026, revisión visual del PR #33 (misma rama):** regla del diseño, una cifra protagonista por pantalla.

- **Una sola tarjeta «Pagado en {año}»** arriba, con `text-display`: las dos tarjetas de antes (esa y «De cada 100 €…») se funden en una. La segunda línea pasa a texto normal: «IRPF a cuenta X · IVA Y · De cada 100 € que facturas, Z € van al IRPF», y en años sin datos en IVAn se queda en «IRPF a cuenta X · IVA Y» (sin esa última parte, que necesita lo facturado). La tarjeta ya no se duplica entre móvil y escritorio: va una sola vez, antes de la rejilla de dos columnas, así que sale igual en los dos tamaños.
- **«Próximo» (columna derecha, escritorio):** `bg-nav-active` (el lila de la sección activa del menú, no uno nuevo). «4T de 2026» pasa de `text-title` a `text-body font-semibold` (título de fila, no de tarjeta); debajo, «Abre en N días · hasta el {fecha con día de la semana}» en `text-caption` (antes dos fechas con «del… al…»; ahora solo la de fin, que es la que importa). Los estimados del 303 y el 130, que iban en `text-title` como si fueran la cifra grande de la tarjeta, pasan a dos filas pequeñas (`text-body`, nombre a la izquierda e importe a la derecha). El botón, `variant="secondary"` en vez de `"primary"`.
- **«A revisar en el cierre»:** el importe (752,97 € de IVA a tu favor) pasa de `text-title` a `text-body font-semibold`, en las dos copias (la de móvil y la de la columna derecha de escritorio).
- **Móvil:** no hacía falta tocar nada más — la franja y la tarjeta grande de «Próximo» son de Vela (`NoticeStrip`/`NoticeCard`) y no llevan ninguna cifra en `text-title` ni `text-display` puesta a mano; «Pagado cada año» tampoco.
- **Comprobado en el Mac de Jose:** `npm test` (192 tests), `npm run typecheck` y `npm run build`, todo en verde. `npm run humo`: **18 rutas, todas en verde**. Integración completa en local: **66 conversaciones, 0 mal**.
- PR actualizado (mismo PR #33, nuevo commit), contra `wip/v0`, sin fusionar.
