-- BioRobusta: aplicar en pruebas después de la migración base existente.
-- Es aditiva. No borra datos históricos ni activa la captura de salud.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
alter table public.productores add column if not exists tecnologia_v2 jsonb;
alter table public.parcelas_biorural add column if not exists altitud_m numeric(8,2);
alter table public.evaluaciones_parcela add column if not exists encuesta_v2 jsonb;
alter table public.evaluaciones_parcela add column if not exists foto_registro text;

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
    'capacidad_estado','registro_agroindustrias','registro_marca','beneficios','beneficios_otro','objetivo_fondos','observaciones'])='{}'::jsonb
  and not exists(select 1 from jsonb_each(v->'answers') e where jsonb_typeof(e.value)='object')
  and not exists(select 1 from jsonb_array_elements(v->'lots') e where jsonb_typeof(e.value) <> 'object'
   or e.value - array['id','code','route','weights'] <> '{}'::jsonb)
  and not exists(select 1 from jsonb_array_elements(v->'movements') e where jsonb_typeof(e.value) <> 'object'
   or e.value - array['id','lotId','stage','outlet','weight','destination','price'] <> '{}'::jsonb)
  and not exists(select 1 from jsonb_array_elements(v->'costs') e where jsonb_typeof(e.value) <> 'object'
   or e.value - array['id','lotId','operation','state','qq','rate'] <> '{}'::jsonb)
 end;
$$;
alter table public.evaluaciones_parcela drop constraint if exists bio_v2_formato;
alter table public.evaluaciones_parcela add constraint bio_v2_formato check (biorural_privado.valida_encuesta_v2(encuesta_v2));
alter table public.productores drop constraint if exists bio_v2_tecnologia;
alter table public.productores add constraint bio_v2_tecnologia check(tecnologia_v2 is null or
 (jsonb_typeof(tecnologia_v2)='object' and octet_length(tecnologia_v2::text)<6000 and
  tecnologia_v2 - array['dispositivos','conexion','horario','horas','reuniones','plataformas','encuestas','qr','mensajes','llamadas','videollamadas']='{}'::jsonb));
alter table public.parcelas_biorural drop constraint if exists bio_v2_altitud;
alter table public.parcelas_biorural add constraint bio_v2_altitud check(altitud_m between -500 and 9000);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('biorural-registros','biorural-registros',false,5242880,array['image/jpeg','image/png','image/webp'])
 on conflict (id) do nothing;
drop policy if exists bio_v2_cargar_foto on storage.objects;
create policy bio_v2_cargar_foto on storage.objects for insert to authenticated with check(
 bucket_id='biorural-registros' and (select biorural_privado.es_equipo())
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and cardinality(storage.foldername(name))=2);
drop policy if exists bio_v2_leer_foto on storage.objects;
create policy bio_v2_leer_foto on storage.objects for select to authenticated using(
 bucket_id='biorural-registros' and (select biorural_privado.es_equipo()));

-- Conserva la RPC existente (revisiones, auditoría, equivalencias y permisos).
-- Si la versión instalada tiene otro formato, la transacción falla sin cambios.
do $block$
declare src text; prior text; anchor text := 'estado_validacion=siguiente.estado_validacion,';
begin
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into src;
 if position('encuesta_v2=siguiente.encuesta_v2' in src)=0 then
  if position(anchor in src)=0 or position('if tiene_vorige then' in src)=0 then
   raise exception 'Versión base de guardar_evaluacion no reconocida. Revisar en pruebas.';
  end if;
  prior := src;
  src := replace(src,anchor,anchor||E'\n     encuesta_v2=siguiente.encuesta_v2,\n     foto_registro=siguiente.foto_registro,');
  anchor := '[[:space:]]+if tiene_vorige then[[:space:]]+update public[.]evaluaciones_parcela set';
  if src !~ anchor or src=prior then raise exception 'No se detectó el bloque de actualización esperado.'; end if;
  src := regexp_replace(src,anchor,$injected$
 if siguiente.foto_registro is not null and (not tiene_vorige or siguiente.foto_registro is distinct from vorige.foto_registro) then
  if split_part(siguiente.foto_registro,'/',1)<>actor::text
    or split_part(siguiente.foto_registro,'/',2)<>p_id::text
    or not exists(select from storage.objects where bucket_id='biorural-registros' and name=siguiente.foto_registro) then
   raise exception 'La foto privada no pertenece a esta sesión y evaluación.' using errcode='23514';
  end if;
 end if;
 if tiene_vorige then
   update public.evaluaciones_parcela set$injected$);
  execute src;
 end if;
end
$block$;

-- Salud aislada incluso del historial general de auditoría y de IndexedDB.
-- Solo un administrador de la base puede habilitar este módulo; queda apagado.
create table if not exists biorural_privado.config_salud_v2(
 id boolean primary key default true check(id),
 habilitada boolean not null default false,
 referencia_aviso text,
 dias_retencion integer not null default 90 check(dias_retencion between 1 and 365),
 check(not habilitada or btrim(coalesce(referencia_aviso,''))<>'')
);
insert into biorural_privado.config_salud_v2(id) values(true) on conflict do nothing;
create table if not exists biorural_privado.salud_v2(
 evaluacion_id uuid primary key references public.evaluaciones_parcela(id) on delete cascade,
 ultima_atencion text check(ultima_atencion in ('Hace un año','Hace más de un año')),
 diagnosticos text[] not null default '{}',
 consentimiento_at timestamptz not null,
 consentimiento_por uuid not null,
 referencia_aviso text not null,
 conservar_hasta timestamptz not null
);
alter table biorural_privado.config_salud_v2 enable row level security;
alter table biorural_privado.salud_v2 enable row level security;
revoke all on biorural_privado.config_salud_v2,biorural_privado.salud_v2 from public,anon,authenticated;

create or replace function public.encuesta_salud_habilitada()
returns boolean language sql stable security definer set search_path='' as $$
select auth.uid() is not null and (select biorural_privado.es_coordinador())
 and exists (select from biorural_privado.config_salud_v2 where id and habilitada and nullif(btrim(referencia_aviso),'') is not null);
$$;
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
 if p_consentimiento is distinct from true or p_diagnosticos is null or cardinality(p_diagnosticos)>3
   or not (p_diagnosticos <@ array['Diabetes','Hipertensión','Cáncer','Ninguna','Prefiere no responder']::text[])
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
revoke all on function public.encuesta_salud_habilitada(),public.guardar_salud_encuesta(uuid,text,text[],boolean) from public,anon,authenticated;
grant execute on function public.encuesta_salud_habilitada(),public.guardar_salud_encuesta(uuid,text,text[],boolean) to authenticated;
commit;
