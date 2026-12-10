-- Después de validacion-campo.sql. No activa la captura clínica ni reescribe respuestas.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.productores add column if not exists nivel_estudios text;
alter table public.productores drop constraint if exists bio_nivel_estudios;
alter table public.productores add constraint bio_nivel_estudios check
 (nivel_estudios in ('sin_estudios','primaria','premedia','secundaria','universitario','maestria','doctorado'));

create or replace function biorural_privado.valida_encuesta_v2(v jsonb)
returns boolean language sql immutable set search_path='' as $$
select case when v is null then true
 when jsonb_typeof(v)<>'object' or octet_length(v::text)>110000 then false
 when (v - array['answers','lots','movements','costs']) <> '{}'::jsonb then false
 when jsonb_typeof(v->'answers') is distinct from 'object'
   or jsonb_typeof(v->'lots') is distinct from 'array'
   or jsonb_typeof(v->'movements') is distinct from 'array'
   or jsonb_typeof(v->'costs') is distinct from 'array' then false
 else jsonb_array_length(v->'lots')<=40
  and jsonb_array_length(v->'movements')<=100
  and jsonb_array_length(v->'costs')<=100
  and ((v->'answers')-array['cereza_cantidad','cereza_unidad','clima_ultimo_anio','fuentes_agua','proteccion_agua',
    'qq_transporte','tarifa_transporte','metodo_secado','dias_secado_natural','dias_secado_despulpado','capacidad_secado_qq',
    'capacidad_estado','registro_agroindustrias','registro_marca','beneficios','beneficios_otro','objetivo_fondos','observaciones','otros_insumos_finca','otros_insumos_detalle',
    'canales_venta','canal_venta_otro','mercados_venta','eslabones_actividad','documentos_legales_otro','carne_blanco','carne_verde'])='{}'::jsonb
  and coalesce(jsonb_typeof(v->'answers'->'carne_blanco'),'null') in ('null','boolean')
  and coalesce(jsonb_typeof(v->'answers'->'carne_verde'),'null') in ('null','boolean')
  and not exists(select 1 from jsonb_each(v->'answers') e where jsonb_typeof(e.value)='object')
  and not exists(select 1 from jsonb_array_elements(v->'lots') e where jsonb_typeof(e.value) <> 'object'
   or e.value - array['id','code','route','weights'] <> '{}'::jsonb)
  and not exists(select 1 from jsonb_array_elements(v->'movements') e where jsonb_typeof(e.value) <> 'object'
   or e.value - array['id','lotId','stage','outlet','weight','destination','price'] <> '{}'::jsonb)
  and not exists(select 1 from jsonb_array_elements(v->'costs') e where jsonb_typeof(e.value) <> 'object'
   or e.value - array['id','lotId','operation','state','qq','rate','total'] <> '{}'::jsonb
   or (e.value ? 'total' and jsonb_typeof(e.value->'total') not in ('null','number')))
 end;
$$;

-- La opción histórica se conserva tal cual: no se convierte a un intervalo distinto.
alter table biorural_privado.salud_v2 drop constraint if exists salud_v2_ultima_atencion_check;
alter table biorural_privado.salud_v2 add constraint salud_v2_ultima_atencion_check check
 (ultima_atencion in ('Hace un año','Hace menos de un año','Hace más de un año'));

create or replace function public.guardar_salud_encuesta(p_evaluacion uuid,p_ultima_atencion text,p_diagnosticos text[],p_consentimiento boolean)
returns void language plpgsql security definer set search_path='' as $$
declare config biorural_privado.config_salud_v2;
begin
 if auth.uid() is null or not biorural_privado.es_coordinador() then
  raise exception 'Sin permiso para el registro reservado.' using errcode='42501';
 end if;
 if p_consentimiento is false then
  delete from biorural_privado.salud_v2 where evaluacion_id=p_evaluacion;
  return;
 end if;
 select * into config from biorural_privado.config_salud_v2 where id;
 if not coalesce(config.habilitada,false) or nullif(btrim(config.referencia_aviso),'') is null then
  raise exception 'La captura reservada está deshabilitada.' using errcode='42501';
 end if;
 if p_consentimiento is distinct from true or p_diagnosticos is null or cardinality(p_diagnosticos)>4
   or array_position(p_diagnosticos,null) is not null
   or cardinality(p_diagnosticos) <> (select count(distinct x) from unnest(p_diagnosticos) as t(x))
   or not (p_diagnosticos <@ array['Diabetes','Hipertensión','Cáncer','Otros','Ninguna','Prefiere no responder']::text[])
   or (cardinality(p_diagnosticos)>1 and p_diagnosticos && array['Ninguna','Prefiere no responder']::text[])
   or (p_ultima_atencion is null and cardinality(p_diagnosticos)=0)
   or not exists(select 1 from public.evaluaciones_parcela where id=p_evaluacion) then
  raise exception 'Registro reservado inválido.' using errcode='23514';
 end if;
 insert into biorural_privado.salud_v2 values(p_evaluacion,p_ultima_atencion,p_diagnosticos,clock_timestamp(),auth.uid(),config.referencia_aviso,clock_timestamp()+make_interval(days=>config.dias_retencion))
 on conflict(evaluacion_id) do update set ultima_atencion=excluded.ultima_atencion,
 diagnosticos=excluded.diagnosticos,consentimiento_at=excluded.consentimiento_at,consentimiento_por=excluded.consentimiento_por,
 referencia_aviso=excluded.referencia_aviso,conservar_hasta=excluded.conservar_hasta;
end $$;

commit;
