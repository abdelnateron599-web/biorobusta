import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {patchControlStatus,patchInputAnswers} from './components/InputApplication'
import {SurveyForm} from './components/SurveyForm'
import {emptyV2,summarize} from './surveyV2'
import {nuevo} from './validation'

function insumos(initial=nuevo()){
 return renderToStaticMarkup(<SurveyForm initial={initial} initialIssue={{paso:2,error:''}}
  territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
}
describe('Insumos del registro de productores',()=>{
 it('muestra solo la frecuencia del abono elegido; ofrece ambas y Trimestral al elegir Ambos',()=>{
  const x=nuevo()
  expect(insumos(x)).not.toContain('Frecuencia de aplicación de abono')
  x.evaluacion.tipo_abono='organico'
  expect(insumos(x)).toContain('Frecuencia de aplicación de abono orgánico')
  expect(insumos(x)).not.toContain('Frecuencia de aplicación de abono químico')
  x.evaluacion.tipo_abono='quimico'
  expect(insumos(x)).toContain('Frecuencia de aplicación de abono químico')
  expect(insumos(x)).not.toContain('Frecuencia de aplicación de abono orgánico')
  x.evaluacion.tipo_abono='ambos'
  Object.assign(x.evaluacion,patchInputAnswers(x.evaluacion,{insumos_frecuencia_organico:'Trimestral',insumos_frecuencia_quimico:'Mensual'}))
  const html=insumos(x)
  expect(html).toContain('Frecuencia de aplicación de abono orgánico')
  expect(html).toContain('Frecuencia de aplicación de abono químico')
  expect(html).toContain('<option value="Trimestral" selected="">Trimestral (cada 3 meses)</option>')
  expect(html).toContain('<option value="Mensual" selected="">Mensual</option>')
  expect(html).toContain('<option value="Cuatrimestral">Cuatrimestral (cada 4 meses)</option>')
  expect({...x.evaluacion.encuesta_v2?.answers}).toMatchObject({insumos_frecuencia_organico:'Trimestral',insumos_frecuencia_quimico:'Mensual'})
 })
 it('controla productos y frecuencia de plagas y enfermedades sin cruzar categorías',()=>{
  const x=nuevo(),e=x.evaluacion
  expect(insumos(x)).not.toContain('Productos usados para controlar plagas')
  Object.assign(e,patchControlStatus(e,'plagas',true))
  Object.assign(e,patchInputAnswers(e,{insumos_productos_plagas:['Producto P'],insumos_frecuencia_plagas:'Trimestral'}))
  let html=insumos(x)
  expect(html).toContain('Productos usados para controlar plagas')
  expect(html).toContain('Frecuencia de aplicación para plagas')
  expect(html).not.toContain('Productos usados para controlar enfermedades')
  Object.assign(e,patchControlStatus(e,'enfermedades',true))
  Object.assign(e,patchInputAnswers(e,{insumos_productos_enfermedades:['Producto E'],insumos_frecuencia_enfermedades:'Según monitoreo'}))
  html=insumos(x)
  expect(html).toContain('Productos usados para controlar enfermedades')
  expect(html).toContain('Producto P')
  expect(html).toContain('Producto E')
  Object.assign(e,patchControlStatus(e,'plagas',false))
  expect(e.encuesta_v2?.answers).toMatchObject({insumos_aplica_plagas:false,insumos_productos_plagas:null,
   insumos_frecuencia_plagas:null,insumos_aplica_enfermedades:true,insumos_productos_enfermedades:['Producto E'],insumos_frecuencia_enfermedades:'Según monitoreo'})
  expect(insumos(x)).not.toContain('Producto P')
 })
 it('retiene lo histórico sin prellenar ninguna frecuencia nueva ni pisar respuestas de la evaluación',()=>{
  const x=nuevo(),e=x.evaluacion
  Object.assign(e,{tipo_abono:'ambos',frecuencia_aplicacion:'Quincenal',productos_control:['Producto sin clasificar'],
   encuesta_v2:{...emptyV2(),answers:{otros_insumos_finca:['Otros'],otros_insumos_detalle:'Bolsas'}}})
  const html=insumos(x)
  expect(html).toContain('Datos anteriores sin separar')
  expect(html).toContain('Producto sin clasificar')
  expect(html).not.toContain('<option value="Quincenal" selected="">')
  Object.assign(e,patchInputAnswers(e,{insumos_frecuencia_organico:'Trimestral'}))
  const saved=summarize(e,e.encuesta_v2!,[])
  expect(saved).toMatchObject({frecuencia_aplicacion:'Quincenal',productos_control:['Producto sin clasificar'],
   encuesta_v2:{answers:{otros_insumos_finca:['Otros'],otros_insumos_detalle:'Bolsas',insumos_frecuencia_organico:'Trimestral'}}})
 })
})
