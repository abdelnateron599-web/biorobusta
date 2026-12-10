-- Aplicar después de perfil-productor.sql y antes de publicar el formulario actualizado.
-- No reescribe registros previos. Conserva las revisiones y permisos de guardar_evaluacion.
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
    'canales_venta','canal_venta_otro','mercados_venta','eslabones_actividad','documentos_legales_otro','carne_blanco','carne_verde',
    'conciliacion_procesamiento','conciliacion_empaque','conciliacion_transporte','conciliacion_ventas','conciliacion_total_costos','conciliacion_revision'])='{}'::jsonb
  and coalesce(jsonb_typeof(v->'answers'->'carne_blanco'),'null') in ('null','boolean')
  and coalesce(jsonb_typeof(v->'answers'->'carne_verde'),'null') in ('null','boolean')
  and case jsonb_typeof(v->'answers'->'conciliacion_revision')
    when 'number' then (v->'answers'->>'conciliacion_revision')::numeric between 0 and 2147483647
      and trunc((v->'answers'->>'conciliacion_revision')::numeric)=(v->'answers'->>'conciliacion_revision')::numeric
    when 'null' then true else not ((v->'answers') ? 'conciliacion_revision') end
  and coalesce(v->'answers'->>'conciliacion_total_costos','conservar') in ('conservar','detalle')
  and not exists(select 1
    from unnest(array['conciliacion_procesamiento','conciliacion_empaque','conciliacion_transporte','conciliacion_ventas']) as campo
    where coalesce(v->'answers'->>campo,'conservar') not in ('conservar','detalle','cero'))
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

-- Las cantidades de los cálculos solo se leen cuando son números válidos.
create or replace function biorural_privado.monto_encuesta(v jsonb)
returns numeric language sql immutable set search_path='' as $$
select case when jsonb_typeof(v)='number'
 then case when v::text::numeric >= 0 and v::text::numeric < 1000000000 then v::text::numeric end end
$$;

create or replace function biorural_privado.resguardar_totales_encuesta(
 antes public.evaluaciones_parcela, siguiente public.evaluaciones_parcela)
returns public.evaluaciones_parcela
language plpgsql immutable set search_path='' as $$
declare
 respuestas jsonb; enc jsonb; costos jsonb; prev_costos jsonb;
 rubro text; camp text; modo text;
 anterior numeric; parcial numeric; resultado numeric;
 viejo_total_detalle numeric; costo_calculado numeric;
 flete numeric; peso_directo numeric; factores_completos boolean; aplica_flete boolean;
 filas integer; conocidas integer; ventas_directas integer; autorizada boolean;
