-- Cierre del 4T de 2026: el saldo de IVA que la gestoría no arrastró en el 303 del 2T (acordado
-- por escrito el 29/11/2026) y qué hacer con el resultado a favor del último trimestre del año.
alter table ajustes add column if not exists iva_saldo_recuperado numeric(10,2);
comment on column ajustes.iva_saldo_recuperado is 'Saldo de IVA a compensar que no se arrastró en un 303 ya presentado y se aplica en el primer trimestre sin presentar (2026: 752,97 €, acordado con la gestoría el 29/11/2026).';

alter table ajustes add column if not exists iva_saldo_recuperado_anio smallint;
comment on column ajustes.iva_saldo_recuperado_anio is 'Año en que se aplica iva_saldo_recuperado (2026). Así no hace falta acordarse de borrarlo tras presentar el 4T: solo cuenta en ese año.';

alter table ajustes add column if not exists iva_ultimo_periodo text not null default 'compensar';
alter table ajustes drop constraint if exists ajustes_iva_ultimo_periodo_check;
alter table ajustes add constraint ajustes_iva_ultimo_periodo_check check (iva_ultimo_periodo in ('compensar', 'devolver'));
comment on column ajustes.iva_ultimo_periodo is 'Qué hacer con el resultado a favor del último trimestre del año sin presentar: compensar (como siempre) o devolver (pedir la devolución, art. 115 LIVA).';
