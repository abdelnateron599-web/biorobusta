-- Después de sexo-productor.sql y antes del frontend. No reclasifica plantas existentes.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.parcelas_biorural
 add column if not exists renovadas_0_2_anios integer check (renovadas_0_2_anios between 0 and 100000),
 add column if not exists renovadas_3_5_anios integer check (renovadas_3_5_anios between 0 and 100000),
 add column if not exists renovadas_6_10_anios integer check (renovadas_6_10_anios between 0 and 100000),
 add column if not exists renovadas_11_15_anios integer check (renovadas_11_15_anios between 0 and 100000),
 add column if not exists renovadas_mas_15_anios integer check (renovadas_mas_15_anios between 0 and 100000);

commit;
