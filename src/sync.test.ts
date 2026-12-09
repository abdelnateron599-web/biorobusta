import 'fake-indexeddb/auto'
import {test,expect,vi} from 'vitest'
const fixture=vi.hoisted(()=>({user:'owner',online:true,result:{error:null as null|{code:string;message:string}}, calls:[] as string[]}))
vi.mock('./supabaseClient',()=>({db:()=>({
 auth:{getSession:async()=>({data:{session:{user:{id:fixture.user}}},error:null})},
 rpc:async(_name:string,p:{p_id:string})=>{fixture.calls.push(p.p_id);return fixture.result}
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
