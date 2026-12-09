begin;

-- ACARO OBC · BioRural. Apply as the Supabase migration owner, not as a browser user.
-- Browser users only need the project's publishable key and their own Auth session.
create schema if not exists biorural_privado;
revoke all on schema biorural_privado from public;
grant usage on schema biorural_privado to authenticated;

create type public.tipo_cafe_biorural as enum ('cereza','pergamino','oro','tostado');
create type public.tipo_evaluacion_biorural as enum ('inicial','final');
create type public.estado_validacion_biorural as enum ('borrador','observado','validado');
create type public.eslabon_biorural as enum (
 '1_produccion_primaria','2_postcosecha_beneficio','3_transformacion_tostado','4_comercializacion_agregacion'
);
create type public.rol_biorural as enum ('tecnico','coordinador');

create table public.proyecto_usuarios (
 user_id uuid primary key references auth.users(id) on delete cascade,
 rol public.rol_biorural not null,
 activo boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.proyecto_usuarios enable row level security;
revoke all on public.proyecto_usuarios from public, anon, authenticated;
grant select on public.proyecto_usuarios to authenticated;
create policy perfil_propio on public.proyecto_usuarios for select to authenticated using (user_id = (select auth.uid()));

create function biorural_privado.es_equipo() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (
   select from public.proyecto_usuarios u where u.user_id = (select auth.uid()) and u.activo
 );
$$;
create function biorural_privado.es_coordinador() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (
   select from public.proyecto_usuarios u where u.user_id = (select auth.uid()) and u.activo and u.rol = 'coordinador'
 );
$$;
revoke all on function biorural_privado.es_equipo(), biorural_privado.es_coordinador() from public;
grant execute on function biorural_privado.es_equipo(), biorural_privado.es_coordinador() to authenticated;

create table public.catalogos_territorio (
 id uuid primary key default gen_random_uuid(),
 distrito text not null check (char_length(btrim(distrito)) between 1 and 120),
 corregimiento text not null check (char_length(btrim(corregimiento)) between 1 and 120),
 comunidad text not null check (char_length(btrim(comunidad)) between 1 and 120),
 lugar_poblado text not null check (char_length(btrim(lugar_poblado)) between 1 and 120),
 activo boolean not null default true,
 updated_at timestamptz not null default now()
);
create unique index territorio_ruta_canonica on public.catalogos_territorio
 (lower(btrim(distrito)),lower(btrim(corregimiento)),lower(btrim(comunidad)),lower(btrim(lugar_poblado)));

create table public.catalogos_equivalencias (
 id uuid primary key default gen_random_uuid(),
 unidad_nombre text not null check (char_length(btrim(unidad_nombre)) between 1 and 80),
 tipo_cafe public.tipo_cafe_biorural not null,
 factor_a_quintales numeric(18,9) not null check (factor_a_quintales > 0 and factor_a_quintales < 1000000),
 activo boolean not null default true,
 fuente text not null default '' check (char_length(fuente) <= 600),
 updated_at timestamptz not null default now()
);
create unique index equivalencias_unidad_estado on public.catalogos_equivalencias (lower(btrim(unidad_nombre)),tipo_cafe);

create table public.productores (
 id uuid primary key default gen_random_uuid(),
 codigo_productor text not null unique check (codigo_productor ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'),
 nombre_completo text not null check (char_length(btrim(nombre_completo)) between 1 and 220),
 telefono text check (char_length(telefono) <= 50),
 correo text check (char_length(correo) <= 254),
 edad integer check (edad between 0 and 125),
 anios_cultivando_robusta integer check (anios_cultivando_robusta between 0 and 125),
 territorio_id uuid references public.catalogos_territorio(id) on delete restrict,
 pertenece_organizacion boolean,
 organizacion_nombre text default 'ACARO' check (char_length(organizacion_nombre) <= 220),
 dependientes_economicos integer check (dependientes_economicos between 0 and 1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (edad is null or anios_cultivando_robusta is null or anios_cultivando_robusta <= edad)
);
create index productores_territorio on public.productores(territorio_id);

create table public.parcelas_biorural (
 id uuid primary key default gen_random_uuid(),
 productor_id uuid not null unique references public.productores(id) on delete restrict,
 codigo_parcela text not null unique check (codigo_parcela ~ '^[A-Z0-9][A-Z0-9_-]{1,49}$'),
 nombre_finca text check (char_length(nombre_finca) <= 220),
 superficie_total_finca_ha numeric(12,3) check (superficie_total_finca_ha >= 1 and superficie_total_finca_ha < 100000),
 superficie_total_cafe_ha numeric(12,3) check (superficie_total_cafe_ha >= 1 and superficie_total_cafe_ha < 100000),
 area_intervenida_ha numeric(4,2) not null default 1.00 check (area_intervenida_ha = 1.00),
 latitud numeric(10,7) check (latitud between -90 and 90),
 longitud numeric(10,7) check (longitud between -180 and 180),
 distancia_hileras_m numeric(8,3) check (distancia_hileras_m > 0 and distancia_hileras_m <= 100),
 distancia_plantas_m numeric(8,3) check (distancia_plantas_m > 0 and distancia_plantas_m <= 100),
 plantas_0_2_anios integer check (plantas_0_2_anios between 0 and 100000),
 plantas_3_5_anios integer check (plantas_3_5_anios between 0 and 100000),
 plantas_6_10_anios integer check (plantas_6_10_anios between 0 and 100000),
 plantas_11_15_anios integer check (plantas_11_15_anios between 0 and 100000),
 plantas_mas_15_anios integer check (plantas_mas_15_anios between 0 and 100000),
 plantas_productivas_total integer generated always as (
   coalesce(plantas_3_5_anios,0)+coalesce(plantas_6_10_anios,0)+coalesce(plantas_11_15_anios,0)+coalesce(plantas_mas_15_anios,0)
 ) stored,
 servicios_basicos jsonb not null default '{}' check (jsonb_typeof(servicios_basicos) = 'object'),
 eslabon_actual public.eslabon_biorural,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check ((latitud is null) = (longitud is null)),
 check (superficie_total_finca_ha is null or superficie_total_cafe_ha is null or superficie_total_cafe_ha <= superficie_total_finca_ha)
);

create table public.evaluaciones_parcela (
 id uuid primary key,
 parcela_id uuid not null references public.parcelas_biorural(id) on delete restrict,
 tipo_evaluacion public.tipo_evaluacion_biorural not null,
 estado_validacion public.estado_validacion_biorural not null default 'borrador',
 nota_auditoria text check (char_length(nota_auditoria) <= 5000),
 fecha_levantamiento date,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 actualizado_por uuid not null references auth.users(id),
 revision integer not null default 1 check (revision > 0),
 solicitud_hash text not null,
 rango_sombra text check (rango_sombra in ('0%','1-25%','26-50%','51-75%','76-100%','no_sabe')),
 especies_sombra text[],
 tipo_abono text check (tipo_abono in ('organico','quimico','ambos','ninguno')),
 detalle_abonos jsonb check (jsonb_typeof(detalle_abonos) = 'object'),
 analisis_suelo_12m boolean,
 plagas_principales text[], enfermedades_principales text[], productos_control text[],
 frecuencia_aplicacion text, destino_pulpa text, destino_aguas_mieles text,
 conservacion_finca text[], cambios_clima_3m text[],
 usa_epp boolean, elementos_epp text[], capacitado_agroquimicos boolean, tiene_botiquin boolean,
 agua_potable_jornada boolean, accidentes_12m boolean, acceso_centro_salud boolean,
 unidad_original text check (char_length(unidad_original) <= 80),
 tipo_cafe_original public.tipo_cafe_biorural,
 cantidad_original numeric(18,6) check (cantidad_original >= 0 and cantidad_original < 1000000000),
 factor_a_quintales numeric(18,9) check (factor_a_quintales > 0 and factor_a_quintales < 1000000),
 cosecha_normalizada_qq numeric(18,6) check (cosecha_normalizada_qq >= 0 and cosecha_normalizada_qq < 1000000000),
 cosecha_cereza_qq numeric(18,6) check (cosecha_cereza_qq >= 0 and cosecha_cereza_qq < 1000000000),
 cosecha_pergamino_qq numeric(18,6) check (cosecha_pergamino_qq >= 0 and cosecha_pergamino_qq < 1000000000),
 cosecha_oro_qq numeric(18,6) check (cosecha_oro_qq >= 0 and cosecha_oro_qq < 1000000000),
 cosecha_tostado_qq numeric(18,6) check (cosecha_tostado_qq >= 0 and cosecha_tostado_qq < 1000000000),
 cafe_comprado_terceros_qq numeric(18,6) check (cafe_comprado_terceros_qq >= 0 and cafe_comprado_terceros_qq < 1000000000),
 destino_venta_cereza_qq numeric(18,6) check (destino_venta_cereza_qq >= 0 and destino_venta_cereza_qq < 1000000000),
 destino_procesamiento_qq numeric(18,6) check (destino_procesamiento_qq >= 0 and destino_procesamiento_qq < 1000000000),
 destino_consumo_hogar_qq numeric(18,6) check (destino_consumo_hogar_qq >= 0 and destino_consumo_hogar_qq < 1000000000),
 destino_semilla_otros_qq numeric(18,6) check (destino_semilla_otros_qq >= 0 and destino_semilla_otros_qq < 1000000000),
 destino_perdidas_qq numeric(18,6) check (destino_perdidas_qq >= 0 and destino_perdidas_qq < 1000000000),
 mo_normal_familiar integer check (mo_normal_familiar between 0 and 100000),
 mo_normal_contratada integer check (mo_normal_contratada between 0 and 100000),
 mo_cosecha_familiar integer check (mo_cosecha_familiar between 0 and 100000),
 mo_cosecha_contratada integer check (mo_cosecha_contratada between 0 and 100000),
 jornales_familiares_sin_pago numeric(12,2) check (jornales_familiares_sin_pago >= 0 and jornales_familiares_sin_pago < 1000000),
 costos_desglose jsonb check (jsonb_typeof(costos_desglose) = 'object'),
 costo_monetario_total numeric(16,2) check (costo_monetario_total >= 0 and costo_monetario_total < 1000000000),
 ingresos_ventas_total numeric(16,2) check (ingresos_ventas_total >= 0 and ingresos_ventas_total < 1000000000),
 valor_autoconsumo_calculado numeric(16,2) check (valor_autoconsumo_calculado >= 0 and valor_autoconsumo_calculado < 1000000000),
 lleva_registros boolean, acceso_credito boolean,
 eslabon_actual public.eslabon_biorural, infraestructura_finca text[],
 registro_sanitario_minsa text check (registro_sanitario_minsa in ('si','no','en_tramite')),
 registro_mida text check (registro_mida in ('si','no','en_tramite')),
 documentos_legales text[], nombre_marca text, numero_registro text, canal_venta_principal text,
 mercado_actual text check (mercado_actual in ('local','nacional','internacional','no_comercializa')),
 traba_subir_eslabon text, asistencia_tecnica_12m boolean, instituciones_asistencia text[],
 capacitaciones_requeridas text[], intervenciones_biorural text[], estado_intervencion text,
 unique(parcela_id,tipo_evaluacion),
 constraint orig_unidad_completa check (
   (unidad_original is null and cantidad_original is null and tipo_cafe_original is null and factor_a_quintales is null and cosecha_normalizada_qq is null)
   or (unidad_original is not null and cantidad_original is not null and tipo_cafe_original is not null and factor_a_quintales is not null and cosecha_normalizada_qq is not null)
 ),
 constraint explicacion_observada check (estado_validacion <> 'observado' or coalesce(length(btrim(nota_auditoria)),0) > 0),
 constraint cosecha_cuadrada_al_validar check (estado_validacion <> 'validado' or (
   fecha_levantamiento is not null and cosecha_cereza_qq is not null and eslabon_actual is not null
   and destino_venta_cereza_qq is not null and destino_procesamiento_qq is not null
   and destino_consumo_hogar_qq is not null and destino_semilla_otros_qq is not null and destino_perdidas_qq is not null
   and abs(cosecha_cereza_qq -
     (coalesce(destino_venta_cereza_qq,0)+coalesce(destino_procesamiento_qq,0)+coalesce(destino_consumo_hogar_qq,0)
      +coalesce(destino_semilla_otros_qq,0)+coalesce(destino_perdidas_qq,0))) <= 0.01
 ))
);
create index evaluaciones_estado_fecha on public.evaluaciones_parcela(estado_validacion,tipo_evaluacion,fecha_levantamiento);

create table public.bitacora_cadena_valor (
 id uuid primary key default gen_random_uuid(),
 parcela_id uuid not null references public.parcelas_biorural(id) on delete restrict,
 eslabon_anterior public.eslabon_biorural,
 eslabon_nuevo public.eslabon_biorural not null,
 evidencia_url text not null check (char_length(evidencia_url) between 38 and 512),
 observacion text not null check (char_length(btrim(observacion)) between 1 and 5000),
 registrado_por uuid not null default auth.uid() references auth.users(id),
 fecha_cambio timestamptz not null default now(),
 check (eslabon_anterior is distinct from eslabon_nuevo)
);
create index bitacora_parcela_fecha on public.bitacora_cadena_valor(parcela_id,fecha_cambio desc);

create table public.auditoria_evaluaciones (
 id bigint generated always as identity primary key,
 evaluacion_id uuid not null references public.evaluaciones_parcela(id) on delete restrict,
 revision integer not null,
 estado_validacion public.estado_validacion_biorural not null,
 actualizado_por uuid not null references auth.users(id),
 registrado_en timestamptz not null default now(),
 anterior jsonb,
 actual jsonb not null,
 unique(evaluacion_id,revision)
);

create function biorural_privado.sellar_edicion() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' and tg_table_name in ('productores','parcelas_biorural') then
    if new.id <> old.id or new.created_at is distinct from old.created_at then
      raise exception 'Identidad o fecha original inmutable.' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
 foreach t in array array['catalogos_territorio','catalogos_equivalencias','productores','parcelas_biorural','evaluaciones_parcela'] loop
  execute format('create trigger a_sello_actualizacion before update on public.%I for each row execute function biorural_privado.sellar_edicion()', t);
 end loop;
end;
$$;
create function biorural_privado.proteger_parcela() returns trigger
language plpgsql set search_path = '' as $$
begin
 if tg_op = 'UPDATE' and old.productor_id <> new.productor_id then
   raise exception 'La hectárea no se puede reasignar.' using errcode='23514';
 end if;
 if current_user in ('authenticated','anon') and (
   (tg_op='INSERT' and new.eslabon_actual is not null)
   or (tg_op='UPDATE' and old.eslabon_actual is distinct from new.eslabon_actual)
 ) then
   raise exception 'Registra el cambio en la bitácora.' using errcode='42501';
 end if;
 return new;
end;
$$;
create trigger b_proteger_parcela before insert or update on public.parcelas_biorural
 for each row execute function biorural_privado.proteger_parcela();

create function biorural_privado.auditar_eval() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.auditoria_evaluaciones(evaluacion_id,revision,estado_validacion,actualizado_por,anterior,actual)
 values (new.id,new.revision,new.estado_validacion,new.actualizado_por,
   case when tg_op='UPDATE' then to_jsonb(old)-'solicitud_hash' end, to_jsonb(new)-'solicitud_hash');
 if new.estado_validacion='validado' and new.eslabon_actual is not null then
  update public.parcelas_biorural p set eslabon_actual=new.eslabon_actual where p.id=new.parcela_id and p.eslabon_actual is null;
 end if;
 return new;
end;
$$;
create trigger c_auditar_eval after insert or update on public.evaluaciones_parcela
 for each row execute function biorural_privado.auditar_eval();

-- A change of eslabón is independent of the two official evaluation snapshots.
create function biorural_privado.marcar_cambio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
 actor uuid := auth.uid();
 previo public.eslabon_biorural;
begin
 if not biorural_privado.es_equipo() then raise exception 'Acceso denegado.' using errcode='42501'; end if;
 select eslabon_actual into previo from public.parcelas_biorural where id=new.parcela_id for update;
 if not found then raise exception 'Parcela inexistente.' using errcode='23503'; end if;
 if previo is not distinct from new.eslabon_nuevo then raise exception 'Selecciona un eslabón distinto.' using errcode='23514'; end if;
 if split_part(new.evidencia_url,'/',1) <> actor::text
   or not exists (select 1 from storage.objects where bucket_id='biorural-evidencias' and name=new.evidencia_url) then
   raise exception 'Adjunta una fotografía privada de esta sesión.' using errcode='23514';
 end if;
 new.eslabon_anterior := previo;
 new.registrado_por := actor;
 new.fecha_cambio := clock_timestamp();
 update public.parcelas_biorural set eslabon_actual=new.eslabon_nuevo where id=new.parcela_id;
 return new;
end;
$$;
create trigger a_bitacora_cadena before insert on public.bitacora_cadena_valor
 for each row execute function biorural_privado.marcar_cambio();

-- The sole client write path for official evaluations: stable id, optimistic revision,
-- retry-safe across reconnects. Rejected writes leave previous data and audit untouched.
create function public.guardar_evaluacion(p_id uuid, p_revision integer, p_evaluacion jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 actor uuid := auth.uid();
 vorige public.evaluaciones_parcela;
 siguiente public.evaluaciones_parcela;
 resultado public.evaluaciones_parcela;
 hash_peticion text;
 campos_privados text[] := array['id','created_at','updated_at','actualizado_por','revision','solicitud_hash',
   'factor_a_quintales','cosecha_normalizada_qq'];
 tiene_vorige boolean;
 llave text;
 monto jsonb;
 suma_costos numeric;
begin
 if actor is null or not biorural_privado.es_equipo() then
  raise exception 'Solo el equipo de BioRural puede registrar evaluaciones.' using errcode='42501';
 end if;
 if p_id is null or p_revision is null or p_revision < 0 or jsonb_typeof(p_evaluacion) is distinct from 'object'
   or octet_length(p_evaluacion::text) > 131072 then
  raise exception 'Solicitud de evaluación inválida.' using errcode='22023';
 end if;
 p_evaluacion := p_evaluacion - campos_privados;
 for llave in select jsonb_object_keys(p_evaluacion) loop
   if not exists (
     select from pg_attribute where attrelid='public.evaluaciones_parcela'::regclass and attname=llave and attnum>0 and not attisdropped
   ) then
     raise exception 'Campo no reconocido: %.',llave using errcode='22023';
   end if;
 end loop;
 hash_peticion := encode(sha256(convert_to((jsonb_build_array(p_revision,p_evaluacion))::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,95311));
 select * into vorige from public.evaluaciones_parcela where id=p_id for update;
 tiene_vorige := found;
 if tiene_vorige and vorige.revision = p_revision + 1 and vorige.solicitud_hash = hash_peticion and vorige.actualizado_por = actor then
  return to_jsonb(vorige)-'solicitud_hash';
 end if;
 if (tiene_vorige and vorige.revision <> p_revision) or (not tiene_vorige and p_revision <> 0) then
  raise exception 'La evaluación cambió; abre la versión más reciente antes de guardar.' using errcode='40001';
 end if;
 if tiene_vorige then
  siguiente := jsonb_populate_record(vorige,p_evaluacion);
  if siguiente.parcela_id is distinct from vorige.parcela_id or siguiente.tipo_evaluacion is distinct from vorige.tipo_evaluacion then
   raise exception 'No se puede cambiar la parcela ni el momento oficial de una evaluación existente.' using errcode='23514';
  end if;
 else
  siguiente := jsonb_populate_record(null::public.evaluaciones_parcela,p_evaluacion);
  siguiente.id := p_id;
  siguiente.created_at := clock_timestamp();
  siguiente.estado_validacion := coalesce(siguiente.estado_validacion,'borrador');
 end if;
 if siguiente.parcela_id is null or siguiente.tipo_evaluacion is null or siguiente.estado_validacion is null then
  raise exception 'Indica la parcela, el momento oficial y el estado de la evaluación.' using errcode='23502';
 end if;
 if siguiente.estado_validacion='validado' and not exists (
  select from public.parcelas_biorural h
  join public.productores p on p.id=h.productor_id
  where h.id=siguiente.parcela_id and p.territorio_id is not null
 ) then
  raise exception 'Selecciona el territorio del productor antes de validar.' using errcode='23514';
 end if;
 siguiente.actualizado_por := actor;
 siguiente.updated_at := clock_timestamp();
 siguiente.revision := p_revision + 1;
 siguiente.solicitud_hash := hash_peticion;

 if siguiente.unidad_original is null and siguiente.cantidad_original is null and siguiente.tipo_cafe_original is null then
  siguiente.factor_a_quintales := null;
  siguiente.cosecha_normalizada_qq := null;
 elsif siguiente.unidad_original is null or siguiente.cantidad_original is null or siguiente.tipo_cafe_original is null then
  raise exception 'Completa la cantidad, unidad y estado del café original.' using errcode='23514';
 else
  if tiene_vorige and lower(btrim(vorige.unidad_original)) = lower(btrim(siguiente.unidad_original))
    and vorige.tipo_cafe_original = siguiente.tipo_cafe_original and vorige.factor_a_quintales is not null then
   siguiente.factor_a_quintales := vorige.factor_a_quintales;
  else
   select e.factor_a_quintales
   into siguiente.factor_a_quintales
   from public.catalogos_equivalencias e
   where lower(btrim(e.unidad_nombre)) = lower(btrim(siguiente.unidad_original)) and e.tipo_cafe = siguiente.tipo_cafe_original and e.activo;
   if not found then raise exception 'No existe una equivalencia activa para esa unidad y estado del café.' using errcode='23514'; end if;
  end if;
  siguiente.cosecha_normalizada_qq := round(siguiente.cantidad_original*siguiente.factor_a_quintales,6);
  case siguiente.tipo_cafe_original
   when 'cereza' then siguiente.cosecha_cereza_qq := siguiente.cosecha_normalizada_qq;
   when 'pergamino' then siguiente.cosecha_pergamino_qq := siguiente.cosecha_normalizada_qq;
   when 'oro' then siguiente.cosecha_oro_qq := siguiente.cosecha_normalizada_qq;
   when 'tostado' then siguiente.cosecha_tostado_qq := siguiente.cosecha_normalizada_qq;
  end case;
 end if;
 if siguiente.costos_desglose is not null then
  if jsonb_typeof(siguiente.costos_desglose) <> 'object' then
    raise exception 'El desglose de costos debe ser un objeto.' using errcode='23514';
  end if;
  for llave, monto in select key,value from jsonb_each(siguiente.costos_desglose) loop
   if llave <> all(array['insumos','fertilizantes','control_plagas','mo_pagada','transporte','cosecha','procesamiento_secado','empaque','otros']) then
    raise exception 'Rubro de costo no reconocido: %.',llave using errcode='23514';
   end if;
   if monto = 'null'::jsonb then continue; end if;
   if jsonb_typeof(monto) <> 'number' then
    raise exception 'Cada costo informado debe ser numérico.' using errcode='23514';
   end if;
   if monto::text::numeric < 0 or monto::text::numeric >= 1000000000 then
    raise exception 'Cada costo informado debe ser no negativo y de un valor válido.' using errcode='23514';
   end if;
   suma_costos := coalesce(suma_costos,0) + round(monto::text::numeric,2);
  end loop;
  siguiente.costo_monetario_total := suma_costos;
 end if;
 if tiene_vorige then
   update public.evaluaciones_parcela set
     estado_validacion=siguiente.estado_validacion,
     nota_auditoria=siguiente.nota_auditoria,
     fecha_levantamiento=siguiente.fecha_levantamiento,
     actualizado_por=siguiente.actualizado_por,
     revision=siguiente.revision,
     solicitud_hash=siguiente.solicitud_hash,
     rango_sombra=siguiente.rango_sombra,
     especies_sombra=siguiente.especies_sombra,
     tipo_abono=siguiente.tipo_abono,
     detalle_abonos=siguiente.detalle_abonos,
     analisis_suelo_12m=siguiente.analisis_suelo_12m,
     plagas_principales=siguiente.plagas_principales,
     enfermedades_principales=siguiente.enfermedades_principales,
     productos_control=siguiente.productos_control,
     frecuencia_aplicacion=siguiente.frecuencia_aplicacion,
     destino_pulpa=siguiente.destino_pulpa,
     destino_aguas_mieles=siguiente.destino_aguas_mieles,
     conservacion_finca=siguiente.conservacion_finca,
     cambios_clima_3m=siguiente.cambios_clima_3m,
     usa_epp=siguiente.usa_epp,
     elementos_epp=siguiente.elementos_epp,
     capacitado_agroquimicos=siguiente.capacitado_agroquimicos,
     tiene_botiquin=siguiente.tiene_botiquin,
     agua_potable_jornada=siguiente.agua_potable_jornada,
     accidentes_12m=siguiente.accidentes_12m,
     acceso_centro_salud=siguiente.acceso_centro_salud,
     unidad_original=siguiente.unidad_original,
     tipo_cafe_original=siguiente.tipo_cafe_original,
     cantidad_original=siguiente.cantidad_original,
     factor_a_quintales=siguiente.factor_a_quintales,
     cosecha_normalizada_qq=siguiente.cosecha_normalizada_qq,
     cosecha_cereza_qq=siguiente.cosecha_cereza_qq,
     cosecha_pergamino_qq=siguiente.cosecha_pergamino_qq,
     cosecha_oro_qq=siguiente.cosecha_oro_qq,
     cosecha_tostado_qq=siguiente.cosecha_tostado_qq,
     cafe_comprado_terceros_qq=siguiente.cafe_comprado_terceros_qq,
     destino_venta_cereza_qq=siguiente.destino_venta_cereza_qq,
     destino_procesamiento_qq=siguiente.destino_procesamiento_qq,
     destino_consumo_hogar_qq=siguiente.destino_consumo_hogar_qq,
     destino_semilla_otros_qq=siguiente.destino_semilla_otros_qq,
     destino_perdidas_qq=siguiente.destino_perdidas_qq,
     mo_normal_familiar=siguiente.mo_normal_familiar,
     mo_normal_contratada=siguiente.mo_normal_contratada,
     mo_cosecha_familiar=siguiente.mo_cosecha_familiar,
     mo_cosecha_contratada=siguiente.mo_cosecha_contratada,
     jornales_familiares_sin_pago=siguiente.jornales_familiares_sin_pago,
     costos_desglose=siguiente.costos_desglose,
     costo_monetario_total=siguiente.costo_monetario_total,
     ingresos_ventas_total=siguiente.ingresos_ventas_total,
     valor_autoconsumo_calculado=siguiente.valor_autoconsumo_calculado,
     lleva_registros=siguiente.lleva_registros,
     acceso_credito=siguiente.acceso_credito,
     eslabon_actual=siguiente.eslabon_actual,
     infraestructura_finca=siguiente.infraestructura_finca,
     registro_sanitario_minsa=siguiente.registro_sanitario_minsa,
     registro_mida=siguiente.registro_mida,
     documentos_legales=siguiente.documentos_legales,
     nombre_marca=siguiente.nombre_marca,
     numero_registro=siguiente.numero_registro,
     canal_venta_principal=siguiente.canal_venta_principal,
     mercado_actual=siguiente.mercado_actual,
     traba_subir_eslabon=siguiente.traba_subir_eslabon,
     asistencia_tecnica_12m=siguiente.asistencia_tecnica_12m,
     instituciones_asistencia=siguiente.instituciones_asistencia,
     capacitaciones_requeridas=siguiente.capacitaciones_requeridas,
     intervenciones_biorural=siguiente.intervenciones_biorural,
     estado_intervencion=siguiente.estado_intervencion
   where id=p_id returning * into resultado;
 else
   insert into public.evaluaciones_parcela select (siguiente).* returning * into resultado;
 end if;
 return to_jsonb(resultado)-'solicitud_hash';
end;
$$;
revoke all on function public.guardar_evaluacion(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.guardar_evaluacion(uuid,integer,jsonb) to authenticated;

-- Harden PostgREST defaults: no browser DELETE, no direct evaluation or audit mutation,
-- and no public access to base tables (even if schema defaults later change).
do $$
declare t text;
begin
 foreach t in array array['catalogos_territorio','catalogos_equivalencias','productores','parcelas_biorural',
   'evaluaciones_parcela','bitacora_cadena_valor','auditoria_evaluaciones'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy lectura_equipo on public.%I for select to authenticated using ((select biorural_privado.es_equipo()))',t);
 end loop;
 foreach t in array array['productores','parcelas_biorural'] loop
  execute format('grant insert, update on public.%I to authenticated',t);
  execute format('create policy alta_equipo on public.%I for insert to authenticated with check ((select biorural_privado.es_equipo()))',t);
  execute format('create policy edicion_equipo on public.%I for update to authenticated using ((select biorural_privado.es_equipo())) with check ((select biorural_privado.es_equipo()))',t);
 end loop;
 foreach t in array array['catalogos_territorio','catalogos_equivalencias'] loop
  execute format('grant insert, update on public.%I to authenticated',t);
  execute format('create policy alta_coordinacion on public.%I for insert to authenticated with check ((select biorural_privado.es_coordinador()))',t);
  execute format('create policy edicion_coordinacion on public.%I for update to authenticated using ((select biorural_privado.es_coordinador())) with check ((select biorural_privado.es_coordinador()))',t);
 end loop;
end;
$$;
grant insert on public.bitacora_cadena_valor to authenticated;
create policy alta_bitacora on public.bitacora_cadena_valor for insert to authenticated
 with check ((select biorural_privado.es_equipo()) and registrado_por=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('biorural-evidencias','biorural-evidencias',false,10485760,array['image/jpeg','image/png','image/webp'])
 on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy biorural_guardar_evidencia on storage.objects for insert to authenticated
 with check (bucket_id='biorural-evidencias' and (select biorural_privado.es_equipo())
   and split_part(name,'/',1)=(select auth.uid())::text
   and name ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
create policy biorural_leer_evidencia on storage.objects for select to authenticated
 using (bucket_id='biorural-evidencias' and (select biorural_privado.es_equipo()));

-- The only safe universal seed is identity in the declared coffee state. Do not
-- invent a weight per can, bag or bucket; ACARO must add locally measured factors.
insert into public.catalogos_equivalencias(unidad_nombre,tipo_cafe,factor_a_quintales,fuente)
select 'Quintal', t, 1, 'Identidad: la unidad original ya está en quintales del mismo estado de café.'
from unnest(enum_range(null::public.tipo_cafe_biorural)) as t;

-- Publish only the most recent validated official snapshot per unique test parcel.
-- Conservative suppression: metrics require 5 distinct parcels with inputs;
-- if a cohort partition contains ANY cell below 5, withhold that entire partition
-- rather than revealing suppressed cells by subtraction from global coverage.
create view biorural_privado.estadisticas_publicas as
with ultimas as (
 select distinct on (e.parcela_id) e.parcela_id,e.cosecha_cereza_qq,e.usa_epp
 from public.evaluaciones_parcela e
 where e.estado_validacion='validado'
 order by e.parcela_id,e.fecha_levantamiento desc,e.tipo_evaluacion desc,e.updated_at desc
), base as (
 select e.*,case p.eslabon_actual
   when '1_produccion_primaria' then 'Producción primaria'
   when '2_postcosecha_beneficio' then 'Postcosecha y beneficio'
   when '3_transformacion_tostado' then 'Transformación'
   when '4_comercializacion_agregacion' then 'Comercialización directa'
   else 'Sin clasificar' end cadena,
   coalesce(t.distrito,'Sin distrito') distrito
 from ultimas e join public.parcelas_biorural p on p.id=e.parcela_id
 join public.productores pr on pr.id=p.productor_id
 left join public.catalogos_territorio t on t.id=pr.territorio_id
), cadenas as (select cadena label,count(*) total from base group by cadena),
   distritos as (select distrito label,count(*) total from base group by distrito)
select
 case when count(*)=0 or count(*)>=5 then count(*) end cobertura,
 case when count(cosecha_cereza_qq)>=5 then round(avg(cosecha_cereza_qq),1) end productividad,
 case when count(usa_epp)>=5
       and count(*) filter (where usa_epp) not between 1 and 4
       and count(*) filter (where usa_epp is false) not between 1 and 4
      then round(100.0*count(*) filter (where usa_epp)/nullif(count(usa_epp),0),0) end epp,
 (select case when min(total)<5 then '[]'::jsonb else coalesce(jsonb_agg(to_jsonb(c) order by label),'[]'::jsonb) end from cadenas c) cadenas,
 (select case when min(total)<5 then '[]'::jsonb else coalesce(jsonb_agg(to_jsonb(d) order by label),'[]'::jsonb) end from distritos d) distritos
from base;
revoke all on biorural_privado.estadisticas_publicas from public, anon, authenticated;

create function public.resumen_publico() returns jsonb
language sql stable security definer set search_path = '' as $$
 select to_jsonb(v) from biorural_privado.estadisticas_publicas v;
$$;
revoke all on function public.resumen_publico() from public, anon, authenticated;
grant execute on function public.resumen_publico() to anon, authenticated;
revoke all on function biorural_privado.sellar_edicion(), biorural_privado.proteger_parcela(),
 biorural_privado.auditar_eval(), biorural_privado.marcar_cambio() from public, anon, authenticated;

-- Subscribe to authenticated changes. The publication exists on standard Supabase.
do $$
begin
 if exists (select 1 from pg_publication where pubname='supabase_realtime') then
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='bitacora_cadena_valor') then
   alter publication supabase_realtime add table public.bitacora_cadena_valor;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='evaluaciones_parcela') then
   alter publication supabase_realtime add table public.evaluaciones_parcela;
  end if;
 end if;
end;
$$;

commit;
