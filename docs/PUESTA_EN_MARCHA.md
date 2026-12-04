# Puesta en marcha de IVAn

Unos 45 minutos. Todo en plan gratis. Las claves se guardan en `.env.local` (tu ordenador) y en Vercel; nunca en el repo.

## 1. Telegram

1. En Telegram, abre **@BotFather** → `/newbot` → nombre `IVAn` → usuario, p. ej. `IvanGestorBot`. Copia el **token** → `TELEGRAM_BOT_TOKEN`.
2. Abre **@userinfobot** y copia tu **ID** numérico → `TELEGRAM_ALLOWED_USER_ID`. El bot ignora a cualquier otra persona.
3. Genera dos cadenas aleatorias largas para `TELEGRAM_WEBHOOK_SECRET` y `PANEL_SECRET`:
   ```
   openssl rand -hex 32
   ```
   y otra más para `CRON_SECRET`.

## 2. Supabase (base de datos y archivos)

1. supabase.com → New project. **Región: Frankfurt (eu-central-1)** o París, para que los datos se queden en la UE. Guarda la contraseña de la base de datos en tu gestor de contraseñas. Deja la **Data API activada** (esquema `public`) y la casilla de permisos automáticos para tablas nuevas **desmarcada**: los permisos los da la migración 005, y solo a `service_role` (ver más abajo por qué).
2. **SQL Editor**, ejecuta en este orden (copiar y pegar cada archivo):
   1. `supabase/migrations/001_init.sql`
   2. `supabase/migrations/002_storage.sql`
   3. `supabase/migrations/003_paralelo.sql`
   4. `supabase/migrations/004_desglose_iva.sql`
   5. `supabase/migrations/005_permisos.sql`
   6. Las migraciones 006 a 011 (en orden: `006_categoria_gastos.sql`, `007_ingresos_historicos.sql`, `008_casillas_presentadas.sql`, `009_subvencion_bienes.sql`, `010_titulares.sql`, `011_suministros_casa.sql`).
   7. Tu `supabase/seed/ajustes.local.sql`: copia `ajustes.ejemplo.sql` con ese nombre y pon tu NIF, dirección, email e IBAN. Ya trae el modo paralelo hasta el 1/1/2027 y el alta del titular (la 010 crea la tabla `titulares`). No se sube al repo.
   8. `supabase/seed/datos_2026.sql`
3. Comprueba: `select count(*) from facturas;` → 11 · `select count(*), sum(base) from gastos;` → 71 · 2041.44.
4. Comprueba los permisos (los proyectos de Supabase creados desde el 30/05/2026 no dan acceso a las tablas por defecto; la 005 es la que lo arregla):
   ```sql
   select has_table_privilege('service_role', 'public.gastos', 'insert');      -- true
   select has_table_privilege('anon', 'public.gastos', 'select');              -- false
   select has_function_privilege('service_role', 'public.emitir_factura(uuid)', 'execute'); -- true
   select has_function_privilege('anon', 'public.emitir_factura(uuid)', 'execute');         -- false
   ```
5. **Project Settings → API**: copia la URL del proyecto → `SUPABASE_URL` y la clave secreta (`service_role` o `sb_secret_…`) → `SUPABASE_SERVICE_ROLE_KEY`. Esa clave da acceso total: solo en `.env.local` y Vercel.

Supabase pausa los proyectos gratis tras 7 días sin actividad; el aviso diario de IVAn lee la base de datos y lo mantiene despierto.

## 3. Claves de IA

- **Anthropic**: console.anthropic.com → API keys → `ANTHROPIC_API_KEY`. Pon un límite de gasto mensual bajo (p. ej. 10 $).
- **OpenAI** (solo para notas de voz): platform.openai.com → API keys → `OPENAI_API_KEY`. También con límite de gasto.

## 4. Vercel

1. vercel.com → Add New → Project → importa `glinglo/IVAn`. Rama de producción: la que tenga el código (hoy `wip/v0`; cuando se fusione, `main`).
2. **Settings → Environment Variables**: todas las de `.env.example` con sus valores. `APP_URL` = la URL que te da Vercel (`https://….vercel.app`).
3. Despliega. El aviso diario ya va en `vercel.json` (09:00-10:00 hora de Madrid). La región de las funciones es `fra1` (Frankfurt, al lado de Supabase), también en `vercel.json`; se ve en Settings → Functions.

