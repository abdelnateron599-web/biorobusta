import 'fake-indexeddb/auto'
import {beforeEach,expect,test,vi} from 'vitest'

type Rows = Record<string,unknown>[]
const memory=vi.hoisted(()=>({
 uid:'owner',
 online:true,
 tables:{} as Record<string,Rows>,
 actions:[] as string[],
 rpcError:null as null | {code:string;message:string},
}))
vi.mock('./supabaseClient',()=>({db:()=>({
 auth:{getSession:async()=>({error:null,data:{session:{user:{id:memory.uid}}}})},
 from:(table:string)=>{
  const filters:Record<string,unknown>={}
  let changed:Record<string,unknown>|undefined
  const rows=()=>memory.tables[table]??(memory.tables[table]=[])
  const matches=()=>rows().filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v))
  const chain={
   select:() => {
    if(!changed)return chain
    const matchesNow=matches();memory.actions.push('update:'+table)
    for(const row of matchesNow)Object.assign(row,changed,{updated_at:'después'})
    return Promise.resolve({data:matchesNow,error:null})
   },
   eq:(key:string,value:unknown)=>{filters[key]=value;return chain},
   maybeSingle:async()=>({data:structuredClone(matches()[0]??null),error:null}),
   insert:async(payload:Record<string,unknown>)=>{memory.actions.push('insert:'+table);rows().push({...payload,updated_at:'primera escritura'});return {error:null}},
   update:(payload:Record<string,unknown>)=>{changed=payload;return chain},
  }
  return chain
 },
 rpc:async(name:string)=>{memory.actions.push(name);return {error:memory.rpcError}},
})}))
vi.stubGlobal('window',new EventTarget())
vi.stubGlobal('navigator',{get onLine(){return memory.online}})
import {canReviewConflict,getQueue,prepareReviewedSurvey,queueSurvey,readConflictReview,removePending,sync} from './syncService'
import {getReviewFields,stageConflictReview} from './conflictReview'
import {nuevo} from './validation'

beforeEach(async()=>{
 memory.uid='owner';memory.online=true;memory.actions=[];memory.rpcError=null
 memory.tables={proyecto_usuarios:[{user_id:'owner',activo:true,rol:'tecnico'}]}
 for(const item of await getQueue('owner'))await removePending('owner',item.id)
})
const sample=()=>{
 const x=nuevo()
 Object.assign(x.productor,{codigo_productor:'001',nombre_completo:'Ejemplo local',telefono:'6000-1234'})
 Object.assign(x.parcela,{codigo_parcela:'PAR-001',nombre_finca:'Finca de ejemplo',superficie_total_cafe_ha:1,superficie_total_finca_ha:1})
 return x
}

