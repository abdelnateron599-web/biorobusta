import {describe,it,expect} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {FieldCostCapture} from './components/FieldCostCapture'
import {SurveyForm} from './components/SurveyForm'
import {campoMoney,harvestLabor,harvestTransport,validateFieldCosts} from './fieldCosts'
import {emptyV2,financialDetail} from './surveyV2'
import {nuevo} from './validation'

describe('costos de campo',()=>{
 const mixed={jornales_cosecha_modalidad:'mixto',jornales_cosecha_personas_dia:3,jornales_cosecha_dias_persona:4,jornales_cosecha_tarifa_dia:15,jornales_cosecha_latas:30,jornales_cosecha_tarifa_lata:2}
 it('calcula por persona y día, por lata y ambos sin inventar montos',()=>{
  expect(campoMoney(3,4,15)).toBe(180)
  expect(harvestLabor(mixed,7)).toEqual({day:180,lata:60,total:240})
  expect(harvestLabor({...mixed,jornales_cosecha_tarifa_lata:null},7).total).toBeNull()
  expect(harvestLabor({...mixed,jornales_cosecha_modalidad:'lata'},7).total).toBe(60)
  expect(harvestLabor({...mixed,jornales_cosecha_modalidad:'dia'},7).total).toBe(420)
 })
 it('usa distancia y costo correspondientes; no suma el transporte viejo',()=>{
  const v=emptyV2(),e=nuevo().evaluacion
  v.answers={qq_transporte:10,tarifa_transporte:3,transporte_cosecha_km:20,transporte_cosecha_costo:40}
  expect(harvestTransport(v.answers)).toMatchObject({rate:2,cost:40})
  expect(financialDetail(v,e,[]).transporte).toEqual({total:40,complete:true,rows:1})
  v.answers.transporte_cosecha_costo=null
  expect(financialDetail(v,e,[]).transporte).toEqual({total:null,complete:false,rows:1})
  v.answers.transporte_cosecha_km=null
  expect(financialDetail(v,e,[]).transporte.total).toBe(30)
  expect(harvestTransport({transporte_cosecha_km:20,transporte_cosecha_costo:0}).rate).toBe(0)
  expect(harvestTransport({transporte_cosecha_km:0,transporte_cosecha_costo:10}).rate).toBeNull()
 })
 it('renderiza pago mixto y destaca costo por km',()=>{
  const html=renderToStaticMarkup(<FieldCostCapture evaluation={nuevo().evaluacion} answers={{...mixed,transporte_cosecha_km:20,transporte_cosecha_costo:40}} check={field=>({field})} setAnswers={()=>{}} setCost={()=>{}}/>)
  for(const label of ['Pago por jornalero por día en cosecha','Pago por lata recolectada','B/. 240','B/. 2/km'])expect(html).toContain(label)
 })
 it('enfoca el dato faltante sin bloquear un borrador',()=>{
  const e=nuevo().evaluacion
  const a={transporte_cosecha_km:12}
  expect(validateFieldCosts(a,e,e,true,4)?.field).toBe('transporte_cosecha_costo')
  expect(validateFieldCosts(a,e,e,false,4)).toBeNull()
 })
 it('pide detalle solo si declara crédito o reutilización; no repite autoconsumo monetario',()=>{
  const initial=nuevo()
  const e={...initial.evaluacion,acceso_credito:true,destino_aguas_mieles:'Tratamiento y reutilización'}
  expect(validateFieldCosts({},e,initial.evaluacion,true,5)?.field).toBe('reuso_aguas_mieles')
  expect(validateFieldCosts({},e,initial.evaluacion,true,6)?.field).toBe('credito_detalle')
  expect(validateFieldCosts({},e,e,true,6)).toBeNull()
  initial.evaluacion={...e,encuesta_v2:{...emptyV2(),answers:{credito_detalle:'Cooperativa',reuso_aguas_mieles:'Uso declarado'}}}
  const form=(paso:number)=>renderToStaticMarkup(<SurveyForm initial={initial} initialIssue={{paso,error:'Prueba'}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
  const sales=form(6)
  expect(sales).toContain('¿A qué créditos tiene acceso?')
  expect(sales).not.toContain('Valor estimado del autoconsumo')
  expect(form(5)).toContain('¿Cómo reutiliza las aguas mieles?')
 })
})
