import {ANALYSIS_BUCKET,ANALYSIS_FILES,analysisExtension,analysisSlots} from './analysisEvidence'
import {validarBrix,validarSuperficies,type SurveyIssue} from './validation'
import {getReviewFields,sameSurveyValue,stageConflictReview,type ReviewChoice,type ReviewField,type SurveyRemote} from './conflictReview'
import {openDB,type DBSchema} from 'idb'
import {db} from './supabaseClient'
import {type Bitacora,type DatosProyecto,type Equivalencia,type Eslabon,type Evaluacion,type Expediente,type Parcela,type Productor,type ResumenPublico,type Rol,type Territorio} from './types'

interface Evidence{parcelaId:string;eslabon:Eslabon;observacion:string;foto:Blob;extension:string}
export type Task={id:string;uid:string;created:number;version?:string;error?:string;errorCode?:string;blocked?:boolean;issue?:SurveyIssue;data:({kind:'survey';value:Expediente}|{kind:'chain';value:Evidence})}
export type ReservedHealth={last:'si_12m'|'no_12m'|null;conditions:string[];privacyNotice:string}
export type ConflictReview={task:Task;remote:SurveyRemote;fields:ReviewField[]}
interface FieldDB extends DBSchema{
 queue:{key:string;value:Task;indexes:{uid:string}}
 cache:{key:string;value:DatosProyecto}
 roles:{key:string;value:Rol}
}
const field=()=>openDB<FieldDB>('biorural-campo-v1',1,{upgrade(d){d.createObjectStore('queue',{keyPath:'id'}).createIndex('uid','uid');d.createObjectStore('cache');d.createObjectStore('roles')}})
const report=()=>window.dispatchEvent(new Event('biorural-sync'))
const errorText=(e:unknown)=>typeof e==='object'&&e&&'message' in e?String(e.message):'No se pudo conectar.'
const code=(e:unknown)=>typeof e==='object'&&e&&'code' in e?String(e.code):''
const blocked=(e:unknown)=>['40001','23502','23505','23514','23503','42501','22023','P0001'].includes(code(e))
const failure=(message:string,c='40001')=>Object.assign(new Error(message),{code:c})
export async function getQueue(uid:string){return (await (await field()).getAllFromIndex('queue','uid',uid)).sort((a,b)=>a.created-b.created)}
export async function getCached(uid:string){return (await field()).get('cache',uid)}
export async function getCachedRole(uid:string){return (await field()).get('roles',uid)}
export async function removePending(uid:string,id:string){
 const local=await field(),current=await local.get('queue',id);if(current?.uid===uid){await local.delete('queue',id);report()}
}
export async function getRole(uid:string){
 const result=await db().from('proyecto_usuarios').select('rol').eq('user_id',uid).eq('activo',true).maybeSingle()
 if(result.error)throw result.error;
 const role=result.data?.rol;if(role==='tecnico'||role==='coordinador'){await (await field()).put('roles',role,uid);return role}
 await (await field()).delete('roles',uid);return null
}
async function all<T>(name:string){
 const rows:T[]=[];
 for(let offset=0;;offset+=500){
  const r=await db().from(name).select('*').order('id').range(offset,offset+499)
  if(r.error)throw r.error;rows.push(...r.data as T[]);if(r.data.length<500)return rows
 }
}
export async function fetchData(uid:string){
 const [productores,parcelas,evaluaciones,territorios,equivalencias,bitacora]=await Promise.all([
 all<Productor>('productores'),all<Parcela>('parcelas_biorural'),all<Evaluacion>('evaluaciones_parcela'),
 all<Territorio>('catalogos_territorio'),all<Equivalencia>('catalogos_equivalencias'),all<Bitacora>('bitacora_cadena_valor')])
 const target=Number(import.meta.env.VITE_META_HECTAREAS)
 const result:DatosProyecto={productores,parcelas,evaluaciones,territorios,equivalencias,bitacora,meta:target>0?target:parcelas.length}
 await (await field()).put('cache',result,uid);return result
}
export async function fetchPublic(){
 const r=await db().rpc('resumen_publico');if(r.error)throw r.error;return r.data as ResumenPublico
}
export async function queueSurvey(uid:string,entry:Expediente,held?:SurveyIssue,expected?:Task){
 const local=await field(),tx=local.transaction('queue','readwrite')
 const id=uid+':survey:'+entry.evaluacion.id,previous=await tx.store.get(id)
 if(expected&&!sameTask(previous,expected)){
  await tx.done
  throw Error('La copia local cambió mientras estaba abierta. No se reemplazó. Vuelve al tablero y revisa la versión más reciente.')
 }
 const priorAttachments=previous?.data.kind==='survey'?previous.data.value.adjuntosAnalisis:undefined
 const adjuntosAnalisis={...priorAttachments,...entry.adjuntosAnalisis}
 await tx.store.put({id,uid,version:crypto.randomUUID(),created:previous?.created??Date.now(),...(held?{error:held.error,blocked:true,issue:held}:{}),data:{kind:'survey',value:structuredClone({...entry,adjuntosAnalisis,...(previous?.data.kind==='survey'&&previous.data.value.fotoRegistro&&entry.fotoRegistro===undefined?{fotoRegistro:previous.data.value.fotoRegistro}:{}),actualizarMaestro:entry.actualizarMaestro||(previous?.data.kind==='survey'&&previous.data.value.actualizarMaestro)})}})
 await tx.done
 report()
}
export async function queueEvidence(uid:string,value:Evidence){
 if(!['image/jpeg','image/png','image/webp'].includes(value.foto.type)||value.foto.size>5*1024*1024||value.foto.size===0)throw Error('Usa una foto JPG, PNG o WebP de hasta 5 MB.')
 const id=crypto.randomUUID()
 await (await field()).put('queue',{id,uid,created:Date.now(),data:{kind:'chain',value}})
 report()
}
function strip<T extends object>(value:T,...keys:string[]):Record<string,unknown>{
 return Object.fromEntries(Object.entries(value).filter(([key])=>!keys.includes(key)))
}
function sameTask(a:Task|undefined,b:Task){
 return !!a&&a.id===b.id&&a.uid===b.uid&&(a.version||b.version?a.version===b.version:sameSurveyValue(a,b))
}
export function canReviewConflict(task:Task){
 return task.data.kind==='survey'&&task.blocked===true&&(
  task.errorCode==='40001'||task.errorCode==='23505'||
  /expediente cambió|actualizó el expediente|evaluación cambió|revisión anterior|duplicate key value violates unique constraint|ya está registrado en otro expediente/i.test(task.error??'')
 )
}
async function one<T>(table:string,keys:Record<string,string>){
 let query=db().from(table).select('*')
 for(const [key,value] of Object.entries(keys))query=query.eq(key,value)
 const res=await query.maybeSingle()
 if(res.error)throw res.error
 return res.data as T|null
}
export async function readConflictReview(uid:string,id:string):Promise<ConflictReview>{
 if(!navigator.onLine)throw Error('Conéctate a internet para consultar la versión actual. Tu copia local se conserva.')
 const local=await field(),task=await local.get('queue',id)
 if(!task||task.uid!==uid||task.data.kind!=='survey'||!canReviewConflict(task))
  throw Error('La copia pendiente cambió o no está disponible. Actualiza el tablero.')
 const session=await db().auth.getSession()
 if(session.error||session.data.session?.user.id!==uid||!await getRole(uid))
  throw Error('Inicia sesión con una cuenta autorizada para revisar este expediente.')
 const x=task.data.value,p=x.productor,h=x.parcela,e=x.evaluacion
 const [productor,parcela,evaluacion,producerCode,parcelCode,parcelOwner,evalKey]=await Promise.all([
  one<Productor>('productores',{id:p.id}),one<Parcela>('parcelas_biorural',{id:h.id}),one<Evaluacion>('evaluaciones_parcela',{id:e.id}),
  one<Productor>('productores',{codigo_productor:p.codigo_productor}),one<Parcela>('parcelas_biorural',{codigo_parcela:h.codigo_parcela}),
  one<Parcela>('parcelas_biorural',{productor_id:p.id}),
  one<Evaluacion>('evaluaciones_parcela',{parcela_id:h.id,tipo_evaluacion:e.tipo_evaluacion}),
 ])
 if((producerCode&&producerCode.id!==p.id)||(parcelCode&&parcelCode.id!==h.id)||(parcelOwner&&parcelOwner.id!==h.id)||(evalKey&&evalKey.id!==e.id))
  throw Error('El código o el corte de evaluación ya está registrado en otro expediente. No se van a unir los registros automáticamente. Tu copia local sigue guardada; revisa el código con coordinación.')
 if(![productor,parcela,evaluacion].some(Boolean))
  throw Error('No se encontró la versión actual de este expediente. Tu copia local sigue guardada.')
 if(!sameTask(await local.get('queue',id),task))throw Error('La copia cambió mientras se consultaba. Vuelve a abrir la revisión.')
 const remote:SurveyRemote={productor,parcela,evaluacion}
 return {task,remote,fields:getReviewFields(x,remote)}
}
export async function prepareReviewedSurvey(uid:string,review:ConflictReview,choices:Record<string,ReviewChoice>){
 const current=await readConflictReview(uid,review.task.id)
 if(!sameTask(current.task,review.task)||!sameSurveyValue(current.remote,review.remote))
  throw Error('La versión actual o la copia local cambió durante la revisión. Cierra y vuelve a comparar; no se ha enviado nada.')
 if(current.task.data.kind!=='survey')throw Error('La copia ya no está disponible.')
 return stageConflictReview(current.task.data.value,current.remote,choices)
}
async function prepareMaster(table:string,value:Productor|Parcela){
 const payload=strip(value,'id','created_at','updated_at','plantas_productivas_total','eslabon_actual')
 const found=await one<Productor|Parcela>(table,{id:value.id})
 const label=table==='productores'?'los datos del productor':'los datos de la finca'
 if(!found){
  if(value.updated_at)throw failure('No se encontró el expediente para actualizar '+label+'. Revisa la versión actual.')
  return async()=>{const create=await db().from(table).insert({id:value.id,...payload});if(create.error)throw create.error}
 }
 const remote=found as unknown as Record<string,unknown>
 if(Object.keys(payload).every(k=>sameSurveyValue(remote[k],payload[k])))return async()=>{}
 if(!value.updated_at||found.updated_at!==value.updated_at)
  throw failure('Hay diferencias en '+label+' con la versión actual. Revisa ambas copias antes de enviar.')
 return async()=>{
  const update=await db().from(table).update(payload).eq('id',value.id).eq('updated_at',value.updated_at).select('id')
  if(update.error)throw update.error
  if(!update.data.length)throw failure('Otro usuario actualizó el expediente mientras se guardaba.')
 }
}
async function pushTask(task:Task,health?:ReservedHealth){
 if(task.data.kind==='survey'){
  const {productor,parcela,evaluacion,actualizarMaestro,fotoRegistro,adjuntosAnalisis}=task.data.value
  if(actualizarMaestro){
   // Check both canonical versions before changing either one. Updates also check the version at the write itself.
   const [writeProducer,writePlot]=await Promise.all([prepareMaster('productores',productor),prepareMaster('parcelas_biorural',parcela)])
   await writeProducer();await writePlot()
  }
  const payload=strip(evaluacion,'id','revision','updated_at','actualizado_por','factor_a_quintales','created_at','solicitud_hash','cosecha_normalizada_qq')
  if(fotoRegistro){
   const {blob,id}=fotoRegistro
   if(!['image/jpeg','image/png','image/webp'].includes(blob.type)||!blob.size||blob.size>5*1024*1024)throw failure('La foto del registro no es válida.','23514')
   const ext=blob.type==='image/png'?'png':blob.type==='image/webp'?'webp':'jpg'
   const path=task.uid+'/'+evaluacion.id+'/'+id+'.'+ext
   const upload=await db().storage.from('biorural-registros').upload(path,blob,{contentType:blob.type,upsert:false})
   if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw upload.error
   payload.foto_registro=path
  }
  for(const slot of analysisSlots){
   const file=adjuntosAnalisis?.[slot]
   if(!file)continue
   const ext=analysisExtension(file.blob)
   if(!ext)throw failure('El adjunto de '+ANALYSIS_FILES[slot]+' no es válido.','23514')
   const path=task.uid+'/'+evaluacion.id+'/'+slot+'/'+file.id+'.'+ext
   const upload=await db().storage.from(ANALYSIS_BUCKET).upload(path,file.blob,{contentType:file.blob.type,upsert:false})
   if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw upload.error
   payload[slot]=path
  }
  const args={p_id:evaluacion.id,p_revision:evaluacion.revision,p_evaluacion:payload}
  const r=health?await db().rpc('guardar_evaluacion_con_salud',{...args,p_ultima_atencion:health.last,p_diagnosticos:health.conditions,p_referencia_aviso:health.privacyNotice}):await db().rpc('guardar_evaluacion',args)
  if(r.error)throw r.error
 }else{
  const x=task.data.value,path=task.uid+'/'+task.id+'.'+x.extension
  const prior=await db().from('bitacora_cadena_valor').select('id').eq('id',task.id).maybeSingle()
  if(prior.error)throw prior.error;if(prior.data)return
  const upload=await db().storage.from('biorural-evidencias').upload(path,x.foto,{contentType:x.foto.type,upsert:false})
  if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw upload.error
  const r=await db().from('bitacora_cadena_valor').insert({id:task.id,parcela_id:x.parcelaId,eslabon_nuevo:x.eslabon,evidencia_url:path,observacion:x.observacion})
  if(r.error)throw r.error
 }
}
// These answers are passed straight to the private RPC, never to the offline queue.
export async function saveSurveyWithHealth(uid:string,x:Expediente,health:ReservedHealth){
 if(!navigator.onLine)throw Error('Conéctate para guardar las respuestas de salud. Si prefieres guardar sin conexión, quita las respuestas de salud primero.')
 const id=uid+':survey:'+x.evaluacion.id
 const send=async()=>{
  const session=await db().auth.getSession()
  if(session.error||session.data.session?.user.id!==uid)throw Error('Inicia sesión de nuevo antes de enviar respuestas de salud.')
  if(await (await field()).get('queue',id))throw Error('Este registro ya tiene una copia pendiente. Sincronízala o revisa el conflicto antes de guardar las respuestas de salud.')
  const access=await db().rpc('aviso_salud_registro')
  if(access.error||access.data!==health.privacyNotice)throw Error('No se autorizó este registro de salud o cambió el aviso de privacidad.')
  await pushTask({id,uid,created:Date.now(),data:{kind:'survey',value:x}},health)
 }
 if(navigator.locks)await navigator.locks.request('biorural-sync:'+uid,send);else await send()
 report()
}
let running:Promise<void>|null=null,requested=false
export async function sync(uid:string){
 if(!navigator.onLine)return;
 requested=true;
 if(running)return running
 const task=async()=>{
  do{
   requested=false
   const local=await field();
   const session=await db().auth.getSession();
   if(session.error||session.data.session?.user.id!==uid)return;
   for(const item of await getQueue(uid)){
    if(item.blocked)continue
    try{
     if(item.data.kind==='survey'){
      const issue=validarBrix(item.data.value.evaluacion.grados_brix)
      if(issue)throw Object.assign(failure(issue.error,'23514'),{issue})
     }
     if(item.data.kind==='survey'&&item.data.value.actualizarMaestro){
      const issue=validarSuperficies(item.data.value.parcela)
      if(issue)throw Object.assign(failure(issue.error,'23514'),{issue})
     }
     await pushTask(item)
     const tx=local.transaction('queue','readwrite')
     if(sameTask(await tx.store.get(item.id),item))await tx.store.delete(item.id)
     await tx.done
    }catch(e){
     const tx=local.transaction('queue','readwrite'),errorCode=code(e)
     if(sameTask(await tx.store.get(item.id),item))await tx.store.put({...item,error:item.data.kind==='survey'&&errorCode==='23505'?'El código o el corte ya está registrado en otro expediente. Revisa la versión actual.':errorText(e),errorCode,blocked:blocked(e),...(e&&typeof e==='object'&&'issue' in e?{issue:e.issue as SurveyIssue}:{})})
     await tx.done
     if(!blocked(e))break
    }
   }
  }while(requested&&navigator.onLine)
 }
 running=(async()=>{if(navigator.locks)await navigator.locks.request('biorural-sync:'+uid,task);else await task()})().finally(()=>{running=null;report()})
 return running
}
export function mergePending(base:DatosProyecto,items:Awaited<ReturnType<typeof getQueue>>):DatosProyecto{
 const merge=<T extends {id:string}>(list:T[],row:T)=>[...list.filter(r=>r.id!==row.id),row]
 return items.reduce((d,item)=>{
  if(item.data.kind!=='survey'||item.blocked)return d
  const x=item.data.value
  const official=d.evaluaciones.find(row=>row.id===x.evaluacion.id&&row.estado_validacion==='validado')
  if(official)return d
  return {...d,productores:merge(d.productores,x.productor),parcelas:merge(d.parcelas,x.parcela),evaluaciones:merge(d.evaluaciones,{...x.evaluacion,estado_validacion:'borrador'})}
 },base)
}
