-- Suministros de la vivienda habitual (luz, agua, gas, teléfono, internet) deducidos en proporción
-- a la superficie afecta, y el periodo en que se deduce el IVA si el gasto cae en un trimestre ya
-- presentado (se deduce en el primer trimestre del año sin presentar).

alter table ajustes add column if not exists afectacion_vivienda_pct numeric(5,2);
comment on column ajustes.afectacion_vivienda_pct is '% de la vivienda afecta a la actividad, tal como está en el censo (036). Null = no trabaja en casa.';

alter table gastos drop constraint if exists gastos_uso_check;
alter table gastos add constraint gastos_uso_check check (uso in ('manutencion', 'atencion_cliente', 'vivienda'));

alter table gastos drop constraint if exists gastos_categoria_check;
alter table gastos add constraint gastos_categoria_check
  check (categoria in ('software_ia','email','publicidad','hosting_dominios','apis_datos','formacion','equipos','comidas','suministros','otros'));

alter table gastos add column if not exists periodo_iva date;
comment on column gastos.periodo_iva is 'Primer día del trimestre en que se deduce el IVA si no es el de la fecha (trimestre ya presentado). Null = el de la fecha.';