test('una segunda edición de un alta parcialmente sincronizada conserva el ID y permite elegir los campos sin enviar',async()=>{
 const x=sample()
 memory.tables.productores=[{...x.productor,nombre_completo:'Nombre del servidor',telefono:null,updated_at:'servidor'}]
 // This is the previous user's case: a stable UUID exists but the original draft had no updated_at.
 await queueSurvey('owner',x);await sync('owner')
 const pending=(await getQueue('owner'))[0]!
 expect(pending).toMatchObject({blocked:true,errorCode:'40001',error:expect.stringContaining('productor')})
 expect(canReviewConflict(pending)).toBe(true)
 expect(canReviewConflict({...pending,errorCode:undefined,error:'El expediente cambió en otro dispositivo. Abre la versión actual y revisa las diferencias.'})).toBe(true)
 expect(memory.actions).toEqual([])
 const review=await readConflictReview('owner',pending.id)
 expect(review.fields.map(f=>f.id)).toEqual(['productor:nombre_completo','productor:telefono'])
 await expect(prepareReviewedSurvey('owner',review,{'productor:nombre_completo':'actual'})).rejects.toThrow('cada diferencia')
 const staged=await prepareReviewedSurvey('owner',review,{'productor:nombre_completo':'actual','productor:telefono':'local'})
 expect(staged.productor).toMatchObject({id:x.productor.id,updated_at:'servidor',nombre_completo:'Nombre del servidor',telefono:'6000-1234'})
 expect(staged.evaluacion.id).toBe(x.evaluacion.id)
 expect((await getQueue('owner'))[0]).toEqual(pending)
 expect(memory.actions).toEqual([])
 // Sending requires a separate Save, with the same queued item.
 await queueSurvey('owner',staged,undefined,review.task);await sync('owner')
 expect(memory.actions).toEqual(['update:productores','insert:parcelas_biorural','guardar_evaluacion'])
 expect(await getQueue('owner')).toEqual([])
})
test('conflicto de finca conocido detiene el envío antes de insertar o actualizar las tablas maestras',async()=>{
 const x=sample()
 memory.tables.productores=[{...x.productor,telefono:null,updated_at:'servidor'}]
 x.productor.updated_at='servidor'
 memory.tables.parcelas_biorural=[{...x.parcela,nombre_finca:'Actualización ajena',updated_at:'otra versión'}]
 x.parcela.updated_at='base anterior'
 await queueSurvey('owner',x);await sync('owner')
 expect((await getQueue('owner'))[0]).toMatchObject({blocked:true,error:expect.stringContaining('finca')})
 expect(memory.actions).toEqual([])
})
test('la revisión no une otro identificador por coincidencia de código, no lee sin sesión válida ni funciona offline',async()=>{
 const x=sample();x.actualizarMaestro=false
 memory.rpcError={code:'23505',message:'duplicate key value violates unique constraint'}
 await queueSurvey('owner',x);await sync('owner')
 memory.tables.productores=[{...x.productor,id:'otro'}]
 const queued=(await getQueue('owner'))[0]!
 memory.uid='other'
 await expect(readConflictReview('owner',queued.id)).rejects.toThrow('cuenta autorizada')
 memory.uid='owner';memory.online=false
 await expect(readConflictReview('owner',queued.id)).rejects.toThrow('Conéctate a internet')
 memory.online=true
 await expect(readConflictReview('owner',queued.id)).rejects.toThrow('No se van a unir')
 expect((await getQueue('owner'))[0]).toEqual(queued)
})
test('un cambio remoto o local durante la revisión invalida las decisiones anteriores',async()=>{
 const x=sample()
 memory.tables.productores=[{...x.productor,nombre_completo:'Nombre actual',updated_at:'v1'}]
 await queueSurvey('owner',x);await sync('owner')
 const review=await readConflictReview('owner',(await getQueue('owner'))[0]!.id)
 memory.tables.productores[0]!.updated_at='v2'
 await expect(prepareReviewedSurvey('owner',review,{'productor:nombre_completo':'local'})).rejects.toThrow('cambió durante')
 memory.tables.productores[0]!.updated_at='v1'
 const staged=await prepareReviewedSurvey('owner',review,{'productor:nombre_completo':'local'})
 x.productor.telefono='nueva edición local'
 await queueSurvey('owner',x)
 await expect(queueSurvey('owner',staged,undefined,review.task)).rejects.toThrow('La copia local cambió')
 expect(memory.actions).toEqual([])
})
test('una evaluación conserva sólo los campos elegidos y si corresponde la foto pendiente',()=>{
 const x=sample(),ctx={productor:null,parcela:null,evaluacion:{...x.evaluacion,revision:3,nota_auditoria:'Nota actual',fecha_levantamiento:'2026-12-07',foto_registro:'foto/anterior'}}
 x.evaluacion.fecha_levantamiento='2026-12-09';x.evaluacion.nota_auditoria='Nota local';x.fotoRegistro={id:'local',blob:new Blob(['foto'])}
 expect(getReviewFields(x,ctx).map(f=>f.id)).toEqual(expect.arrayContaining(['evaluacion:nota_auditoria','evaluacion:fecha_levantamiento','evaluacion:foto_registro']))
 const staged=stageConflictReview(x,ctx,{'evaluacion:nota_auditoria':'actual','evaluacion:fecha_levantamiento':'local','evaluacion:foto_registro':'actual'})
 expect(staged.evaluacion).toMatchObject({revision:3,nota_auditoria:'Nota actual',fecha_levantamiento:'2026-12-09',foto_registro:'foto/anterior'})
 expect(staged.fotoRegistro).toBeNull()
 const usingPending=stageConflictReview(x,ctx,{'evaluacion:nota_auditoria':'actual','evaluacion:fecha_levantamiento':'local','evaluacion:foto_registro':'local'})
 expect(usingPending.fotoRegistro?.id).toBe('local')
})

test('permite conservar los adjuntos de suelo y residuos por separado durante un conflicto',()=>{
 const x=sample(),remote={productor:null,parcela:null,evaluacion:{...x.evaluacion,revision:3,adjunto_analisis_suelo:'anterior/suelo.pdf',adjunto_evaluacion_residuos:'anterior/residuos.pdf'}}
 const pending={id:'local',blob:new Blob(['pdf'],{type:'application/pdf'}),name:'informe.pdf'}
 x.adjuntosAnalisis={adjunto_analisis_suelo:pending,adjunto_evaluacion_residuos:pending}
 const choices={'evaluacion:adjunto_analisis_suelo':'local','evaluacion:adjunto_evaluacion_residuos':'actual'} as const
 expect(getReviewFields(x,remote).map(f=>f.id)).toEqual(expect.arrayContaining(Object.keys(choices)))
 const staged=stageConflictReview(x,remote,choices)
 expect(staged.adjuntosAnalisis?.adjunto_analisis_suelo?.name).toBe('informe.pdf')
 expect(staged.adjuntosAnalisis?.adjunto_evaluacion_residuos).toBeNull()
 expect(staged.evaluacion.adjunto_evaluacion_residuos).toBe('anterior/residuos.pdf')
})

test('sexo y el detalle opcional se conservan como una sola respuesta al conciliar',()=>{
 const x=sample()
 Object.assign(x.productor,{sexo:'otra_respuesta',sexo_otro:'Respuesta ficticia',updated_at:'previo'})
 const remote={productor:{...x.productor,sexo:'femenino' as const,sexo_otro:null,updated_at:'actual'},parcela:null,evaluacion:null}
 const changes=getReviewFields(x,remote)
 expect(changes.map(f=>f.id)).toEqual(['productor:sexo_declarado'])
 expect(stageConflictReview(x,remote,{'productor:sexo_declarado':'actual'}).productor).toMatchObject({sexo:'femenino',sexo_otro:null})
 expect(stageConflictReview(x,remote,{'productor:sexo_declarado':'local'}).productor).toMatchObject({sexo:'otra_respuesta',sexo_otro:'Respuesta ficticia'})
})
