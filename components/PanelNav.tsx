"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SidebarNav, SidebarNavItem, SidebarNavUser, Badge, Button, Sheet } from "@glinglo/vela-ds";
import { House, TrendingUp, Receipt, Landmark, Send, Download, Menu as MenuIcon } from "lucide-react";
import { menuCuenta } from "./menuCuenta";

const BOT_URL = "https://t.me/Ivanelgestorbot";

function enlaces(path: string, sp: URLSearchParams) {
  // El ?anio solo se lleva de una sección a otra cuando viene de Inicio, Ventas o Gastos, que
  // comparten el mismo filtro de año. Desde Impuestos puede ser "todos" o un año sin datos en
  // IVAn, y no debe colarse en el resto del menú.
  const comparteAnio = path === "/" || path.startsWith("/ventas") || path.startsWith("/gastos");
  const anio = comparteAnio ? sp.get("anio") : null;
  const q = (base: string) => (anio && base !== "/" ? `${base}?anio=${anio}` : anio ? `/?anio=${anio}` : base);
  return [
    { href: q("/"), label: "Inicio", icon: House, activo: path === "/" },
    { href: q("/ventas"), label: "Ventas", icon: TrendingUp, activo: path.startsWith("/ventas") },
    { href: q("/gastos"), label: "Gastos", icon: Receipt, activo: path.startsWith("/gastos") },
    { href: q("/impuestos"), label: "Impuestos", icon: Landmark, activo: path.startsWith("/impuestos") },
  ];
}

export function CabeceraMovil({ trimestreAviso, nombre }: { trimestreAviso?: string; nombre?: string }) {
  const path = usePathname();
  const sp = useSearchParams();
  const items = enlaces(path, sp);
  const anio = sp.get("anio") ?? String(new Date().getFullYear());
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    setAbierto(false);
  }, [path]);

  return (
    <header
      className="lg:hidden sticky top-0 z-30 -mx-4 -mt-4 mb-6 flex min-h-14 items-center justify-between border-b border-separator bg-white px-4"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <span style={{ fontWeight: 500, fontSize: 18 }}>IVAn</span>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <a
          href={BOT_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Abrir el bot"
          className="flex items-center justify-center rounded-control bg-nav-active text-nav-item-active"
          style={{ width: 44, height: 44 }}
        >
          <Send size={20} />
        </a>
        <button
          type="button"
          aria-label={trimestreAviso ? "Abrir el menú (hay un aviso en Impuestos)" : "Abrir el menú"}
          onClick={() => setAbierto(true)}
          className="relative flex items-center justify-center rounded-control border-0 bg-transparent p-0 text-secondary"
          style={{ width: 44, height: 44 }}
        >
          <MenuIcon size={22} />
          {trimestreAviso && (
            <span
              aria-hidden="true"
              className="absolute top-[9px] right-[9px] h-1.5 w-1.5 rounded-full bg-accent"
            />
          )}
        </button>
      </div>

      <Sheet open={abierto} title="IVAn" onClose={() => setAbierto(false)} side="right" size="sm" closeLabel="Cerrar el menú">
        <div style={{ display: "flex", flexDirection: "column", gap: 12, minHeight: "100%" }}>
          <Button variant="primary" href={BOT_URL} target="_blank" startIcon={<Send size={18} />}>
            Abrir el bot
          </Button>

          <nav aria-label="Secciones" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {items.map((i) => (
              <a
                key={i.href}
                href={i.href}
                aria-current={i.activo ? "page" : undefined}
                className={`flex items-center gap-3 rounded-control px-3 font-medium ${
                  i.activo ? "bg-nav-active text-nav-item-active" : "text-secondary"
                }`}
                style={{ minHeight: 44 }}
              >
                <i.icon size={20} className={i.activo ? "text-nav-item-active" : "text-tertiary"} />
                <span style={{ flex: 1 }}>{i.label}</span>
                {i.label === "Impuestos" && trimestreAviso && <Badge type="onhold">{trimestreAviso}T</Badge>}
              </a>
            ))}
          </nav>

          <div className="h-px bg-separator" />

          <a href={`/api/exportar?anio=${anio}`} className="flex items-center gap-3 rounded-control px-3 font-medium text-secondary" style={{ minHeight: 44 }}>
            <Download size={20} className="text-tertiary" />
            Excel {anio}
          </a>

          <div className="mt-auto flex flex-col gap-0.5 border-t border-separator pt-3">
            {nombre && (
              <div className="flex items-center gap-3 px-3 py-2 pb-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-nav-active text-sm font-medium text-nav-item-active">
                  {nombre.charAt(0).toUpperCase()}
                </span>
                <span style={{ fontWeight: 600 }}>{nombre}</span>
              </div>
            )}
            {menuCuenta.map((item) =>
              item.href ? (
                <a key={item.label} href={item.href} className="flex items-center gap-3 rounded-control px-3 font-medium text-secondary" style={{ minHeight: 44 }}>
                  {item.icon}
                  {item.label}
                </a>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onSelect}
                  className={`flex items-center gap-3 rounded-control border-0 bg-transparent px-3 text-left font-medium ${
                    item.variant === "danger" ? "text-error" : "text-secondary"
                  }`}
                  style={{ minHeight: 44 }}
                >
                  {item.icon}
                  {item.label}
                </button>
              )
            )}
          </div>
        </div>
      </Sheet>
    </header>
  );
}

export function NavEscritorio({
  trimestreAviso,
  barraContraida,
}: {
  trimestreAviso?: string;
  barraContraida: boolean;
}) {
  const path = usePathname();
  const sp = useSearchParams();
  const items = enlaces(path, sp);
  const anio = sp.get("anio") ?? String(new Date().getFullYear());

  function onCollapsedChange(collapsed: boolean) {
    document.cookie = `ivan_barra=${collapsed ? "contraida" : "expandida"}; max-age=${60 * 60 * 24 * 365}; path=/; SameSite=Lax`;
  }

  return (
    <SidebarNav
      logo={<span style={{ fontWeight: 500, fontSize: 18 }}>IVAn</span>}
      logoCollapsed={<span style={{ fontWeight: 500, fontSize: 18 }}>I</span>}
      collapsible
      defaultCollapsed={barraContraida}
      onCollapsedChange={onCollapsedChange}
      aria-label="Secciones"
      action={{ label: "Abrir el bot", icon: <Send size={16} />, href: BOT_URL, target: "_blank" }}
      footer={
        <>
          <SidebarNavItem icon={<Download size={16} />} href={`/api/exportar?anio=${anio}`}>
            Excel {anio}
          </SidebarNavItem>
          <SidebarNavUser name="Jose" initials="J" menu={menuCuenta} />
        </>
      }
    >
      {items.map((i) => (
        <SidebarNavItem
          key={i.href}
          icon={<i.icon size={16} />}
          active={i.activo}
          href={i.href}
          badge={i.label === "Impuestos" && trimestreAviso ? <Badge type="onhold">{trimestreAviso}T</Badge> : undefined}
        >
          {i.label}
        </SidebarNavItem>
      ))}
    </SidebarNav>
  );
}
