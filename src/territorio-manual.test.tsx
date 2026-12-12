import 'fake-indexeddb/auto'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,test,vi} from 'vitest'
import {SurveyForm} from './components/SurveyForm'
import {buildRecordsView,filterOfficialRecords} from './components/RecordsView'
import {getReviewFields,stageConflictReview} from './conflictReview'
import {getQueue,queueSurvey,removePending} from './syncService'
import {limpiarTerritorioManual,ubicacionDeProductor} from './territorioManual'
import {VACIO,type Territorio} from './types'
import {nuevo,validar} from './validation'

const catalogo:Territorio={id:'cat',distrito:'La Chorrera',corregimiento:'Corregimiento de ensayo',comunidad:'Comunidad de catálogo',lugar_poblado:'Lugar de catálogo'}
const manual={distrito:catalogo.distrito,corregimiento:catalogo.corregimiento,comunidad:'San Antonio número 2',lugar_poblado:null}
const record=()=>{
 const x=nuevo()
 Object.assign(x.productor,{codigo_productor:'PRO-111',nombre_completo:'Productor sintético'})
 Object.assign(x.parcela,{codigo_parcela:'PAR-111',nombre_finca:'Finca de ensayo'})
 x.evaluacion.estado_validacion='validado'
 return x
}
describe('Territorio escrito en la ficha',()=>{
 test('ofrece los cuatro campos editables aunque no haya catálogo',()=>{
  const x=record()
  x.productor.territorio_manual={distrito:'La Chorrera',corregimiento:'Barrio Balboa',comunidad:'San Antonio número 2',lugar_poblado:null}
  expect(validar(x,[],0)).toBeNull()
  const html=renderToStaticMarkup(<SurveyForm initial={x} territorios={[]} equivalencias={[]} online={false} onSave={async()=>{}} onClose={()=>{}}/>)
  for(const [id,value] of [['distrito','La Chorrera'],['corregimiento','Barrio Balboa'],['comunidad','San Antonio número 2'],['lugar_poblado','']]){
   expect(html).toMatch(new RegExp('<input [^>]*id="territorio-'+id+'"[^>]*value="'+value+'"'))
  }
 })
 test('acepta comunidad fuera de catálogo y no requiere lugar poblado',()=>{
  const x=record()
  x.productor.territorio_manual=manual
  expect(validar(x,[],0)).toBeNull()
  expect(ubicacionDeProductor(x.productor,new Map([[catalogo.id,catalogo]]))).toEqual(manual)
  expect(limpiarTerritorioManual({...manual,comunidad:'  San Antonio   número 2 ',lugar_poblado:'  '})).toEqual(manual)
  x.productor.territorio_manual={...manual,comunidad:'  '}
  expect(validar(x,[],0)?.field).toBe('comunidad_manual')
  x.productor.territorio_manual={...manual,lugar_poblado:'a'.repeat(121)}
  expect(validar(x,[],0)?.field).toBe('lugar_poblado_manual')
  x.productor.territorio_id=catalogo.id
  expect(validar(x,[],0)?.field).toBe('territorio')
 })
 test('conserva la ubicación manual al guardar sin red y reabrir el registro',async()=>{
  vi.stubGlobal('window',new EventTarget())
  const uid='tecnico-prueba',x=record()
  x.productor.territorio_manual=manual
  x.evaluacion.estado_validacion='borrador'
  try{
   await queueSurvey(uid,x)
   const [task]=await getQueue(uid)
   if(!task||task.data.kind!=='survey')throw Error('Falta el borrador de encuesta.')
   const html=renderToStaticMarkup(<SurveyForm initial={task.data.value} territorios={[catalogo]} equivalencias={[]} online={false} onSave={async()=>{}} onClose={()=>{}}/>)
   expect(html).toContain('value="San Antonio número 2"')
   expect(html).toContain('Lugar poblado (opcional)')
   expect(html).toContain('no es obligatorio')
   expect(task.blocked).toBeUndefined()
   await removePending(uid,task.id)
  }finally{vi.unstubAllGlobals()}
 })
 test('encuentra el registro privado por la comunidad escrita',()=>{
  const x=record()
  x.productor.territorio_manual=manual
  const rows=buildRecordsView({...VACIO,productores:[x.productor],parcelas:[x.parcela],territorios:[catalogo]},[]).official
  expect(filterOfficialRecords(rows,'todos','san antonio numero 2')).toHaveLength(1)
 })
 test('en un conflicto elige la ubicación completa sin mezclar catálogo y texto',()=>{
  const x=record()
  Object.assign(x.productor,{territorio_manual:manual,updated_at:'anterior'})
  const remoto={productor:{...x.productor,territorio_manual:null,territorio_id:catalogo.id,updated_at:'actual'},parcela:null,evaluacion:null}
  const spec=getReviewFields(x,remoto)
  expect(spec.map(f=>f.id)).toEqual(['productor:ubicacion_territorial'])
  const useRemote=stageConflictReview(x,remoto,{['productor:ubicacion_territorial']:'actual'})
  expect(useRemote.productor).toMatchObject({territorio_id:catalogo.id,territorio_manual:null})
  const useLocal=stageConflictReview(x,remoto,{['productor:ubicacion_territorial']:'local'})
  expect(useLocal.productor).toMatchObject({territorio_id:null,territorio_manual:manual})
 })
})
