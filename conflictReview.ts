import {analysisSlots} from './analysisEvidence'
import type {Evaluacion,Expediente,Parcela,Productor} from './types'

export type ReviewScope = 'productor'|'parcela'|'evaluacion'
export type ReviewChoice = 'local'|'actual'
export type SurveyRemote = {productor:Productor|null;parcela:Parcela|null;evaluacion:Evaluacion|null}
export type ReviewField = {id:string;scope:ReviewScope;key:string;local:unknown;actual:unknown}
const scopes: ReviewScope[] = ['productor','parcela','evaluacion']
const excluded:Record<ReviewScope,Set<string>> = {
 productor:new Set(['id','created_at','updated_at']),
 parcela:new Set(['id','created_at','updated_at','productor_id','plantas_productivas_total','eslabon_actual']),
 evaluacion:new Set(['id','created_at','updated_at','parcela_id','tipo_evaluacion','revision','actualizado_por','solicitud_hash','factor_a_quintales','cosecha_normalizada_qq','estado_validacion']),
}
const row = (value:object):Record<string,unknown> => value as Record<string,unknown>
function normalized(value:unknown):unknown {
 if(Array.isArray(value))return value.map(normalized)
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,val])=>[key,normalized(val)]))
 return value
}
export const sameSurveyValue=(a:unknown,b:unknown)=>JSON.stringify(normalized(a))===JSON.stringify(normalized(b))
const sexoKeys=['sexo','sexo_otro'] as const
const sexoChoice='productor:sexo_declarado'
const isSexoKey=(key:string)=>sexoKeys.some(k=>k===key)
const sexoSnapshot=(p:Productor)=>({sexo:p.sexo??null,detalle:p.sexo==='otra_respuesta'?p.sexo_otro??null:null})
const sueloKeys=['analisis_suelo_12m','analisis_suelo_nunca'] as const
const sueloChoice='evaluacion:analisis_suelo'
const ubicacionChoice='productor:ubicacion_territorial'
const locationKeys=['territorio_id','territorio_manual'] as const
const isLocationKey=(key:string)=>locationKeys.some(k=>k===key)
const location=(p:Productor)=>({territorio_id:p.territorio_id,territorio_manual:p.territorio_manual??null})
const soilAnswer=(e:Evaluacion)=>e.analisis_suelo_12m===true?'Sí, en los últimos 12 meses':e.analisis_suelo_12m===false&&e.analisis_suelo_nunca===true?'Nunca ha hecho análisis de suelo':e.analisis_suelo_12m===false?'No en los últimos 12 meses':null
const isSoilKey=(key:string)=>sueloKeys.some(k=>k===key)
const finances=['costos_desglose','costo_monetario_total','ingresos_ventas_total','encuesta_v2'] as const
const financeName='conciliacion_financiera'
const financeChoice='evaluacion:'+financeName
const sansFinancialRevision=(value:Evaluacion['encuesta_v2'])=>{
 if(!value)return value
 const {conciliacion_revision:_revision,...answers}=value.answers
 return {...value,answers}
}
const financialSurveyFields=(e:Evaluacion)=>{
 const v=sansFinancialRevision(e.encuesta_v2)
 return {costs:v?.costs??[],sales:v?.movements.filter(m=>m.outlet==='Venta')??[],
  answers:Object.fromEntries(Object.entries(v?.answers??{}).filter(([k])=>k.startsWith('conciliacion_')||k==='qq_transporte'||k==='tarifa_transporte'))}
}
const financialChanged=(a:Evaluacion,b:Evaluacion)=>
 finances.slice(0,3).some(k=>!sameSurveyValue(a[k],b[k]))||!sameSurveyValue(financialSurveyFields(a),financialSurveyFields(b))
