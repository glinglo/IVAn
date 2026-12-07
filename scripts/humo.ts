// Prueba de humo del panel: arranca el servidor simulado de scripts/integracion/fakes.ts sobre el
// Postgres de pruebas, compila y arranca Next con un PANEL_SECRET inventado (nunca el de
// .env.local), firma una cookie de sesión con el algoritmo de lib/sesion.ts y hace curl a todas
// las páginas del panel. Falla (exit 1) si alguna no da 200.
//
// Requiere el Postgres de pruebas ya levantado (ver scripts/integracion/reset-db.sh): este script
// reinicia su esquema y datos él mismo.
//
//   npm run humo
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { createHmac } from "node:crypto";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import * as F from "./integracion/fakes";

const RAIZ = path.resolve(import.meta.dirname, "..");
const PANEL_SECRET = "secreto-de-prueba-de-humo-nunca-el-de-env-local";
const NEXT_PUERTO = 3100;
const BASE = `http://localhost:${NEXT_PUERTO}`;

// `redirigeA`: la ruta debe acabar, tras seguir la redirección, en esa otra (p. ej. un año sin
// datos en IVAn tiene que abrir el año en curso). Sin ella, basta con que dé 200 donde esté.
const RUTAS_BASE: { ruta: string; redirigeA?: string }[] = [
  { ruta: "/" },
  { ruta: "/?anio=2026&periodo=4" },
  { ruta: "/?anio=2025", redirigeA: "/" },
  { ruta: "/ventas" },
  { ruta: "/ventas?anio=2026&periodo=3" },
  { ruta: "/ventas?anio=2025", redirigeA: "/ventas" },
  { ruta: "/gastos" },
  { ruta: "/gastos?anio=2026&periodo=4" },
  { ruta: "/impuestos" },
  { ruta: "/impuestos?anio=todos" },
  { ruta: "/impuestos?modelo=irpf" },
  { ruta: "/impuestos?estado=compensar" },
  { ruta: "/impuestos?anio=2025" },
  { ruta: "/impuestos/2026/4" },
  { ruta: "/impuestos/2026/390" },
  { ruta: "/ajustes" },
  { ruta: "/detalle/como-se-calcula" },
  { ruta: "/detalle/como-se-calcula?anio=2026&periodo=4" },
];

