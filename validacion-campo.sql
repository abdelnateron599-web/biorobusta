-- Aplicar después de encuesta-v2.sql. Solo amplía campos permitidos; no modifica registros.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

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
    'canales_venta','canal_venta_otro','mercados_venta','eslabones_actividad','documentos_legales_otro'])='{}'::jsonb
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

alter table public.productores drop constraint if exists bio_v2_tecnologia;
alter table public.productores add constraint bio_v2_tecnologia check(tecnologia_v2 is null or
 (jsonb_typeof(tecnologia_v2)='object' and octet_length(tecnologia_v2::text)<6000 and
  tecnologia_v2 - array['dispositivos','conexion','horario','horas','reuniones','plataformas','encuestas','qr','mensajes','llamadas','videollamadas','horario_tipo','horas_rango']='{}'::jsonb));

commit;
