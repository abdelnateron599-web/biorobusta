import {describe,expect,it} from 'vitest'
import {buildProducerFollowup} from './producerFollowup'
import {emptyV2} from './surveyV2'
import {ESLABONES,VACIO,type DatosProyecto,type Evaluacion} from './types'
import {nuevo} from './validation'

function fixtures(){
 const a=nuevo(),b=nuevo(),c=nuevo()
 Object.assign(a.productor,{nombre_completo:'Ana Ejemplo',codigo_productor:'PRO-001',territorio_id:'T1'})
 Object.assign(b.productor,{nombre_completo:'Beto Ejemplo',codigo_productor:'PRO-002',territorio_manual:{distrito:'Capira',corregimiento:'Cirí Grande',comunidad:'Las Gaitas',lugar_poblado:null}})
 Object.assign(c.productor,{nombre_completo:'Ceci Sin Finca',codigo_productor:'PRO-003'})
 Object.assign(a.parcela,{nombre_finca:'Finca Norte',eslabon_actual:ESLABONES[0]})
 Object.assign(b.parcela,{nombre_finca:'Finca Sur',eslabon_actual:ESLABONES[1]})
 const data:DatosProyecto={...VACIO,productores:[a.productor,b.productor,c.productor],parcelas:[a.parcela,b.parcela],
  territorios:[{id:'T1',distrito:'Capira',corregimiento:'Cirí Grande',comunidad:'Los Cañones',lugar_poblado:'Centro'}]}
 return {data,a,b,c}
}
const verified=(e:Evaluacion,overrides:Partial<Evaluacion>):Evaluacion=>({...e,estado_validacion:'validado',fecha_levantamiento:'2026-12-01',...overrides})