## 5. Conectar el bot

En tu ordenador, con `.env.local` relleno (con `APP_URL` ya con la URL de Vercel, no `localhost`):

```
npm install
npm run set-webhook
```

Debe mostrar la URL `…/api/telegram` y `pending_update_count: 0`.

## 6. Primera prueba (sin gastar números de factura)

1. `/start` → te contesta.
2. «¿Cómo va el trimestre?» → 4T: IVA 0 €, IRPF 277,03 € (con los datos de 2026 cargados).
3. `/panel` → abre el enlace en el móvil; las cifras deben ser las de la hoja.
4. Manda la foto de un gasto real → revisa el borrador → ✅.
5. Manda la foto de un ticket de restaurante → deben salir los tres botones (si es de prueba, pulsa 🏠 Era personal). Revisa que el borrador enseñe el IVA por tipo («IVA 21 % sobre …»).
6. «Factura a Zapflow 3.060 de noviembre» → mira el borrador (saldrá «⛔ Modo paralelo…») y **pulsa ❌ Cancelar**.
7. `/ajustes` → debe decir «Modo paralelo: hasta el 01/01/2027».
8. `/copia` → te llega `IVAn-copia-AAAA-MM-DD.json.gz`.

## 7. Noviembre y diciembre: paralelo con Selfconta

- Las facturas se hacen en **Selfconta**, como siempre. IVAn no deja emitir hasta el 1/1/2027 (lo bloquean el bot y la base de datos).
- Cuando la tengas, **mándale el PDF de Selfconta al bot**. Ve que el emisor eres tú y te enseña «📥 Factura tuya hecha fuera de IVAn · 00337» → **✅ Registrar**. Queda en tu libro con su número y con el PDF original.
- Solo deja registrar la siguiente de la serie (00337, luego 00338). Si te saltas una, te avisa.
- Los gastos, a los dos sitios: a Selfconta como siempre y al bot.
- Cada lunes (o el primer día que toque) te llega la copia de seguridad. Guárdala en el chat; no hace falta abrirla.
- **En enero**, cuando dejes Selfconta: `/ajustes emitir_desde: ninguno`. La siguiente que emita IVAn será la 00339. Si para entonces no has registrado la 00338, IVAn no lo sabrá: regístrala antes.

## Restaurar una copia

Proyecto de Supabase nuevo → ejecuta solo las migraciones (001 a 005; sin los seeds) → pon su URL y clave en `.env.local` →

```
npx tsx --env-file=.env.local scripts/restaurar.ts IVAn-copia-2026-11-23.json.gz
```

Los PDF de las facturas de IVAn se regeneran al pedirlos; los originales de gastos y de Selfconta están en el chat.

## Pruebas en local

```
npm test                                         # reglas fiscales y cálculo
scripts/integracion/reset-db.sh                  # Postgres local en :54322
POSTGREST_BIN=… scripts/integracion/arrancar.sh  # PostgREST en :3001
npx tsx scripts/integracion/conversaciones.ts    # conversaciones simuladas (bot + Telegram + Claude)
```

La restauración de la copia puede tardar unos 20 s: borra la base y espera a que PostgREST se reconecte solo.

### Prueba de humo del panel

`npm run humo` (`scripts/humo.ts`) comprueba que las páginas del panel abren de verdad, sin un
navegador: reinicia el Postgres de pruebas, arranca el servidor simulado de
`scripts/integracion/fakes.ts` (hace de Supabase delante de PostgREST), compila y arranca Next con
un `PANEL_SECRET` inventado en la propia línea de comandos —**nunca** el de `.env.local`— y firma
una cookie de sesión con el algoritmo de `lib/sesion.ts`. Con esa cookie, hace `curl` a todas las
páginas del panel y falla (exit 1) si alguna no da `200`. Si ya hay un PostgREST corriendo en el
:3001, lo reutiliza; si no, lo arranca él mismo (necesita `POSTGREST_BIN` si el binario no está en
el `PATH`) y lo para al terminar.

Añadir una ruta nueva a la lista (`RUTAS`, en `scripts/humo.ts`) al añadir una página al panel.