begin
 -- No interfiere con las integraciones antiguas que no envían el formulario v2.
 if antes.encuesta_v2 is null and siguiente.encuesta_v2 is null then
  if antes.costo_monetario_total is not null and siguiente.costos_desglose is not distinct from antes.costos_desglose
    and siguiente.costo_monetario_total is null then
   siguiente.costo_monetario_total := antes.costo_monetario_total;
  end if;
  return siguiente;
 end if;
 enc := coalesce(siguiente.encuesta_v2, antes.encuesta_v2);
 if not biorural_privado.valida_encuesta_v2(enc) then
  raise exception 'El formato de la encuesta no es válido.' using errcode='23514';
 end if;
 respuestas := enc->'answers';
 autorizada := coalesce(biorural_privado.monto_encuesta(respuestas->'conciliacion_revision') = antes.revision,false);
 prev_costos := coalesce(antes.costos_desglose,'{}'::jsonb);
 -- Omitir un rubro no lo elimina, pero null explícito se respeta para los rubros manuales.
 costos := prev_costos || coalesce(siguiente.costos_desglose,'{}'::jsonb);
 foreach rubro in array array['procesamiento_secado','empaque','transporte','ventas'] loop
  camp := case rubro
   when 'procesamiento_secado' then 'conciliacion_procesamiento' when 'empaque' then 'conciliacion_empaque'
   when 'transporte' then 'conciliacion_transporte' else 'conciliacion_ventas' end;
  anterior := case when rubro='ventas' then antes.ingresos_ventas_total else biorural_privado.monto_encuesta(prev_costos->rubro) end;
  -- Una versión anterior del formulario no presenta una confirmación: por omisión,
  -- no puede reemplazar un monto histórico con sus nuevas filas de detalle.
  modo := coalesce(respuestas->>camp,case when anterior is null then 'detalle' else 'conservar' end);
  if rubro='ventas' then
   select count(*),count(amt),sum(amt),count(*) filter(where directa),
     sum(qq) filter(where directa),coalesce(bool_and(qq is not null) filter(where directa),false)
    into filas,conocidas,parcial,ventas_directas,peso_directo,factores_completos
   from (
    select (m->>'lotId'='directa') as directa,
     case when coalesce(m->'weight'->>'status','')='medido'
        and nullif(btrim(m->>'destination'),'') is not null
        and nullif(btrim(m->'weight'->>'unit'),'') is not null
      then round(biorural_privado.monto_encuesta(m->'weight'->'amount')*biorural_privado.monto_encuesta(m->'price'),2) end amt,
     round(biorural_privado.monto_encuesta(m->'weight'->'amount')*
      coalesce(biorural_privado.monto_encuesta(m->'weight'->'factor'),
        case when lower(btrim(m->'weight'->>'unit'))='quintal' then 1 end),6) qq
    from jsonb_array_elements(enc->'movements') m where m->>'outlet'='Venta'
   ) d;
   if coalesce(siguiente.destino_venta_cereza_qq,0)>0 and
     (ventas_directas=0 or not factores_completos or abs(peso_directo-siguiente.destino_venta_cereza_qq)>0.01) then
    conocidas := -1;
   end if;
  else
   select count(*),count(amt),sum(amt) into filas,conocidas,parcial from (
    select case when biorural_privado.monto_encuesta(c->'qq') is not null
         and exists(select 1 from jsonb_array_elements(enc->'lots') lote where lote->>'id'=c->>'lotId')
     then case when c ? 'total' then round(biorural_privado.monto_encuesta(c->'total'),2)
      else round(biorural_privado.monto_encuesta(c->'qq')*biorural_privado.monto_encuesta(c->'rate'),2) end end as amt
    from jsonb_array_elements(enc->'costs') c
    where case c->>'operation' when 'Empaque' then 'empaque' when 'Transporte final' then 'transporte'
     else 'procesamiento_secado' end = rubro
   ) d;
   aplica_flete := rubro='transporte' and (nullif(respuestas->'qq_transporte','null'::jsonb) is not null
    or nullif(respuestas->'tarifa_transporte','null'::jsonb) is not null);
   if aplica_flete then
    flete := round(biorural_privado.monto_encuesta(respuestas->'qq_transporte')*biorural_privado.monto_encuesta(respuestas->'tarifa_transporte'),2);
    filas := filas+1;
    if flete is not null then conocidas := conocidas+1; parcial := coalesce(parcial,0)+flete; end if;
   end if;
  end if;
  if anterior is not null and not autorizada then
   resultado := anterior;
   modo := 'conservar';
  elsif modo='detalle' and filas>0 and filas=conocidas then
   resultado := parcial;
  elsif modo='cero' and (rubro<>'ventas' or coalesce(siguiente.destino_venta_cereza_qq,0)<=0) and conocidas>=0 and (filas=0 or filas=conocidas and parcial=0) then
   resultado := 0;
  else
   resultado := anterior;
   modo := 'conservar';
  end if;
  if resultado is not null or respuestas ? camp then
   respuestas := jsonb_set(respuestas,array[camp],to_jsonb(modo));
  end if;
  if rubro='ventas' then siguiente.ingresos_ventas_total := resultado;
  elsif resultado is not null or costos ? rubro then
   costos := jsonb_set(costos,array[rubro],coalesce(to_jsonb(resultado),'null'::jsonb));
  end if;
 end loop;
 select sum(round(biorural_privado.monto_encuesta(value),2)) into viejo_total_detalle from jsonb_each(prev_costos);
 select sum(round(biorural_privado.monto_encuesta(value),2)) into costo_calculado from jsonb_each(costos);
 modo := respuestas->>'conciliacion_total_costos';
 if antes.costo_monetario_total is not null and
  (costo_calculado is null or modo='conservar' or
   (antes.costo_monetario_total is distinct from viejo_total_detalle and (modo is distinct from 'detalle' or not autorizada))) then
  siguiente.costo_monetario_total := antes.costo_monetario_total;
  respuestas := jsonb_set(respuestas,array['conciliacion_total_costos'],'"conservar"'::jsonb);
 else
  siguiente.costo_monetario_total := costo_calculado;
 end if;
 siguiente.costos_desglose := costos;
 siguiente.encuesta_v2 := jsonb_set(enc,array['answers'],respuestas);
 return siguiente;
end $$;

revoke execute on function biorural_privado.monto_encuesta(jsonb),
  biorural_privado.resguardar_totales_encuesta(public.evaluaciones_parcela,public.evaluaciones_parcela)
  from public, anon, authenticated;

-- Modifica solo el punto de conciliación luego de las validaciones existentes. Si
-- no encontramos exactamente la versión esperada, se revierte toda la migración.
do $migration$
declare
 definicion text; objetivo text:='(siguiente[.]costo_monetario_total := suma_costos;[[:space:]]+end if;)';
begin
 select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) into strict definicion;
 if position('biorural_privado.resguardar_totales_encuesta(vorige,siguiente)' in definicion)=0 then
  if definicion !~ objetivo then
   raise exception 'No se reconoce el bloque financiero de guardar_evaluacion; no se aplicó la migración.';
  end if;
  definicion := regexp_replace(definicion,objetivo,E'\\1\n if tiene_vorige then\n  siguiente := biorural_privado.resguardar_totales_encuesta(vorige,siguiente);\n end if;');
  execute definicion;
 end if;
end
$migration$;
commit;
