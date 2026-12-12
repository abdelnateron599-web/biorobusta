-- Después de adjuntos-brix.sql y antes de publicar el formulario de insumos.
-- No migra ni reclasifica los productos o la frecuencia históricos.
begin;
set local lock_timeout='4s';
set local statement_timeout='25s';

do $migration$
declare
 definicion text;
 ancla_lista text := '''otros_insumos_finca'',';
 ancla_validacion text := 'and not exists(select 1 from jsonb_each(v->''answers'') e where jsonb_typeof(e.value)=''object'')';
 claves text := $claves$'insumos_frecuencia_organico','insumos_frecuencia_quimico','insumos_aplica_plagas','insumos_productos_plagas','insumos_frecuencia_plagas','insumos_aplica_enfermedades','insumos_productos_enfermedades','insumos_frecuencia_enfermedades'$claves$;
begin
 select pg_get_functiondef('biorural_privado.valida_encuesta_v2(jsonb)'::regprocedure) into strict definicion;
 if position('insumos_frecuencia_organico' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla_lista,''))<>length(ancla_lista)
    or length(definicion)-length(replace(definicion,ancla_validacion,''))<>length(ancla_validacion) then
   raise exception 'No se reconoce la versión de valida_encuesta_v2.';
  end if;
  definicion := replace(definicion,ancla_lista,claves||','||ancla_lista);
  definicion := replace(definicion,ancla_validacion,$checks$
  and not exists (
    select 1 from unnest(array['insumos_frecuencia_organico','insumos_frecuencia_quimico','insumos_frecuencia_plagas','insumos_frecuencia_enfermedades']) as k
    where (v->'answers'->>k) is not null
      and (jsonb_typeof(v->'answers'->k) <> 'string'
        or v->'answers'->>k not in ('Según monitoreo','Semanal','Quincenal','Mensual','Trimestral','Cuatrimestral','Otra','No aplica')))
  and not exists (
    select 1 from unnest(array['insumos_aplica_plagas','insumos_aplica_enfermedades']) as k
    where coalesce(jsonb_typeof(v->'answers'->k),'null') not in ('null','boolean'))
  and not exists (
    select 1 from (values
      ('insumos_aplica_plagas','insumos_productos_plagas','insumos_frecuencia_plagas'),
      ('insumos_aplica_enfermedades','insumos_productos_enfermedades','insumos_frecuencia_enfermedades')
    ) as campos(aplica,productos,frecuencia)
    where (coalesce(v->'answers'->>aplica,'') <> 'true'
      and (v->'answers'->>productos is not null or v->'answers'->>frecuencia is not null))
      or case coalesce(jsonb_typeof(v->'answers'->productos),'null')
        when 'null' then false
        when 'array' then jsonb_array_length(v->'answers'->productos)>450 or exists (
          select from jsonb_array_elements(v->'answers'->productos) as p
          where jsonb_typeof(p)<>'string' or length(btrim(p #>> '{}')) not between 1 and 900)
        else true end)
  $checks$||ancla_validacion);
  execute definicion;
 end if;

 -- Las aplicaciones anteriores que omiten las nuevas respuestas no las eliminan.
 -- Un null explícito del formulario nuevo sí borra un dato voluntariamente.
 select pg_get_functiondef('biorural_privado.resguardar_totales_encuesta(public.evaluaciones_parcela,public.evaluaciones_parcela)'::regprocedure) into strict definicion;
 if position('insumos_frecuencia_organico' in definicion)=0 then
  ancla_validacion := 'enc := coalesce(siguiente.encuesta_v2, antes.encuesta_v2);';
  if length(definicion)-length(replace(definicion,ancla_validacion,''))<>length(ancla_validacion) then
   raise exception 'No se reconoce la versión de resguardar_totales_encuesta.';
  end if;
  definicion := replace(definicion,ancla_validacion,ancla_validacion||$merge$
 if jsonb_typeof(enc->'answers')='object' and jsonb_typeof(antes.encuesta_v2->'answers')='object' then
  enc := jsonb_set(enc,array['answers'],coalesce((
   select jsonb_object_agg(p.key,p.value) from jsonb_each(antes.encuesta_v2->'answers') as p
   where p.key = any(array[$merge$||claves||$merge$]) and not ((enc->'answers') ? p.key)
  ),'{}'::jsonb) || (enc->'answers'));
 end if;
 $merge$);
  execute definicion;
 end if;
end
$migration$;
commit;
