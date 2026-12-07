import { NextResponse } from "next/server";
import { haySesion } from "@/lib/auth";
import { COOKIE, SESION_DIAS, crearToken, rutaSegura, verificarToken } from "@/lib/sesion";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!verificarToken(url.searchParams.get("t"), "enlace")) {
    // El enlace (de 15 min) ha caducado, pero si ya hay una sesión de panel (30 días), se puede
    // seguir igual: así el botón de una vista sigue funcionando días después de que el bot la mande.
    if (await haySesion()) return NextResponse.redirect(new URL(rutaSegura(url.searchParams.get("ir")), url));
    return NextResponse.redirect(new URL("/sin-acceso?caducado=1", url));
  }
  const res = NextResponse.redirect(new URL(rutaSegura(url.searchParams.get("ir")), url));
  res.cookies.set(COOKIE, crearToken("sesion"), {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: SESION_DIAS * 86_400,
  });
  return res;
}
