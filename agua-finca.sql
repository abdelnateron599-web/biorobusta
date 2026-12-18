-- Añade disponibilidad por evaluación, sin reescribir servicios ni fuentes históricas.
begin;
set local lock_timeout='4s';
set local statement_timeout='25s';
do $migration$
declare
 definicion text;
 ancla_lista text := '''fuentes_agua'',';
 ancla_validacion text := 'and not exists(select 1 from jsonb_each(v->''answers'') e where jsonb_typeof(e.value)=''object'')';
begin
 select pg_get_functiondef('biorural_privado.valida_encuesta_v2(jsonb)'::regprocedure) into strict definicion;
 if position('disponibilidad_agua' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla_lista,''))<>length(ancla_lista)
    or length(definicion)-length(replace(definicion,ancla_validacion,''))<>length(ancla_validacion) then
    raise exception 'No se reconoce la versión de valida_encuesta_v2.';
  end if;
  definicion:=replace(definicion,ancla_lista,ancla_lista||'''disponibilidad_agua'',');
  definicion:=replace(definicion,ancla_validacion,$checks$
   and case coalesce(jsonb_typeof(v->'answers'->'disponibilidad_agua'),'null')
    when 'null' then true
    when 'string' then (v->'answers'->>'disponibilidad_agua') in ('todo_el_anio','falta_en_algun_momento')
    else false end
   $checks$||ancla_validacion);
  execute definicion;
 end if;
end $migration$;
commit;
