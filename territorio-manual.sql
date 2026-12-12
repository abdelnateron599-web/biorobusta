-- Aplicar después de adjuntos-brix.sql y antes de desplegar el formulario.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';

alter table public.productores add column if not exists territorio_manual jsonb;

-- The existing producer RLS remains in charge. This field is never published at
-- community or populated-place level and never writes a shared catalog row.
alter table public.productores drop constraint if exists bio_territorio_manual_formato;
alter table public.productores add constraint bio_territorio_manual_formato check (
 territorio_manual is null or coalesce(case
  when territorio_id is not null or jsonb_typeof(territorio_manual)<>'object' then false
  else territorio_manual-array['distrito','corregimiento','comunidad','lugar_poblado']='{}'::jsonb
   and jsonb_typeof(territorio_manual->'distrito')='string'
   and jsonb_typeof(territorio_manual->'corregimiento')='string'
   and jsonb_typeof(territorio_manual->'comunidad')='string'
   and char_length(territorio_manual->>'distrito') between 1 and 120
   and char_length(territorio_manual->>'corregimiento') between 1 and 120
   and (territorio_manual->>'distrito') ~ '[^[:space:]]'
   and (territorio_manual->>'corregimiento') ~ '[^[:space:]]'
   and char_length(territorio_manual->>'comunidad') between 1 and 120
   and (territorio_manual->>'comunidad') ~ '[^[:space:]]'
   and (
    territorio_manual->>'lugar_poblado' is null or
    (jsonb_typeof(territorio_manual->'lugar_poblado')='string'
      and char_length(territorio_manual->>'lugar_poblado') between 1 and 120
      and (territorio_manual->>'lugar_poblado') ~ '[^[:space:]]')
   )
 end,false)
);
drop trigger if exists bio_territorio_manual_padre on public.productores;

do $migration$
declare
 definicion text;
 antes text := 'p.territorio_id is not null';
 despues text := '(p.territorio_id is not null or p.territorio_manual is not null)';
 consulta text;
 antes_vista text := 'COALESCE(t.distrito, ''Sin distrito''::text)';
 despues_vista text := 'COALESCE(t.distrito, (select max(ct.distrito) from public.catalogos_territorio ct where ct.activo and ct.distrito = (pr.territorio_manual ->> ''distrito''::text)), ''Sin distrito''::text)';
begin
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into strict definicion;
 if position(despues in definicion)=0 then
  if length(definicion)-length(replace(definicion,antes,''))<>length(antes) then
   raise exception 'No se reconoce la validación territorial de guardar_evaluacion.';
  end if;
  execute replace(definicion,antes,despues);
 end if;
 -- Retain the view's existing suppression/structure and expose only canonical district.
 select pg_get_viewdef('biorural_privado.estadisticas_publicas'::regclass) into strict consulta;
 if position('pr.territorio_manual' in consulta)=0 then
  if length(consulta)-length(replace(consulta,antes_vista,''))<>length(antes_vista) then
   raise exception 'No se reconoce la agregación distrital de estadisticas_publicas.';
  end if;
  execute 'create or replace view biorural_privado.estadisticas_publicas as '||replace(consulta,antes_vista,despues_vista);
 end if;
end $migration$;
commit;
