-- Después de proteccion-totales.sql y antes del frontend. Los registros anteriores quedan sin dato.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.productores add column if not exists sexo text;
alter table public.productores drop constraint if exists bio_sexo_productor;
alter table public.productores add constraint bio_sexo_productor check
 (sexo in ('femenino','masculino','intersexual','otra_respuesta','prefiere_no_responder'));

commit;
