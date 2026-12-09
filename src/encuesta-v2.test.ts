import {describe,expect,it} from 'vitest'
import {blankWeight,emptyV2,money,normalizedQQ,saleTotal,saveFactors,stageState,stageTotal,summarize,validateV2,type SurveyV2,type Weight} from './surveyV2'
import {nuevo,validar} from './validation'
const weight=(amount:number):Weight=>({...blankWeight(),amount})
const data=():SurveyV2=>({ ...emptyV2(),lots:[
 {id:'n',code:'N-01',route:'natural',weights:{entrada:weight(10),secado:weight(7),pilado:weight(5),tostado:{...blankWeight(),status:'no_aplica'}}},
 {id:'d',code:'D-01',route:'despulpado',weights:{entrada:weight(4),despulpado:weight(3),secado:weight(2),pilado:weight(1),tostado:weight(.75)}}
]})
describe('encuesta BioRobusta v2',()=>{
 it('separa estados y no suma el mismo café entre etapas',()=>{
  expect(stageState('natural','secado')).toBe('cereza_seca')
  expect(stageState('despulpado','secado')).toBe('pergamino')
  expect(stageTotal(data(),undefined,'entrada',[])).toEqual({total:14,partial:false})
  expect(stageTotal(data(),'natural','secado',[])).toEqual({total:7,partial:false})
  expect(stageTotal(data(),undefined,'secado',[])).toEqual({total:9,partial:false})
  expect(stageTotal(data(),undefined,'pilado',[])).toEqual({total:6,partial:false})
  expect(stageTotal(data(),undefined,'tostado',[])).toEqual({total:.75,partial:false})
 })
 it('retiene unidad original sin equivalencia y evita prestar factores entre estados',()=>{
  const eq=[{id:'1',unidad_nombre:'Lata',tipo_cafe:'cereza' as const,factor_a_quintales:.1}]
  const w={...weight(10),unit:'Lata'}
  expect(normalizedQQ(w,'cereza',eq)).toBe(1)
  expect(normalizedQQ(w,'cereza_seca',eq)).toBeNull()
  const d=data();d.lots[0]!.weights.entrada=w
  expect(normalizedQQ(saveFactors(d,eq).lots[0]!.weights.entrada,'cereza',[])).toBe(1)
  expect(money(w.amount,30)).toBe(300)
 })
 it('calcula venta directa y venta en estado intermedio por separado',()=>{
  const d=data()
  d.movements=[
   {id:'v1',lotId:'directa',stage:'entrada',outlet:'Venta',weight:weight(10),destination:'Prueba',price:30},
   {id:'v2',lotId:'n',stage:'pilado',outlet:'Venta',weight:weight(3),destination:'Prueba',price:100},
  ]
  expect(saleTotal(d)).toBe(600)
  expect(validateV2(d,true,14,10,[])).toBeNull()
  expect(validateV2(d,true,14,8,[])).toMatchObject({step:6})
  d.movements[1]!.weight=weight(6)
  expect(validateV2(d,true,14,10,[])).toMatchObject({step:6})
 })
 it('no valida si el total de las rutas no cuadra con el destino procesamiento',()=>{
  expect(validateV2(data(),true,13,0,[])).toMatchObject({step:4})
  expect(validateV2(data(),false,13,0,[])).toBeNull()
 })
 it('proyecta costos del lote al resumen sin duplicar los rubros históricos',()=>{
  const x=nuevo();x.evaluacion.costos_desglose={insumos:20,procesamiento_secado:100,transporte:100}
  const d=data();d.answers.qq_transporte=10;d.answers.tarifa_transporte=2
  d.costs=[{id:'a',lotId:'n',operation:'Secado',state:'cereza',qq:10,rate:1},{id:'b',lotId:'n',operation:'Transporte final',state:'oro',qq:5,rate:3}]
  const result=summarize(x.evaluacion,d,[])
  expect(result.costos_desglose).toMatchObject({procesamiento_secado:10,transporte:35,insumos:20})
  expect(result.costo_monetario_total).toBe(65)
  expect(result.cosecha_pergamino_qq).toBe(2)
 })
 it('conserva un registro histórico sin reemplazar valores por cero',()=>{
  const x=nuevo();x.evaluacion.cosecha_oro_qq=20;x.evaluacion.ingresos_ventas_total=250
  expect(summarize(x.evaluacion,emptyV2(),[])).toMatchObject({cosecha_oro_qq:20,ingresos_ventas_total:250})
 })
 it('admite altitud negativa dentro del rango y rechaza más de 24 horas de conectividad',()=>{
  const x=nuevo();Object.assign(x.productor,{codigo_productor:'BIO-01',nombre_completo:'Ensayo',tecnologia_v2:{horas:25}})
  Object.assign(x.parcela,{codigo_parcela:'PAR-01',nombre_finca:'Ensayo',altitud_m:-3})
  expect(validar(x,[])).toMatchObject({paso:0})
  x.productor.tecnologia_v2={horas:2}
  expect(validar(x,[])).toBeNull()
 })
})
