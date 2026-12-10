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
  const pendingPhoto=scope==='evaluacion'&&!!x.fotoRegistro
  const keys=Object.keys(x[scope]);if(pendingPhoto&&!keys.includes('foto_registro'))keys.push('foto_registro')
  return keys.flatMap(key=>{
   if(excluded[scope].has(key))return []
   const local=pendingPhoto&&key==='foto_registro'?'Nueva foto pendiente':row(x[scope])[key],actual=row(remoteRow)[key]
   // An absent optional column means this version of the app didn't edit it.
   if(local===undefined||sameSurveyValue(local,actual))return []
   return [{id:scope+':'+key,scope,key,local,actual}]
  })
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
    if(value===undefined||excluded[scope].has(key)||choices[scope+':'+key]==='actual')continue
    row(next)[key]=structuredClone(value)
   }
   if(scope==='evaluacion')row(next).estado_validacion=x.evaluacion.estado_validacion
  }
  if(scope==='productor')staged.productor=next as Productor
  else if(scope==='parcela')staged.parcela=next as Parcela
  else staged.evaluacion=next as Evaluacion
 }
 // Keep an explicitly chosen pending photo unless the user selected the current photo.
 if(choices['evaluacion:foto_registro']==='actual')staged.fotoRegistro=null
 return staged
}
