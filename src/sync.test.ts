import 'fake-indexeddb/auto'
import {test,expect,vi} from 'vitest'
const fixture=vi.hoisted(()=>({user:'owner',online:true,result:{error:null as null|{code:string;message:string}}, calls:[] as string[],uploads:[] as {bucket:string;path:string}[],payloads:[] as Record<string,unknown>[]}))
vi.mock('./supabaseClient',()=>({db:()=>({
 auth:{getSession:async()=>({data:{session:{user:{id:fixture.user}}},error:null})},
 storage:{from:(bucket:string)=>({upload:async(path:string)=>{fixture.uploads.push({bucket,path});return {error:null}}})},
 rpc:async(_name:string,p:{p_id:string;p_evaluacion:Record<string,unknown>})=>{fixture.calls.push(p.p_id);fixture.payloads.push(p.p_evaluacion);return fixture.result}
})}))
vi.stubGlobal('window',new EventTarget())
vi.stubGlobal('navigator',{get onLine(){return fixture.online}})
import {getQueue,queueSurvey,sync,removePending} from './syncService'
import {nuevo} from './validation'
test('desconectado conserva borrador, otro usuario no lo envía y la reconexión lo vacía una vez',async()=>{
 const record=nuevo();record.actualizarMaestro=false
 fixture.online=false;await queueSurvey('owner',record);await sync('owner')
 expect((await getQueue('owner')).length).toBe(1);expect(await getQueue('other')).toHaveLength(0);expect(fixture.calls).toHaveLength(0)
 fixture.online=true;fixture.user='other';await sync('owner');expect(fixture.calls).toHaveLength(0)
 fixture.user='owner';await sync('owner');await sync('owner')
 expect(fixture.calls).toEqual([record.evaluacion.id]);expect(await getQueue('owner')).toHaveLength(0)
})
test('un conflicto queda visible en la cola sin sobrescribir la evaluación remota',async()=>{
 const record=nuevo();record.actualizarMaestro=false
 await queueSurvey('owner',record)
 fixture.result={error:{code:'40001',message:'Revisión anterior'}}
 await sync('owner')
 const items=await getQueue('owner');expect(items[0]).toMatchObject({blocked:true,error:'Revisión anterior'})
 await removePending('owner',items[0]!.id);expect(await getQueue('owner')).toHaveLength(0)
})

test('un borrador incompleto se guarda localmente, no se envía, y al corregirse conserva el mismo identificador',async()=>{
 const record=nuevo();record.actualizarMaestro=false
 const issue={paso:0,field:'territorio',error:'El catálogo no está disponible.'}
 fixture.result={error:null}
 fixture.calls.length=0
 await queueSurvey('owner',record,issue);await sync('owner')
 const pending=(await getQueue('owner'))[0]!
 expect(pending).toMatchObject({blocked:true,issue});expect(fixture.calls).toHaveLength(0)
 record.productor.territorio_id='fake-only'
 await queueSurvey('owner',record);expect((await getQueue('owner'))[0]!.id).toBe(pending.id)
 await sync('owner');expect(fixture.calls).toEqual([record.evaluacion.id]);expect(await getQueue('owner')).toHaveLength(0)
})
test('un registro viejo con menos de 1 ha se detiene antes de escribir productor o finca',async()=>{
 const record=nuevo();record.parcela.superficie_total_cafe_ha=0.8
 fixture.calls.length=0
 await queueSurvey('owner',record);await sync('owner')
 const row=(await getQueue('owner'))[0]!
 expect(row).toMatchObject({blocked:true,issue:{paso:1,field:'superficie_total_cafe_ha'}})
 expect(fixture.calls).toHaveLength(0);await removePending('owner',row.id)
})

test('sube ambos adjuntos privados al sincronizar y conserva los pendientes al guardar sin ellos',async()=>{
 fixture.online=false;fixture.result={error:null};fixture.uploads.length=0;fixture.payloads.length=0
 const record=nuevo();record.actualizarMaestro=false;record.evaluacion.grados_brix=17.8
 const soil={id:crypto.randomUUID(),blob:new Blob(['soil'],{type:'application/pdf'}),name:'suelo.pdf'}
 const res={id:crypto.randomUUID(),blob:new Blob(['residue'],{type:'image/jpeg'}),name:'residuos.jpg'}
 await queueSurvey('owner',{...record,adjuntosAnalisis:{adjunto_analisis_suelo:soil,adjunto_evaluacion_residuos:res}})
 await queueSurvey('owner',record);await sync('owner')
 expect(fixture.uploads).toEqual([])
 expect((await getQueue('owner'))[0]?.data).toMatchObject({kind:'survey',value:{adjuntosAnalisis:{adjunto_analisis_suelo:{name:'suelo.pdf'},adjunto_evaluacion_residuos:{name:'residuos.jpg'}}}})
 fixture.online=true;await sync('owner')
 const base='owner/'+record.evaluacion.id
 const soilPath=base+'/adjunto_analisis_suelo/'+soil.id+'.pdf',resPath=base+'/adjunto_evaluacion_residuos/'+res.id+'.jpg'
 expect(fixture.uploads).toEqual([{bucket:'biorural-analisis',path:soilPath},{bucket:'biorural-analisis',path:resPath}])
 expect(fixture.payloads).toEqual([expect.objectContaining({adjunto_analisis_suelo:soilPath,adjunto_evaluacion_residuos:resPath,grados_brix:17.8})])
 expect(await getQueue('owner')).toHaveLength(0)
})
