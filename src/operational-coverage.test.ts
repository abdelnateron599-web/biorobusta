import {describe,it,expect} from 'vitest'
import {operationalCoverage} from './components/Dashboard'
import {emptyV2} from './surveyV2'

describe('indicadores de recursos y apoyo',()=>{
 it('distingue ausencia confirmada y respuesta no registrada',()=>{
  const records=[
   {encuesta_v2:{...emptyV2(),answers:{disponibilidad_agua:'falta_en_algun_momento'}},acceso_credito:true,asistencia_tecnica_12m:false},
   {encuesta_v2:{...emptyV2(),answers:{disponibilidad_agua:'todo_el_anio'}},acceso_credito:false,asistencia_tecnica_12m:true},
   {encuesta_v2:emptyV2(),acceso_credito:null,asistencia_tecnica_12m:null},
  ]
  expect(operationalCoverage(records)).toEqual({water:{yes:1,answered:2,total:3},credit:{yes:1,answered:2,total:3},assistance:{yes:1,answered:2,total:3}})
 })
})