describe('seguimiento privado de productores',()=>{
 it('separa fincas de un mismo productor sin inferir su eslabón del corte o de un agregado',()=>{
  const {data,a,b}=fixtures()
  data.parcelas.push({...a.parcela,id:'second-farm',nombre_finca:'Finca Oeste',eslabon_actual:ESLABONES[3]})
  b.parcela.eslabon_actual=null
  data.evaluaciones=[verified(b.evaluacion,{estado_validacion:'borrador',eslabon_actual:ESLABONES[2]})]
  const actual=buildProducerFollowup(data)
  expect(actual.rows.map(r=>[r.farm,r.code,r.stage,r.commun])).toEqual([
   ['Finca Norte','PRO-001',ESLABONES[0],'Los Cañones'],
   ['Finca Oeste','PRO-001',ESLABONES[3],'Los Cañones'],
   ['Finca Sur','PRO-002',null,'Las Gaitas'],
  ])
  expect(actual.metrics).toEqual({producers:2,farms:3,byStage:{[ESLABONES[0]]:1,[ESLABONES[1]]:0,[ESLABONES[2]]:0,[ESLABONES[3]]:1},unassigned:1,withoutFarm:1})
 })
 it('prioriza el último movimiento oficial, luego la ficha y solo después el eslabón validado',()=>{
  const {data,a,b}=fixtures()
  b.parcela.eslabon_actual=null
  data.bitacora=[
   {id:'later',parcela_id:a.parcela.id,eslabon_anterior:ESLABONES[3],eslabon_nuevo:ESLABONES[1],evidencia_url:null,observacion:null,registrado_por:'test',fecha_cambio:'2026-12-03'},
   {id:'older',parcela_id:a.parcela.id,eslabon_anterior:ESLABONES[2],eslabon_nuevo:ESLABONES[3],evidencia_url:null,observacion:null,registrado_por:'test',fecha_cambio:'2026-12-02'},
  ]
  data.evaluaciones=[
   verified(a.evaluacion,{eslabon_actual:ESLABONES[2]}),
   verified(b.evaluacion,{eslabon_actual:ESLABONES[0]}),
   verified(b.evaluacion,{id:'later-cut',tipo_evaluacion:'final',fecha_levantamiento:'2026-12-04',eslabon_actual:null,registro_mida:'si'}),
  ]
  const rows=buildProducerFollowup(data).rows
  expect(rows.map(r=>r.stage)).toEqual([ESLABONES[1],ESLABONES[0]])
  expect(rows[1]?.statuses.sigap).toBe('confirmado')
 })
 it('usa el corte validado más reciente por fecha, no el borrador, la revisión ni la etiqueta final',()=>{
  const {data,a}=fixtures()
  const newer=verified(a.evaluacion,{id:'newer',fecha_levantamiento:'2026-12-04',analisis_suelo_nunca:true,analisis_suelo_12m:true,
   tiene_evaluacion_residuos:false,registro_mida:'en_tramite',encuesta_v2:{...emptyV2(),answers:{registro_agroindustrias:'no_aplica',registro_marca:'no'}},
   traba_subir_eslabon:'  Transporte  '})
  data.evaluaciones=[
   verified(a.evaluacion,{id:'older',tipo_evaluacion:'final',fecha_levantamiento:'2026-12-03',updated_at:'2026-12-31T15:00:00Z',revision:20,registro_mida:'si'}),
   verified(a.evaluacion,{id:'draft',tipo_evaluacion:'final',fecha_levantamiento:'2026-12-20',estado_validacion:'borrador',registro_mida:'si'}),
   verified(a.evaluacion,{id:'observed',tipo_evaluacion:'final',fecha_levantamiento:'2026-12-24',estado_validacion:'observado',registro_mida:'si'}),
   newer,
  ]
  expect(buildProducerFollowup(data).rows[0]).toMatchObject({
   cutLabel:expect.stringMatching(/^Línea base · .*2026$/u),limit:'Transporte',
   statuses:{suelo:'nunca',residuos:'pendiente',sigap:'en_tramite',agroindustrias:'no_aplica',marca:'pendiente'},
  })
 })
 it('conserva la falta de dato y distingue análisis antiguo, documentado y ausencia de evidencia',()=>{
  const {data,a,b}=fixtures()
  data.evaluaciones=[
   verified(a.evaluacion,{analisis_suelo_12m:false,adjunto_evaluacion_residuos:'privado/archivo',registro_mida:'cadena no reconocida',
    encuesta_v2:{...emptyV2(),answers:{registro_agroindustrias:'si',registro_marca:null}}}),
   verified(b.evaluacion,{id:'draft',estado_validacion:'borrador',analisis_suelo_12m:true,tiene_evaluacion_residuos:true,registro_mida:'si',traba_subir_eslabon:'Formalización'}),
  ]
  const [first,second]=buildProducerFollowup(data).rows
  expect(first?.statuses).toEqual({suelo:'desactualizado',residuos:'sin_dato',sigap:'sin_dato',agroindustrias:'confirmado',marca:'sin_dato'})
  expect(second).toMatchObject({cutLabel:null,limit:null,statuses:{suelo:'sin_dato',residuos:'sin_dato',sigap:'sin_dato',agroindustrias:'sin_dato',marca:'sin_dato'}})
 })
 it('ordena fechas reales antes de fechas inexistentes y resuelve empate con el corte final',()=>{
  const {data,a}=fixtures()
  data.evaluaciones=[
   verified(a.evaluacion,{id:'undated',fecha_levantamiento:'2026-02-31',tipo_evaluacion:'final',registro_mida:'no'}),
   verified(a.evaluacion,{id:'valid-initial',registro_mida:'no'}),
   verified(a.evaluacion,{id:'valid-final',tipo_evaluacion:'final',analisis_suelo_12m:true,tiene_evaluacion_residuos:true,registro_mida:'si',encuesta_v2:{...emptyV2(),answers:{registro_marca:'en_tramite'}}}),
  ]
  expect(buildProducerFollowup(data).rows[0]).toMatchObject({
   cutLabel:expect.stringMatching(/^Evaluación final · .*2026$/u),
   statuses:{suelo:'confirmado',residuos:'confirmado',sigap:'confirmado',agroindustrias:'sin_dato',marca:'en_tramite'},
  })
 })
})