function firmarCookieSesion(secret: string): string {
  const exp = Date.now() + 30 * 86_400_000;
  const payload = Buffer.from(JSON.stringify({ t: "sesion", exp })).toString("base64url");
  const firma = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${firma}`;
}

function esperar(ms: number) {
  return new Promise((ok) => setTimeout(ok, ms));
}

async function esperarListo(url: string, maxMs = 60_000) {
  const limite = Date.now() + maxMs;
  while (Date.now() < limite) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      // aún no responde
    }
    await esperar(300);
  }
  throw new Error(`${url} no ha respondido en ${maxMs / 1000} s`);
}

async function main() {
  console.log("Reiniciando el Postgres de pruebas…");
  execSync(`${RAIZ}/scripts/integracion/reset-db.sh`, { stdio: "inherit" });

  let postgrestPropio = false;
  try {
    const r = await fetch("http://localhost:3001/");
    if (!r.ok && r.status !== 404) throw new Error();
  } catch {
    console.log("Arrancando PostgREST…");
    execSync(`${RAIZ}/scripts/integracion/arrancar.sh`, { stdio: "inherit" });
    postgrestPropio = true;
  }

  console.log(`Arrancando el servidor simulado en el puerto ${F.PUERTO}…`);
  const fake = await F.arrancar();

  console.log("Creando una vista de cada tipo…");
  const db = createClient(`http://localhost:${F.PUERTO}`, F.jwt("service_role"));
  // reset-db.sh fuerza a cerrarse la conexión que PostgREST tenía abierta (drop database ... with
  // force): hay que esperar a que se reconecte y recargue el esquema antes de usar la tabla nueva.
  for (let intentos = 0; ; intentos++) {
    const { error } = await db.from("vistas").select("id").limit(1);
    if (!error) break;
    if (intentos >= 40) throw new Error(`PostgREST no ve la tabla vistas tras ${intentos * 300} ms: ${error.message}`);
    await esperar(300);
  }
  const nuevaVista = async (fila: { tipo: string; anio: number; trimestre?: number; pregunta: string }) => {
    const { data, error } = await db.from("vistas").insert(fila).select("id").single();
    if (error) throw new Error(`no se pudo crear la vista ${fila.tipo}: ${error.message}`);
    return data.id as string;
  };
  const idTrimestre = await nuevaVista({ tipo: "trimestre", anio: 2026, trimestre: 3, pregunta: "¿Cómo va el 3T?" });
  const idPrevision = await nuevaVista({ tipo: "prevision", anio: 2026, pregunta: "¿Cómo va a cerrar el año?" });
  const idObjetivo = await nuevaVista({ tipo: "objetivo", anio: 2026, pregunta: "¿Qué me falta para llegar al objetivo?" });
  const RUTAS: { ruta: string; redirigeA?: string }[] = [
    ...RUTAS_BASE,
    { ruta: `/vistas/${idTrimestre}` },
    { ruta: `/vistas/${idPrevision}` },
    { ruta: `/vistas/${idObjetivo}` },
    { ruta: "/vistas/00000000-0000-0000-0000-000000000000" }, // no existe: la página la trata, no da 500
  ];

  let next: ChildProcess | null = null;
  const fallos: string[] = [];
  try {
    console.log("next build…");
    execSync("npm run build", {
      cwd: RAIZ,
      stdio: "inherit",
      env: { ...process.env, SUPABASE_URL: `http://localhost:${F.PUERTO}`, SUPABASE_SERVICE_ROLE_KEY: F.jwt("service_role") },
    });

    console.log("next start…");
    next = spawn("npx", ["next", "start", "-p", String(NEXT_PUERTO)], {
      cwd: RAIZ,
      stdio: "inherit",
      env: {
        ...process.env,
        SUPABASE_URL: `http://localhost:${F.PUERTO}`,
        SUPABASE_SERVICE_ROLE_KEY: F.jwt("service_role"),
        PANEL_SECRET,
        APP_URL: BASE,
        TELEGRAM_BOT_TOKEN: "humo",
        TELEGRAM_ALLOWED_USER_ID: "1",
        TELEGRAM_WEBHOOK_SECRET: "humo",
        CRON_SECRET: "humo",
      },
    });
    await esperarListo(BASE);

    const cookie = firmarCookieSesion(PANEL_SECRET);
    for (const { ruta, redirigeA } of RUTAS) {
      const r = await fetch(`${BASE}${ruta}`, { headers: { cookie: `ivan_sesion=${cookie}` } });
      const rutaFinal = r.url.slice(BASE.length) || "/";
      const problemas: string[] = [];
      if (r.status !== 200) problemas.push(`da ${r.status}`);
      if (redirigeA && rutaFinal !== redirigeA) problemas.push(`no redirige a ${redirigeA} (acaba en ${rutaFinal})`);
      const marca = problemas.length === 0 ? "✓" : "✗";
      console.log(`${marca} ${ruta}${redirigeA ? ` → ${rutaFinal}` : ""} → ${r.status}`);
      if (problemas.length) fallos.push(`${ruta}: ${problemas.join(", ")}`);
    }
  } finally {
    next?.kill();
    fake.close();
    if (postgrestPropio) {
      try {
        const pid = execSync(`cat "${process.env.TMPDIR ?? "/tmp"}/postgrest.pid"`).toString().trim();
        if (pid) process.kill(Number(pid));
      } catch {
        // si no se pudo parar, no es motivo para que la prueba de humo falle
      }
    }
  }

  if (fallos.length) {
    console.error(`\n${fallos.length} ruta(s) sin 200:\n${fallos.join("\n")}`);
    process.exit(1);
  }
  console.log(`\nTodas las rutas (${RUTAS.length}) dan 200.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
