import type {Equivalencia,Evaluacion,Expediente,Parcela,Productor,TipoEvaluacion} from './types'
export const destinos=['destino_venta_cereza_qq','destino_procesamiento_qq','destino_consumo_hogar_qq','destino_semilla_otros_qq','destino_perdidas_qq'] as const
export const costos=['insumos','fertilizantes','control_plagas','mo_pagada','transporte','cosecha','procesamiento_secado','empaque','otros'] as const
export function cuadre(e:Evaluacion){
 const total=e.cosecha_cereza_qq
 const n=destinos.reduce((s,k)=>s+(e[k]??0),0)
 const diferencia=total===null?null:Math.round((n-total)*1000000)/1000000
 return {total,n,diferencia,completo:destinos.every(k=>e[k]!==null),balance:diferencia!==null&&Math.abs(diferencia)<=0.01}
}
export function aplicarConversion(e:Evaluacion,catalogo:Equivalencia[]){
 const {unidad_original:u,cantidad_original:c,tipo_cafe_original:t}=e
 if(u===null||c===null||t===null)return e
 const factor=e.factor_a_quintales??catalogo.find(x=>x.activo!==false&&x.tipo_cafe===t&&x.unidad_nombre===u)?.factor_a_quintales
 if(!factor||!Number.isFinite(Number(factor)))return e
 const qq=Math.round(c*factor*10000)/10000
 const k=t==='cereza'?'cosecha_cereza_qq':t==='pergamino'?'cosecha_pergamino_qq':t==='oro'?'cosecha_oro_qq':'cosecha_tostado_qq'
 return {...e,factor_a_quintales:Number(factor),...(k?{[k]:qq}:{})}
}
export function validar(x:Expediente,catalogo:Equivalencia[]):{paso:number;error:string}|null{
 const {productor:p,parcela:h,evaluacion:e}=x
 if(!p.codigo_productor.trim()||!p.nombre_completo.trim())return {paso:0,error:'Completa el código y nombre del productor.'}
 if(p.correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.correo))return {paso:0,error:'Revisa el correo electrónico.'}
 if(!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(p.codigo_productor))return {paso:0,error:'Usa un código de productor como BIO-001 (mayúsculas, números, guion o guion bajo).'}
 if(!/^[A-Z0-9][A-Z0-9_-]{1,49}$/.test(h.codigo_parcela))return {paso:1,error:'Usa un código de parcela como PAR-001.'}
 if(!h.codigo_parcela.trim()||!h.nombre_finca.trim())return {paso:1,error:'Completa el código de parcela y el nombre de la finca.'}
 if(h.altitud_m!=null&&(!Number.isFinite(h.altitud_m)||h.altitud_m< -500||h.altitud_m>9000))return {paso:1,error:'Revisa la altitud en metros sobre el nivel del mar.'}
 if(h.superficie_total_finca_ha!==null&&h.superficie_total_finca_ha<1||h.superficie_total_cafe_ha!==null&&h.superficie_total_cafe_ha<1||h.superficie_total_cafe_ha!==null&&h.superficie_total_finca_ha!==null&&h.superficie_total_cafe_ha>h.superficie_total_finca_ha)return {paso:1,error:'La superficie cafetalera debe cubrir la hectárea testigo y no superar el área de la finca.'}
 if(h.area_intervenida_ha!==1)return {paso:1,error:'Esta encuesta corresponde a exactamente 1.00 ha testigo.'}
 for(const [v,min,max] of [[h.latitud,-90,90],[h.longitud,-180,180]] as const)if(v!==null&&(!Number.isFinite(v)||v<min||v>max))return {paso:1,error:'Las coordenadas no son válidas.'}
 if((h.latitud===null)!==(h.longitud===null))return {paso:1,error:'Completa la latitud y la longitud juntas, o deja ambas vacías.'}
 const numbers=(o:object)=>Object.values(o).filter(v=>typeof v==='number') as number[]
 if([...numbers(p),...numbers({...h,latitud:null,longitud:null,altitud_m:null}),...numbers(e),...numbers(e.costos_desglose)].some(v=>!Number.isFinite(v)||v<0))return {paso:0,error:'Revisa los valores numéricos: no pueden ser negativos.'}
 if(e.estado_validacion==='observado'&&!e.nota_auditoria?.trim())return {paso:6,error:'Explica qué se debe corregir en la nota de auditoría.'}
 if(e.unidad_original!==null||e.cantidad_original!==null||e.tipo_cafe_original!==null){
  if(e.unidad_original===null||e.cantidad_original===null||e.tipo_cafe_original===null||!aplicarConversion(e,catalogo).factor_a_quintales)return {paso:4,error:'La declaración original debe indicar tipo, unidad y cantidad con una equivalencia aprobada.'}
 }
 const horas=p.tecnologia_v2?.horas;if(typeof horas==='number'&&(!Number.isFinite(horas)||horas<0||horas>24))return {paso:0,error:'Las horas de conexión deben quedar entre 0 y 24.'}
 if(e.estado_validacion!=='validado')return null
 if(!p.territorio_id)return {paso:0,error:'Selecciona un territorio del catálogo.'}
 if(!e.fecha_levantamiento)return {paso:0,error:'Indica la fecha de levantamiento.'}
 const c=cuadre(e)
 if(!c.completo||!c.balance)return {paso:4,error:'Completa los cinco destinos (0 si no aplica) y hazlos cuadrar con la cosecha propia en cereza: tolerancia máxima de 0.01 qq.'}
 if(!e.eslabon_actual)return {paso:7,error:'Selecciona el eslabón de la evaluación.'}
 return null
}
export function nuevo(productor?:Productor,parcela?:Parcela,tipo:TipoEvaluacion='inicial',evaluacion?:Evaluacion):Expediente{
 const p:Productor=productor??{id:crypto.randomUUID(),codigo_productor:'',nombre_completo:'',telefono:null,correo:null,edad:null,anios_cultivando_robusta:null,territorio_id:null,pertenece_organizacion:true,organizacion_nombre:'ACARO',dependientes_economicos:null}
 const h:Parcela=parcela??{id:crypto.randomUUID(),productor_id:p.id,codigo_parcela:'',nombre_finca:'',area_intervenida_ha:1,superficie_total_finca_ha:null,superficie_total_cafe_ha:null,latitud:null,longitud:null,distancia_hileras_m:null,distancia_plantas_m:null,plantas_0_2_anios:0,plantas_3_5_anios:0,plantas_6_10_anios:0,plantas_11_15_anios:0,plantas_mas_15_anios:0,servicios_basicos:{},eslabon_actual:null}
 const e:Evaluacion=evaluacion??{
  id:crypto.randomUUID(),parcela_id:h.id,tipo_evaluacion:tipo,estado_validacion:'borrador',revision:0,nota_auditoria:null,fecha_levantamiento:new Date().toLocaleDateString('sv-SE',{timeZone:'America/Panama'}),
  rango_sombra:null,especies_sombra:[],tipo_abono:null,detalle_abonos:{},analisis_suelo_12m:null,plagas_principales:[],enfermedades_principales:[],productos_control:[],frecuencia_aplicacion:null,destino_pulpa:null,destino_aguas_mieles:null,conservacion_finca:[],cambios_clima_3m:[],
  usa_epp:null,elementos_epp:[],capacitado_agroquimicos:null,tiene_botiquin:null,agua_potable_jornada:null,accidentes_12m:null,acceso_centro_salud:null,unidad_original:null,cantidad_original:null,tipo_cafe_original:null,cosecha_cereza_qq:null,cosecha_pergamino_qq:null,cosecha_oro_qq:null,cafe_comprado_terceros_qq:null,destino_venta_cereza_qq:null,destino_procesamiento_qq:null,destino_consumo_hogar_qq:null,destino_semilla_otros_qq:null,destino_perdidas_qq:null,
  mo_normal_familiar:null,mo_normal_contratada:null,mo_cosecha_familiar:null,mo_cosecha_contratada:null,jornales_familiares_sin_pago:null,costos_desglose:{},costo_monetario_total:null,ingresos_ventas_total:null,valor_autoconsumo_calculado:null,lleva_registros:null,acceso_credito:null,
  eslabon_actual:h.eslabon_actual,infraestructura_finca:[],registro_sanitario_minsa:null,documentos_legales:[],nombre_marca:null,numero_registro:null,canal_venta_principal:null,mercado_actual:null,traba_subir_eslabon:null,asistencia_tecnica_12m:null,instituciones_asistencia:[],capacitaciones_requeridas:[],intervenciones_biorural:[],estado_intervencion:null
 }
 return {productor:p,parcela:h,evaluacion:e,actualizarMaestro:!parcela}
}
