-- Objetivo de «Te queda» al mes, para la pantalla de Inicio v4.
alter table ajustes add column if not exists objetivo_neto_mensual numeric(10,2);
comment on column ajustes.objetivo_neto_mensual is 'Lo que Jose quiere quedarse limpio al mes. Null = sin objetivo.';
