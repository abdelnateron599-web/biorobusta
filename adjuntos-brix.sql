-- Después de evaluacion-residuos.sql y antes de publicar el formulario.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.evaluaciones_parcela
 add column if not exists adjunto_analisis_suelo text,
 add column if not exists adjunto_evaluacion_residuos text,
 add column if not exists grados_brix numeric;
alter table public.evaluaciones_parcela drop constraint if exists bio_grados_brix_rango;
alter table public.evaluaciones_parcela add constraint bio_grados_brix_rango check (grados_brix between 0 and 100);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('biorural-analisis','biorural-analisis',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists bio_analisis_cargar on storage.objects;
create policy bio_analisis_cargar on storage.objects for insert to authenticated with check(
 bucket_id='biorural-analisis' and (select biorural_privado.es_equipo())
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and cardinality(storage.foldername(name))=3
 and (storage.foldername(name))[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
 and (storage.foldername(name))[3] in ('adjunto_analisis_suelo','adjunto_evaluacion_residuos')
 and split_part(name,'/',4) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](jpg|png|webp|pdf)$');
drop policy if exists bio_analisis_leer on storage.objects;
create policy bio_analisis_leer on storage.objects for select to authenticated using(
 bucket_id='biorural-analisis' and (select biorural_privado.es_equipo()));

create or replace function biorural_privado.validar_adjunto_analisis(ruta text, actor uuid, evaluacion uuid, campo text)
returns void language plpgsql set search_path='' as $fn$
begin
 if ruta is not null and (
  split_part(ruta,'/',1) is distinct from actor::text or
  split_part(ruta,'/',2) is distinct from evaluacion::text or
  split_part(ruta,'/',3) is distinct from campo or
  cardinality(storage.foldername(ruta))<>3 or
  not exists(select from storage.objects where bucket_id='biorural-analisis' and name=ruta)
 ) then
  raise exception 'El adjunto privado no corresponde a este análisis y evaluación.' using errcode='23514';
 end if;
end
$fn$;
revoke all on function biorural_privado.validar_adjunto_analisis(text,uuid,uuid,text) from public,anon,authenticated;

do $migration$
declare
 definicion text;
 ancla text := 'tiene_evaluacion_residuos=siguiente.tiene_evaluacion_residuos,';
 guarda text := 'if siguiente.foto_registro is not null and (not tiene_vorige or siguiente.foto_registro is distinct from vorige.foto_registro) then';
begin
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into strict definicion;
 if position('adjunto_analisis_suelo=siguiente.adjunto_analisis_suelo,' in definicion)=0 then
  if length(definicion)-length(replace(definicion,ancla,''))<>length(ancla)
    or length(definicion)-length(replace(definicion,guarda,''))<>length(guarda) then
   raise exception 'No se reconoce la versión de guardar_evaluacion.';
  end if;
  definicion := replace(definicion,ancla,ancla||$cols$
     adjunto_analisis_suelo=siguiente.adjunto_analisis_suelo,
     adjunto_evaluacion_residuos=siguiente.adjunto_evaluacion_residuos,
     grados_brix=siguiente.grados_brix,$cols$);
  definicion := replace(definicion,guarda,$checks$
 if not tiene_vorige or siguiente.adjunto_analisis_suelo is distinct from vorige.adjunto_analisis_suelo then
  perform biorural_privado.validar_adjunto_analisis(siguiente.adjunto_analisis_suelo,actor,p_id,'adjunto_analisis_suelo');
 end if;
 if not tiene_vorige or siguiente.adjunto_evaluacion_residuos is distinct from vorige.adjunto_evaluacion_residuos then
  perform biorural_privado.validar_adjunto_analisis(siguiente.adjunto_evaluacion_residuos,actor,p_id,'adjunto_evaluacion_residuos');
 end if;
 $checks$||guarda);
  execute definicion;
 end if;
end
$migration$;
commit;
