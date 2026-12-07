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
