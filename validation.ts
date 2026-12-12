import {errorTerritorioManual} from './territorioManual'
import {validBrix} from './analysisEvidence'
import {MAX_PLANTAS_POR_RANGO,RANGOS_SIEMBRA} from './siembras'
import type {Equivalencia,Evaluacion,Expediente,Parcela,Productor,TipoEvaluacion} from './types'
export const destinos=['destino_venta_cereza_qq','destino_procesamiento_qq','destino_consumo_hogar_qq','destino_semilla_otros_qq','destino_perdidas_qq'] as const
// El quintal del proyecto equivale a 100 lb; conservar la unidad canónica existente.
export const librasAQuintales=(lb:number|null)=>lb===null?null:Math.round(lb/100*1e6)/1e6
export const quintalesALibras=(qq:number|null)=>qq===null?null:Math.round(qq*100*1e4)/1e4
export const costos=['insumos','fertilizantes','control_plagas','mo_pagada','transporte','cosecha','procesamiento_secado','empaque','otros'] as const
export function cuadre(e:Evaluacion){
 const total=e.cosecha_cereza_qq
 const n=destinos.reduce((s,k)=>s+(e[k]??0),0)
 const diferencia=total===null?null:Math.round((n-total)*1000000)/1000000
 return {total,n,diferencia,completo:destinos.every(k=>e[k]!==null),balance:diferencia!==null&&Math.abs(diferencia)<=0.01}
}
const numberLabel=(x:number)=>new Intl.NumberFormat('es-PA',{maximumFractionDigits:4}).format(x)
export const destinosSinProceso=destinos.filter(k=>k!=='destino_procesamiento_qq')
export function cerezaDisponible(e:Evaluacion){
 if(e.cosecha_cereza_qq===null||!Number.isFinite(e.cosecha_cereza_qq)||e.cosecha_cereza_qq<0||destinosSinProceso.some(k=>e[k]===null||!Number.isFinite(e[k])||e[k]!<0))return null
 return Math.round((e.cosecha_cereza_qq-destinosSinProceso.reduce((sum,k)=>sum+e[k]!,0))*1000000)/1000000
}
export function mensajeCuadre(n:number){
 return n>0?'Asignaste '+numberLabel(n)+' qq de cereza de más. Revisa la entrada de los lotes o los otros destinos de cereza.':'Faltan '+numberLabel(-n)+' qq de cereza por asignar. Revisa los destinos o agrégalos a un lote si se procesaron.'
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
export type SurveyIssue={paso:number;error:string;field?:string}
const issue=(paso:number,field:string,error:string):SurveyIssue=>({paso,field,error})
export function validarSuperficies(h:Parcela):SurveyIssue|null{
 const finca=h.superficie_total_finca_ha,cafe=h.superficie_total_cafe_ha
 for(const [field,val,label] of [['superficie_total_finca_ha',finca,'La superficie total de la finca'],['superficie_total_cafe_ha',cafe,'La superficie total de café']] as const){
  if(val!==null&&(!Number.isFinite(val)||val<1||val>=99999.9995))
   return issue(1,field,label+' debe ser de al menos 1 ha y menor de 100 000 ha. La parcela testigo del proyecto es de 1 ha.')
 }
 if(cafe!==null&&finca!==null&&cafe>finca)return issue(1,'superficie_total_cafe_ha','La superficie de café no puede superar la superficie total de la finca.')
 return null
}
export function errorDeSuperficie(error:string,h:Parcela):SurveyIssue|null{
 if(!error.includes('parcelas_biorural'))return null
 const cafe='superficie_total_cafe_ha',finca='superficie_total_finca_ha'
 if(![cafe,finca].some(k=>error.includes(k)))return null
 const field=error.includes(cafe)?cafe:finca
 return validarSuperficies(h)??issue(1,field,'Revisa la superficie ingresada: debe cubrir la hectárea testigo y el área de café no puede superar el área de la finca.')
}
export function validarBrix(value:number|null|undefined):SurveyIssue|null{
 return validBrix(value)?null:issue(3,'grados_brix','Indica un valor entre 0 y 100 °Bx.')
}
export function validar(x:Expediente,catalogo:Equivalencia[],onlyStep?:number):SurveyIssue|null{
 const {productor:p,parcela:h,evaluacion:e}=x
 const check=(step:number)=>onlyStep===undefined||onlyStep===step
 const final=e.estado_validacion==='validado'
 const outside=(v:number|null,min:number,max:number,integer=false)=>v!==null&&(!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))
 if(check(0)){
  if(p.codigo_productor==='PRO-'||!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(p.codigo_productor))return issue(0,'codigo_productor','Indica el número después del prefijo PRO-.')
  if(!p.nombre_completo.trim()||p.nombre_completo.trim().length>220)return issue(0,'nombre_completo','Escribe el nombre completo del productor (hasta 220 caracteres).')
  if(p.telefono&&p.telefono.length>50)return issue(0,'telefono','Escribe un teléfono de hasta 50 caracteres.')
  if(p.sexo_otro&&(p.sexo!=='otra_respuesta'||p.sexo_otro.length>240))return issue(0,'sexo_otro','Revisa el detalle de Otra respuesta (hasta 240 caracteres).')
  if(p.correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.correo))return issue(0,'correo','Revisa el correo electrónico.')
  if(outside(p.edad,0,125,true))return issue(0,'edad','Indica la edad en años enteros, entre 0 y 125.')
  if(outside(p.anios_cultivando_robusta,0,p.edad??125,true))return issue(0,'anios_cultivando_robusta','Los años cultivando robusta deben ser enteros y no superar la edad del productor.')
  if(outside(p.dependientes_economicos,0,1000,true))return issue(0,'dependientes_economicos','Indica un número entero de personas entre 0 y 1 000.')
  if(p.organizacion_nombre&&p.organizacion_nombre.length>220)return issue(0,'organizacion_nombre','El nombre de la organización admite hasta 220 caracteres.')
  const horas=p.tecnologia_v2?.horas
  if(typeof horas==='number'&&outside(horas,0,24))return issue(0,'horas','Las horas de conexión deben quedar entre 0 y 24.')
  const t=p.tecnologia_v2,respondeConexion=t?.conexion==='Sí'||t?.conexion==='Intermitente'
  if(final&&respondeConexion&&t?.horario_tipo==='otro'&&!(typeof t.horario==='string'&&t.horario.trim()))return issue(0,'horario','Indica el horario si seleccionaste «Otro horario».')
  if(final&&respondeConexion&&t?.horas_rango==='otra'&&typeof horas!=='number')return issue(0,'horas','Indica el estimado de horas si seleccionaste «Otra».')
  if(p.territorio_manual){
   if(p.territorio_id)return issue(0,'territorio','Elige una sola ubicación: del catálogo o escrita en esta ficha.')
   const locationIssue=errorTerritorioManual(p.territorio_manual)
   if(locationIssue)return issue(0,locationIssue.field,locationIssue.error)
  }
  if(final&&!p.territorio_id&&!p.territorio_manual)return issue(0,'territorio','Completa la ubicación del productor.')
  if(final&&!e.fecha_levantamiento)return issue(0,'fecha_levantamiento','Indica la fecha de levantamiento.')
 }
 if(check(1)){
  if(h.codigo_parcela==='PAR-'||!/^[A-Z0-9][A-Z0-9_-]{1,49}$/.test(h.codigo_parcela))return issue(1,'codigo_parcela','Indica el número después del prefijo PAR-.')
  if(!h.nombre_finca.trim()||h.nombre_finca.trim().length>220)return issue(1,'nombre_finca','Escribe el nombre de la finca (hasta 220 caracteres).')
  const area=validarSuperficies(h);if(area)return area
  if(h.area_intervenida_ha!==1)return issue(1,'superficie_total_cafe_ha','Esta encuesta corresponde a exactamente 1.00 ha testigo.')
  if(outside(h.altitud_m??null,-500,9000))return issue(1,'altitud_m','Revisa la altitud en metros sobre el nivel del mar.')
  if(outside(h.latitud,-90,90))return issue(1,'latitud','La latitud debe estar entre −90 y 90.')
  if(outside(h.longitud,-180,180))return issue(1,'longitud','La longitud debe estar entre −180 y 180.')
  if((h.latitud===null)!==(h.longitud===null))return issue(1,h.latitud===null?'latitud':'longitud','Completa la latitud y la longitud juntas, o deja ambas vacías.')
 }
 if(check(1)){
  for(const k of ['distancia_hileras_m','distancia_plantas_m'] as const)if(outside(h[k],0.0005,100))return issue(1,k,'La distancia debe ser mayor de 0 y de hasta 100 metros.')
  for(const [sembradas,renovadas] of RANGOS_SIEMBRA)
   for(const k of [sembradas,renovadas])
    if(outside(h[k]??null,0,MAX_PLANTAS_POR_RANGO,true))return issue(1,k,'Indica un número entero de plantas entre 0 y 100 000.')
 }
 if(check(3)){const brix=validarBrix(e.grados_brix);if(brix)return brix}
 if(check(4)){
  if(e.unidad_original!==null||e.cantidad_original!==null||e.tipo_cafe_original!==null){
   if(e.unidad_original===null||e.cantidad_original===null||e.tipo_cafe_original===null||!aplicarConversion(e,catalogo).factor_a_quintales)return issue(4,'cosecha_cereza_qq','La declaración original debe indicar tipo, unidad y cantidad con una equivalencia aprobada.')
  }
  for(const k of ['mo_normal_familiar','mo_normal_contratada','mo_cosecha_familiar','mo_cosecha_contratada'] as const)if(outside(e[k],0,100000,true))return issue(4,k,'Indica un número entero de personas entre 0 y 100 000.')
  if(outside(e.jornales_familiares_sin_pago,0,999999.9949))return issue(4,'jornales_familiares_sin_pago','Indica los jornales entre 0 y menos de un millón.')
  for(const k of ['cosecha_cereza_qq',...destinos] as const)if(outside(e[k],0,999999999.999999))return issue(4,k,'Indica una cantidad válida entre 0 y menos de mil millones de quintales.')
  if(final){
   if(e.cosecha_cereza_qq===null)return issue(4,'cosecha_cereza_qq','Indica la cosecha propia de cereza en quintales o usa una unidad con equivalencia aprobada.')
   const faltante=destinos.find(k=>e[k]===null)
   if(faltante)return issue(4,faltante,'Completa este destino. Si no aplica, escribe 0.')
   if(!cuadre(e).balance)return issue(4,'destinos',mensajeCuadre(cuadre(e).diferencia??0))
  }
 }
 if(check(6)&&(outside(e.cafe_comprado_terceros_qq,0,999999999.999999)||outside(e.valor_autoconsumo_calculado,0,999999999.9949)))return issue(6,outside(e.cafe_comprado_terceros_qq,0,999999999.999999)?'cafe_comprado_terceros_qq':'valor_autoconsumo_calculado','Revisa la cantidad: debe ser un número no negativo y menor a mil millones.')
 if(check(6)&&e.estado_validacion==='observado'&&!e.nota_auditoria?.trim())return {paso:6,error:'Explica qué se debe corregir en la nota de auditoría.'}
 if(check(7)&&final&&!e.eslabon_actual)return issue(7,'eslabon_actual','Selecciona el eslabón de la evaluación.')
 const numbers=(o:object)=>Object.values(o).filter(v=>typeof v==='number') as number[]
 if(onlyStep===undefined&&[...numbers(p),...numbers({...h,latitud:null,longitud:null,altitud_m:null}),...numbers(e),...numbers(e.costos_desglose??{})].some(v=>!Number.isFinite(v)||v<0))return {paso:0,error:'Revisa los valores numéricos: no pueden ser negativos.'}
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
