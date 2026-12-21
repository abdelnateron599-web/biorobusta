import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {ChainPosition,RecordsView,buildRecordsView,filterOfficialRecords,orderByChain} from './components/RecordsView'
import type {Task} from './syncService'
import {ESLABONES,VACIO,type DatosProyecto,type Estado,type Expediente,type TipoEvaluacion} from './types'
import {nuevo} from './validation'

function expediente(i:number){
 const x=nuevo()
 const n=String(i).padStart(3,'0')
 Object.assign(x.productor,{codigo_productor:'PRO-'+n,nombre_completo:'Café ficticio '+n,territorio_id:'T1'})
 Object.assign(x.parcela,{codigo_parcela:'PAR-'+n,nombre_finca:'Finca Robústica '+n})
 return x
}
const cut=(x:Expediente,tipo:TipoEvaluacion,estado:Estado,revision=1)=>({...x.evaluacion,id:x.evaluacion.id+':'+tipo,parcela_id:x.parcela.id,tipo_evaluacion:tipo,estado_validacion:estado,revision})
const task=(x:Expediente,id:string,pendingError?:string):Task=>({
 id,uid:'local-user',created:10,data:{kind:'survey',value:x},...(pendingError?{blocked:true,error:pendingError}:{})
})
const fixtures=(n:number)=>{
 const x=Array.from({length:n},(_,i)=>expediente(i+1))
 const data:DatosProyecto={...VACIO,productores:x.map(e=>e.productor),parcelas:x.map(e=>e.parcela),evaluaciones:x.flatMap((e,i)=>[
  cut(e,'inicial','validado'),...(i<5?[cut(e,'final','validado')]:[])
 ]),territorios:[{id:'T1',distrito:'Distrito ficticio',corregimiento:'Corregimiento ficticio',comunidad:'Comunidad Límite',lugar_poblado:'Lugar ficticio'}]}
 return {x,data}
}

describe('registro privado y pendientes de campo',()=>{
 it('cuenta cortes oficiales, no el envío local aunque su contenido diga validado',()=>{
  const {x,data}=fixtures(10)
  const localFinal={...x[5]!,evaluacion:cut(x[5]!,'final','validado')}
  const localOnly=expediente(25)
  const model=buildRecordsView(data,[task(localFinal,'r6'),task(localOnly,'r25','Área pendiente')])
  expect(model).toMatchObject({initials:10,finals:5,pairs:5})
  expect(model.official).toHaveLength(10)
  expect(model.local.map(r=>[r.task.id,r.isAlert])).toEqual([['r25',true],['r6',false]])
  expect(model.official.find(r=>r.parcela?.id===x[5]!.parcela.id)).toMatchObject({pendingCount:1})
  expect(filterOfficialRecords(model.official,'final')).toHaveLength(5)
  expect(filterOfficialRecords(model.official,'completos')).toHaveLength(5)
 })
 it('encuentra acentos, códigos combinados y borradores/observaciones de ambos cortes',()=>{
  const {x,data}=fixtures(10)
  data.evaluaciones.push(cut(x[5]!,'final','observado'),cut(x[6]!,'final','borrador'),cut(x[2]!,'inicial','observado',2))
  const rows=buildRecordsView(data,[]).official
  expect(filterOfficialRecords(rows,'observados').map(r=>r.productor?.codigo_productor)).toEqual(['PRO-003','PRO-006'])
  expect(filterOfficialRecords(rows,'borradores').map(r=>r.parcela?.codigo_parcela)).toEqual(['PAR-007'])
  expect(filterOfficialRecords(rows,'todos','PAR-001 ROBUSTICA LImite').map(r=>r.productor?.codigo_productor)).toEqual(['PRO-001'])
  expect(filterOfficialRecords(rows,'inicial')).toHaveLength(1)
  expect(filterOfficialRecords(rows,'completos')).toHaveLength(4)
 })
 it('conserva la evidencia sin ficha y muestra el expediente que no tiene parcela',()=>{
  const x=expediente(21)
  const model=buildRecordsView({...VACIO,productores:[x.productor]},[{
   id:'local-evidence',uid:'local-user',created:1,error:'Sin enviar',data:{kind:'chain',value:{parcelaId:'orphan',eslabon:'1_produccion_primaria',observacion:'Prueba',foto:new Blob(['prueba']),extension:'jpg'}}
  }])
  expect(model.pairs).toBe(0)
  expect(model.official[0]?.productor?.codigo_productor).toBe('PRO-021')
  expect(model.official[0]?.parcela).toBeUndefined()
  expect(model.local[0]).toMatchObject({title:'Evidencia de eslabón',name:'Evidencia sin ficha en este dispositivo',isAlert:true})
 })
 it('no ofrece abrir una ficha cuando falta el vínculo con el productor',()=>{
  const {x}=fixtures(1)
  const html=renderToStaticMarkup(<RecordsView data={{...VACIO,parcelas:[x[0]!.parcela]}} pending={[]} onOpenRecord={()=>{}} onOpenPending={()=>{}}/>)
  expect(html).toContain('Falta la ficha del productor')
  expect(html).not.toContain('Abrir ficha')
 })
 it('renderiza lista agrupada de cortes y anuncia el contexto sin conexión',()=>{
  const {x,data}=fixtures(10)
  const html=renderToStaticMarkup(<RecordsView data={data} pending={[task(x[6]!,'p7')]} online={false} onOpenRecord={()=>{}} onOpenPending={()=>{}} onNew={()=>{}}/>)
  expect(html).toContain('records-flow__list')
  expect(html).not.toContain('<table')
  for(const text of ['Ambos cortes validados','5 con final validada','Solo en este dispositivo','Sin conexión','1 cambio local','Nuevo productor','Abrir ficha de Café ficticio 007','Sin levantar'])expect(html).toContain(text)
 })
})