const financeSnapshot=(e:Evaluacion)=>({monto_costos:e.costo_monetario_total,monto_ventas:e.ingresos_ventas_total,
 rubros:e.costos_desglose,
 ...(e.encuesta_v2?{cuestionario_vinculado:sansFinancialRevision(e.encuesta_v2)}:{}),
})
function assertSameIdentity(x:Expediente, remote:SurveyRemote){
 for(const scope of scopes){
  const other=remote[scope]
  if(other&&other.id!==x[scope].id)throw Error('La versión actual corresponde a otro expediente. No se van a combinar. Tu copia local sigue guardada.')
 }
 if(x.parcela.productor_id!==x.productor.id||x.evaluacion.parcela_id!==x.parcela.id||
    (remote.parcela&&remote.parcela.productor_id!==x.productor.id)||
    (remote.evaluacion&&(remote.evaluacion.parcela_id!==x.parcela.id||remote.evaluacion.tipo_evaluacion!==x.evaluacion.tipo_evaluacion)))
  throw Error('La vinculación del productor, la parcela o la evaluación no coincide. Tu copia local sigue guardada.')
 if((!remote.productor&&x.productor.updated_at)||(!remote.parcela&&x.parcela.updated_at)||(!remote.evaluacion&&x.evaluacion.revision>0))
  throw Error('No se encontró una versión anterior de este expediente. No se va a crear otra automáticamente. Tu copia local sigue guardada.')
}
function stale(x:Expediente,remote:SurveyRemote,scope:ReviewScope){
 if(scope==='evaluacion')return !!remote.evaluacion&&remote.evaluacion.revision!==x.evaluacion.revision
 return x.actualizarMaestro&&!!remote[scope]&&(!x[scope].updated_at||x[scope].updated_at!==remote[scope]!.updated_at)
}
export function getReviewFields(x:Expediente,remote:SurveyRemote):ReviewField[]{
 assertSameIdentity(x,remote)
 return scopes.flatMap((scope)=>{
  const remoteRow=remote[scope]
  if(!remoteRow||!stale(x,remote,scope))return []
  const finance=scope==='evaluacion'&&financialChanged(x.evaluacion,remoteRow as Evaluacion)
  const pendingPhoto=scope==='evaluacion'&&!!x.fotoRegistro
  const keys=Object.keys(x[scope]);if(pendingPhoto&&!keys.includes('foto_registro'))keys.push('foto_registro')
  const pendingAttachments=scope==='evaluacion'?analysisSlots.filter(slot=>x.adjuntosAnalisis?.[slot]):[]
  for(const slot of pendingAttachments)if(!keys.includes(slot))keys.push(slot)
  const rows:ReviewField[]=keys.flatMap(key=>{
   if(excluded[scope].has(key)||scope==='productor'&&(isSexoKey(key)||isLocationKey(key))||scope==='evaluacion'&&isSoilKey(key)||finance&&finances.some(k=>k===key))return []
   const local=pendingPhoto&&key==='foto_registro'?'Nueva foto pendiente':pendingAttachments.some(slot=>slot===key)?'Nuevo adjunto pendiente':row(x[scope])[key],actual=row(remoteRow)[key]
   // An absent optional column means this version of the app didn't edit it.
   if(local===undefined||(scope==='evaluacion'&&key==='encuesta_v2'
     ?sameSurveyValue(sansFinancialRevision(x.evaluacion.encuesta_v2),sansFinancialRevision((remoteRow as Evaluacion).encuesta_v2))
     :sameSurveyValue(local,actual)))return []
   return [{id:scope+':'+key,scope,key,local,actual}]
  })
  if(scope==='productor'&&x.productor.sexo!==undefined){
   const current=remoteRow as Productor
   const local=sexoSnapshot({...x.productor,sexo_otro:x.productor.sexo_otro===undefined&&x.productor.sexo===current.sexo?current.sexo_otro:x.productor.sexo_otro})
   const actual=sexoSnapshot(current)
   if(!sameSurveyValue(local,actual))rows.push({id:sexoChoice,scope,key:'sexo_declarado',local,actual})
  }
  if(scope==='productor'){
   const current=remoteRow as Productor
   // A client predating the manual column must not implicitly clear an existing manual address.
   const local=location(x.productor.territorio_manual===undefined&&!x.productor.territorio_id
    ?{...x.productor,territorio_manual:current.territorio_manual}:x.productor)
   const actual=location(current)
   if(!sameSurveyValue(local,actual))rows.push({id:ubicacionChoice,scope,key:'ubicacion_territorial',local,actual})
  }
  // A choice applies to official amounts and the source data that determines them.
  // Picking a total without its linked breakdown could reintroduce a silent overwrite.
  if(finance)rows.push({id:financeChoice,scope,key:financeName,local:financeSnapshot(x.evaluacion),actual:financeSnapshot(remoteRow as Evaluacion)})
  if(scope==='evaluacion'){
   const current=remoteRow as Evaluacion
   // A client without the new field can preserve «Nunca», but not silently replace it with «No».
   const soilLocal=soilAnswer({...x.evaluacion,analisis_suelo_nunca:x.evaluacion.analisis_suelo_nunca===undefined&&x.evaluacion.analisis_suelo_12m===false?current.analisis_suelo_nunca:x.evaluacion.analisis_suelo_nunca})
   const actual=soilAnswer(current)
   if(soilLocal!==actual)rows.push({id:sueloChoice,scope,key:'analisis_suelo',local:soilLocal,actual})
  }
  return rows
 })
}
export function stageConflictReview(x:Expediente,remote:SurveyRemote,choices:Record<string,ReviewChoice>):Expediente{
 const differences=getReviewFields(x,remote)
 if(differences.some(f=>choices[f.id]!=='local'&&choices[f.id]!=='actual'))
  throw Error('Elige cuál valor conservar para cada diferencia.')
 const staged=structuredClone(x)
 for(const scope of scopes){
  const other=remote[scope]
  if(!other)continue
  const modified=scope==='evaluacion'||x.actualizarMaestro
  // Start from the current database row to preserve newly added columns.
  const next={...other}
  if(modified){
   for(const [key,value] of Object.entries(x[scope])){
    if(value===undefined||excluded[scope].has(key)||scope==='productor'&&(isSexoKey(key)||isLocationKey(key)&&choices[ubicacionChoice]==='actual')||choices[scope+':'+key]==='actual'||scope==='evaluacion'&&(finances.some(k=>k===key)&&choices[financeChoice]==='actual'||isSoilKey(key)&&choices[sueloChoice]==='actual'))continue
    row(next)[key]=structuredClone(value)
   }
   const sexChange=differences.find(f=>f.id===sexoChoice)
   if(scope==='productor'&&x.productor.sexo!==undefined&&(!stale(x,remote,scope)||choices[sexoChoice]==='local')){
    const remoteProducer=other as Productor
    const {sexo,detalle}=sexChange
     ?sexChange.local as ReturnType<typeof sexoSnapshot>
     :sexoSnapshot({...x.productor,sexo_otro:x.productor.sexo_otro===undefined&&x.productor.sexo===remoteProducer.sexo?remoteProducer.sexo_otro:x.productor.sexo_otro})
    Object.assign(next,{sexo,sexo_otro:detalle})
   }
   if(scope==='productor'&&choices[ubicacionChoice]==='local')row(next).territorio_manual=x.productor.territorio_manual??null
   if(scope==='evaluacion')row(next).estado_validacion=x.evaluacion.estado_validacion
  }
  if(scope==='productor')staged.productor=next as Productor
  else if(scope==='parcela')staged.parcela=next as Parcela
  else staged.evaluacion=next as Evaluacion
 }
 // Keep an explicitly chosen pending photo unless the user selected the current photo.
 if(choices['evaluacion:foto_registro']==='actual')staged.fotoRegistro=null
 for(const slot of analysisSlots)if(choices['evaluacion:'+slot]==='actual')
  staged.adjuntosAnalisis={...staged.adjuntosAnalisis,[slot]:null}
 return staged
}
