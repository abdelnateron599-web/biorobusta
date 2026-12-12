-- Aplicar después de adjuntos-brix.sql, antes de desplegar el formulario nuevo.
-- No modifica los datos anteriores ni la configuración de salud.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '25s';
alter table public.productores add column if not exists sexo_otro text;
alter table public.productores drop constraint if exists bio_sexo_otro_productor;
alter table public.productores add constraint bio_sexo_otro_productor check (
 sexo_otro is null or (sexo is not distinct from 'otra_respuesta' and char_length(sexo_otro)<=240)
);
alter table public.productores add column if not exists tipo_beneficiario text;
alter table public.productores drop constraint if exists bio_tipo_beneficiario_productor;
alter table public.productores add constraint bio_tipo_beneficiario_productor check (
 tipo_beneficiario in ('directo','indirecto')
);
-- Las respuestas históricas no se reclasifican, ni se toca la habilitación.
alter table biorural_privado.salud_v2 drop constraint if exists salud_v2_ultima_atencion_check;
alter table biorural_privado.salud_v2 add constraint salud_v2_ultima_atencion_check check (
 ultima_atencion in ('Hace un año','Hace menos de un año','Hace más de un año','si_12m','no_12m')
);
commit;
