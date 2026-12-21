import type {Answer} from './surveyV2'

type Answers=Record<string,Answer>
export const campoNumber=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<1e9
export const campoMoney=(...factors:unknown[]):number|null=>{
 if(!factors.every(campoNumber))return null
 const result=factors.reduce<number>((p,n)=>p*(n as number),1)
 return campoNumber(result)?Math.round(result*100)/100:null
}
export function harvestTransport(a:Answers){
 const km=a.transporte_cosecha_km,cost=a.transporte_cosecha_costo
 const active=km!=null||cost!=null
 const valid=campoNumber(km)&&campoNumber(cost)&&(km>0||cost===0)
 return {active,km:valid?km:null,cost:valid?campoMoney(cost):null,rate:valid&&km>0?cost/km:null}
}
export function harvestLabor(a:Answers, workers:number|null){
 const method=a.jornales_cosecha_modalidad
 const day=method==='dia'||method==='mixto'?campoMoney(method==='mixto'?a.jornales_cosecha_personas_dia:workers,a.jornales_cosecha_dias_persona,a.jornales_cosecha_tarifa_dia):null
 const lata=method==='lata'||method==='mixto'?campoMoney(a.jornales_cosecha_latas,a.jornales_cosecha_tarifa_lata):null
 return {day,lata,total:method==='mixto'?(day===null||lata===null?null:campoMoney(day+lata)):day??lata}
}

export const reusesHoneyWater=(value:string|null)=>value==='Reutilización'||value==='Tratamiento y reutilización'

export function validateFieldCosts(a:Answers,e:{mo_normal_contratada:number|null;mo_cosecha_contratada:number|null;acceso_credito:boolean|null;destino_aguas_mieles:string|null},prior:typeof e,final:boolean,onlyStep?:number){
 const check=(paso:number)=>onlyStep===undefined||paso===onlyStep
 const issue=(paso:number,field:string,error:string)=>({paso,field,error})
 const mode=a.jornales_cosecha_modalidad
 if(check(4)){
  const numbers=['jornales_regular_dias_persona','jornales_regular_tarifa','jornales_cosecha_personas_dia','jornales_cosecha_dias_persona','jornales_cosecha_tarifa_dia','jornales_cosecha_latas','jornales_cosecha_tarifa_lata','transporte_cosecha_km','transporte_cosecha_costo']
  for(const k of numbers)if(a[k]!=null&&(!campoNumber(a[k])||k==='jornales_cosecha_personas_dia'&&!Number.isInteger(a[k])))return issue(4,k,'Escribe una cantidad válida y no negativa.')
  if(mode!=null&&mode!=='dia'&&mode!=='lata'&&mode!=='mixto')return issue(4,'jornales_cosecha_modalidad','Selecciona cómo se pagó en cosecha.')
  if(mode==='mixto'&&typeof a.jornales_cosecha_personas_dia==='number'&&e.mo_cosecha_contratada!==null&&a.jornales_cosecha_personas_dia>e.mo_cosecha_contratada)
   return issue(4,'jornales_cosecha_personas_dia','No puede superar el total de jornaleros contratados en cosecha.')
  if(a.transporte_cosecha_km===0&&typeof a.transporte_cosecha_costo==='number'&&a.transporte_cosecha_costo>0)
   return issue(4,'transporte_cosecha_km','Indica los kilómetros recorridos para este costo.')
  if(final){
   const required:string[]=[]
   if(a.jornales_regular_dias_persona!=null||a.jornales_regular_tarifa!=null){
    if(e.mo_normal_contratada===null)return issue(4,'mo_normal_contratada','Indica cuántos jornaleros contrató para las labores regulares.')
    required.push('jornales_regular_dias_persona','jornales_regular_tarifa')
   }
   if(mode==='dia'&&e.mo_cosecha_contratada===null)return issue(4,'mo_cosecha_contratada','Indica cuántos jornaleros contrató en cosecha.')
   if(mode==='mixto')required.push('jornales_cosecha_personas_dia')
   if(mode==='dia'||mode==='mixto')required.push('jornales_cosecha_dias_persona','jornales_cosecha_tarifa_dia')
   if(mode==='lata'||mode==='mixto')required.push('jornales_cosecha_latas','jornales_cosecha_tarifa_lata')
   const missing=required.find(k=>a[k]==null)
   if(missing)return issue(4,missing,'Completa este dato para calcular el pago.')
   const transport=harvestTransport(a)
   if(transport.active&&transport.cost===null)return issue(4,a.transporte_cosecha_km==null?'transporte_cosecha_km':'transporte_cosecha_costo','Completa la distancia y el costo del mismo traslado, o deja ambos vacíos.')
  }
 }
 for(const [paso,field,active,wasActive,label] of [
  [5,'reuso_aguas_mieles',reusesHoneyWater(e.destino_aguas_mieles),reusesHoneyWater(prior.destino_aguas_mieles),'cómo reutiliza las aguas mieles'],
  [6,'credito_detalle',e.acceso_credito===true,prior.acceso_credito===true,'a qué créditos tiene acceso'],
 ] as const){
  if(!check(paso)||!active)continue
  const raw=a[field], valid=typeof raw==='string'&&raw.trim().length>0&&raw.length<=500
  if(final&&!valid&&!wasActive)return issue(paso,field,'Indica '+label+'.')
  if(raw!=null&&!valid&&!(typeof raw==='string'&&raw.trim()===''&&!final))return issue(paso,field,'Escribe una respuesta válida o déjala en blanco.')
 }
 return null
}
