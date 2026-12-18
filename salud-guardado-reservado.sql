-- Instalar después de registro-v3-perfil.sql. No habilita ni autoriza operadores.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';
alter table biorural_privado.config_salud_v2
 add column if not exists retencion_indefinida boolean not null default false;
create table if not exists biorural_privado.operadores_salud(
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table biorural_privado.operadores_salud enable row level security;
revoke all on biorural_privado.operadores_salud from public,anon,authenticated;

create or replace function biorural_privado.es_operador_salud()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and biorural_privado.es_equipo()
 and exists (select 1 from biorural_privado.operadores_salud where user_id=auth.uid());
$$;
revoke all on function biorural_privado.es_operador_salud() from public,anon,authenticated;

create or replace function biorural_privado.escribir_salud_reservada(p_evaluacion uuid,p_ultima_atencion text,p_diagnosticos text[],p_consentimiento boolean)
returns void language plpgsql security definer set search_path='' as $$
declare config biorural_privado.config_salud_v2;
begin
 if auth.uid() is null or not biorural_privado.es_operador_salud() then
  raise exception 'Sin permiso para el registro reservado.' using errcode='42501';
 end if;
 if p_consentimiento is false then
  if not biorural_privado.es_coordinador() then
   raise exception 'Solo Coordinación puede retirar respuestas reservadas.' using errcode='42501';
  end if;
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
 insert into biorural_privado.salud_v2 values(p_evaluacion,p_ultima_atencion,p_diagnosticos,clock_timestamp(),auth.uid(),config.referencia_aviso,case when config.retencion_indefinida then 'infinity'::timestamptz else clock_timestamp()+make_interval(days=>config.dias_retencion) end)
 on conflict(evaluacion_id) do update set ultima_atencion=excluded.ultima_atencion,
 diagnosticos=excluded.diagnosticos,consentimiento_at=excluded.consentimiento_at,consentimiento_por=excluded.consentimiento_por,
 referencia_aviso=excluded.referencia_aviso,conservar_hasta=excluded.conservar_hasta;
end $$;
revoke all on function biorural_privado.escribir_salud_reservada(uuid,text,text[],boolean) from public,anon,authenticated;

create or replace function public.aviso_salud_registro()
returns text language sql stable security definer set search_path='' as $$
 select referencia_aviso from biorural_privado.config_salud_v2
 where id and habilitada and biorural_privado.es_operador_salud()
 and nullif(btrim(referencia_aviso),'') is not null;
$$;
create or replace function public.guardar_evaluacion_con_salud(
 p_id uuid,p_revision integer,p_evaluacion jsonb,p_ultima_atencion text,p_diagnosticos text[],p_referencia_aviso text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resultado jsonb; aviso text; anterior biorural_privado.salud_v2;
begin
 aviso := public.aviso_salud_registro();
 if aviso is null or aviso is distinct from p_referencia_aviso then
  raise exception 'No se autorizó este registro de salud o cambió el aviso de privacidad.' using errcode='42501';
 end if;
 if p_ultima_atencion is not null and p_ultima_atencion not in ('si_12m','no_12m') then
  raise exception 'La respuesta de chequeo no es válida.' using errcode='23514';
 end if;
 if p_diagnosticos is null or (p_ultima_atencion is null and cardinality(p_diagnosticos)=0) then
  raise exception 'Ingresa al menos una respuesta de salud.' using errcode='23514';
 end if;
 resultado:=public.guardar_evaluacion(p_id,p_revision,p_evaluacion);
 select * into anterior from biorural_privado.salud_v2 where evaluacion_id=p_id and conservar_hasta>clock_timestamp() for update;
 perform biorural_privado.escribir_salud_reservada(p_id,coalesce(p_ultima_atencion,anterior.ultima_atencion),
   case when cardinality(p_diagnosticos)=0 then coalesce(anterior.diagnosticos,array[]::text[]) else p_diagnosticos end,true);
 return resultado;
end $$;

create or replace function public.retirar_salud_registro(p_evaluacion uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not biorural_privado.es_operador_salud() then
  raise exception 'Sin permiso para retirar las respuestas reservadas.' using errcode='42501';
 end if;
 perform biorural_privado.escribir_salud_reservada(p_evaluacion,null,array[]::text[],false);
end $$;

-- El único camino de escritura externa incorpora la lista de operadores aprobados.
revoke execute on function public.guardar_salud_encuesta(uuid,text,text[],boolean) from public,anon,authenticated;
revoke all on function public.aviso_salud_registro(),public.guardar_evaluacion_con_salud(uuid,integer,jsonb,text,text[],text),public.retirar_salud_registro(uuid) from public,anon,authenticated;
grant execute on function public.aviso_salud_registro(),public.guardar_evaluacion_con_salud(uuid,integer,jsonb,text,text[],text),public.retirar_salud_registro(uuid) to authenticated;
commit;
