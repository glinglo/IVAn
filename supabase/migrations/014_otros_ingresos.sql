-- Ingresos fuera de la actividad (dividendos, venta de acciones o de un piso, intereses) que
-- cuentan en la Renta estimada (lib/renta.ts). Sin update: hoy no hay otros ingresos en 2026.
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
