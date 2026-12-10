-- Después de analisis-suelo.sql. No asigna valores a registros anteriores.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.evaluaciones_parcela add column if not exists tiene_evaluacion_residuos boolean;

do $migration$
declare
 definicion text; ancla text := 'analisis_suelo_12m=siguiente.analisis_suelo_12m,';
begin
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into strict definicion;
 if position('tiene_evaluacion_residuos=siguiente.tiene_evaluacion_residuos,' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla,''))<>length(ancla) then
   raise exception 'No se reconoce la actualización de la evaluación.';
  end if;
  -- jsonb_populate_record conserva valores de la fila previa si el cliente no envía el campo.
  definicion := replace(definicion,ancla,ancla||E'\n     tiene_evaluacion_residuos=siguiente.tiene_evaluacion_residuos,');
  execute definicion;
 end if;
end
$migration$;
commit;
