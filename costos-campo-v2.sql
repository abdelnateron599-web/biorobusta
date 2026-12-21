-- Aplicar después de agua-finca.sql y antes de publicar el formulario actualizado.
-- No reescribe respuestas históricas ni modifica permisos de los registros.
begin;
set local lock_timeout='4s';
set local statement_timeout='25s';

do $migration$
declare
 definicion text;
 claves_numericas text := $keys$'jornales_regular_dias_persona','jornales_regular_tarifa','jornales_cosecha_personas_dia','jornales_cosecha_dias_persona','jornales_cosecha_tarifa_dia','jornales_cosecha_latas','jornales_cosecha_tarifa_lata','transporte_cosecha_km','transporte_cosecha_costo'$keys$;
 claves text := claves_numericas||$keys$,'jornales_cosecha_modalidad','reuso_aguas_mieles','credito_detalle'$keys$;
 ancla_lista text := '''qq_transporte'',';
 ancla_validacion text := 'and not exists(select 1 from jsonb_each(v->''answers'') e where jsonb_typeof(e.value)=''object'')';
 ancla_enc text := 'enc := coalesce(siguiente.encuesta_v2, antes.encuesta_v2);';
 ancla_flete text := $existing$   aplica_flete := rubro='transporte' and (nullif(respuestas->'qq_transporte','null'::jsonb) is not null
    or nullif(respuestas->'tarifa_transporte','null'::jsonb) is not null);
   if aplica_flete then
    flete := round(biorural_privado.monto_encuesta(respuestas->'qq_transporte')*biorural_privado.monto_encuesta(respuestas->'tarifa_transporte'),2);
$existing$;
 ancla_rpc text := 'if tiene_vorige then[[:space:]]+siguiente := biorural_privado[.]resguardar_totales_encuesta[(]vorige,siguiente[)];';
begin
 select pg_get_functiondef('biorural_privado.valida_encuesta_v2(jsonb)'::regprocedure) into strict definicion;
 if position('transporte_cosecha_km' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla_lista,''))<>length(ancla_lista)
    or length(definicion)-length(replace(definicion,ancla_validacion,''))<>length(ancla_validacion) then
   raise exception 'No se reconoce la versión de valida_encuesta_v2.';
  end if;
  definicion:=replace(definicion,ancla_lista,claves||','||ancla_lista);
  definicion:=replace(definicion,ancla_validacion,$checks$
   and not exists (
    select from unnest(array[$checks$||claves_numericas||$checks$]) as campo
    where coalesce(jsonb_typeof(v->'answers'->campo),'null') <> 'null'
      and biorural_privado.monto_encuesta(v->'answers'->campo) is null)
   and coalesce(v->'answers'->>'jornales_cosecha_modalidad','dia') in ('dia','lata','mixto')
   and not exists (
    select from unnest(array['reuso_aguas_mieles','credito_detalle']) as campo
    where coalesce(jsonb_typeof(v->'answers'->campo),'null') <> 'null'
     and (jsonb_typeof(v->'answers'->campo)<>'string'
       or char_length(v->'answers'->>campo)>500
       or (v->'answers'->>campo) !~ '[^[:space:]]'))
   and not (
    coalesce(biorural_privado.monto_encuesta(v->'answers'->'transporte_cosecha_km')=0,false)
    and coalesce(biorural_privado.monto_encuesta(v->'answers'->'transporte_cosecha_costo')>0,false))
   $checks$||ancla_validacion);
  execute definicion;
 end if;

 select pg_get_functiondef('biorural_privado.resguardar_totales_encuesta(public.evaluaciones_parcela,public.evaluaciones_parcela)'::regprocedure) into strict definicion;
 if position('transporte_cosecha_km' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla_enc,''))<>length(ancla_enc)
    or length(definicion)-length(replace(definicion,ancla_flete,''))<>length(ancla_flete) then
   raise exception 'No se reconoce la versión de resguardar_totales_encuesta.';
  end if;
  -- Si un cliente anterior omite una de las respuestas, conserva el dato. Null explícito sí se respeta.
  definicion:=replace(definicion,ancla_enc,ancla_enc||$merge$
 if jsonb_typeof(enc->'answers')='object' and jsonb_typeof(antes.encuesta_v2->'answers')='object' then
  enc := jsonb_set(enc,array['answers'],coalesce((
   select jsonb_object_agg(p.key,p.value) from jsonb_each(antes.encuesta_v2->'answers') as p
   where p.key = any(array[$merge$||claves||$merge$,'qq_transporte','tarifa_transporte']) and not ((enc->'answers') ? p.key)
  ),'{}'::jsonb) || (enc->'answers'));
 end if;
 $merge$);
  definicion:=replace(definicion,ancla_flete,$freight$   aplica_flete := false;
   flete := null;
   if rubro='transporte' then
    if (respuestas->>'transporte_cosecha_km') is not null or (respuestas->>'transporte_cosecha_costo') is not null then
     -- La distancia se usa para B/./km; aquí solo se suma lo pagado en ese mismo traslado.
     -- Si falta un dato, no se concilia ese rubro ni se vuelve al sistema anterior.
     aplica_flete := true;
     if biorural_privado.monto_encuesta(respuestas->'transporte_cosecha_km') is not null then
      flete := round(biorural_privado.monto_encuesta(respuestas->'transporte_cosecha_costo'),2);
     end if;
    elsif nullif(respuestas->'qq_transporte','null'::jsonb) is not null
       or nullif(respuestas->'tarifa_transporte','null'::jsonb) is not null then
     aplica_flete := true;
     flete := round(biorural_privado.monto_encuesta(respuestas->'qq_transporte')*biorural_privado.monto_encuesta(respuestas->'tarifa_transporte'),2);
    end if;
   end if;
   if aplica_flete then
$freight$);
  execute definicion;
 end if;

 -- Solo la nueva forma de capturar distancias activa la conciliación en una inserción.
 -- En registros sin esos campos permanece intacto el comportamiento histórico.
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into strict definicion;
 if position('transporte_cosecha_km' in definicion)=0 then
  if regexp_count(definicion,ancla_rpc)<>1 then
   raise exception 'No se reconoce la conciliación de guardar_evaluacion.';
  end if;
  definicion:=regexp_replace(definicion,ancla_rpc,$rpc$if tiene_vorige
  or siguiente.encuesta_v2->'answers'->>'transporte_cosecha_km' is not null
  or siguiente.encuesta_v2->'answers'->>'transporte_cosecha_costo' is not null then
  siguiente := biorural_privado.resguardar_totales_encuesta(vorige,siguiente);$rpc$);
  execute definicion;
 end if;
end $migration$;

commit;