describe('barra de eslabón actual en Registros',()=>{
 it('marca solo el tramo actual y no convierte eslabones en un porcentaje',()=>{
  const html=renderToStaticMarkup(<ChainPosition stage={ESLABONES[2]}/>)
  expect(html).toContain('aria-label="Eslabón actual: Transformación')
  expect(html.match(/data-current="true"/g)).toHaveLength(1)
  expect(html).not.toContain('progressbar')
  const unknown=renderToStaticMarkup(<ChainPosition stage={null}/>)
  expect(unknown).toContain('Sin eslabón registrado')
  expect(unknown).not.toContain('data-current')
 })
 it('respeta bitácora, descarta borradores y ordena sin clasificados al final',()=>{
  const {x,data}=fixtures(4)
  data.parcelas[0]!.eslabon_actual=ESLABONES[1]
  data.parcelas[1]!.eslabon_actual=ESLABONES[0]
  data.bitacora.push({id:'anterior',parcela_id:x[0]!.parcela.id,eslabon_anterior:null,eslabon_nuevo:ESLABONES[1],evidencia_url:'privada',observacion:'Prueba',registrado_por:'prueba',fecha_cambio:'2026-11-01'},
    {id:'nuevo',parcela_id:x[0]!.parcela.id,eslabon_anterior:ESLABONES[1],eslabon_nuevo:ESLABONES[3],evidencia_url:'privada',observacion:'Prueba',registrado_por:'prueba',fecha_cambio:'2026-12-01'})
  data.evaluaciones=[cut(x[2]!,'inicial','validado'),{...cut(x[2]!,'final','borrador'),eslabon_actual:ESLABONES[3]}]
  data.evaluaciones[0]!.eslabon_actual=ESLABONES[2]
  const rows=buildRecordsView(data,[]).official
  expect(rows.map(r=>r.eslabon)).toEqual([ESLABONES[3],ESLABONES[0],ESLABONES[2],null])
  expect(orderByChain(rows,'avanzado').map(r=>r.eslabon)).toEqual([ESLABONES[3],ESLABONES[2],ESLABONES[0],null])
  expect(orderByChain(rows,'inicio').map(r=>r.eslabon)).toEqual([ESLABONES[0],ESLABONES[2],ESLABONES[3],null])
 })
})
