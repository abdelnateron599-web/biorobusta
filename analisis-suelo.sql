-- Después de plantas-renovadas.sql. No cambia respuestas existentes.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.evaluaciones_parcela add column if not exists analisis_suelo_nunca boolean;
alter table public.evaluaciones_parcela drop constraint if exists bio_analisis_suelo_coherente;
alter table public.evaluaciones_parcela add constraint bio_analisis_suelo_coherente check
 (analisis_suelo_nunca is not true or analisis_suelo_12m is false);

do $migration$
declare
 definicion text; ancla text := 'analisis_suelo_12m=siguiente.analisis_suelo_12m,';
begin
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into strict definicion;
 if position('analisis_suelo_nunca=case when siguiente.analisis_suelo_12m is false' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla,''))<>length(ancla) then
   raise exception 'No se reconoce la actualización de análisis de suelo.';
  end if;
  -- Un cliente anterior puede cambiar Sí/No o vaciar el campo sin conocer la opción nueva.
  definicion := replace(definicion,ancla,ancla||E'\n     analisis_suelo_nunca=case when siguiente.analisis_suelo_12m is false then siguiente.analisis_suelo_nunca end,');
  execute definicion;
 end if;
end
$migration$;
commit;
