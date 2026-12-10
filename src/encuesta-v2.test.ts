import {describe,expect,it} from 'vitest'
import {availableCherryForLot,blankWeight,cherryForProcessing,emptyV2,lastProcessedStage,money,normalizedQQ,operationTotal,saleTotal,saveFactors,stageState,stageTotal,summarize,validateV2,type SurveyV2,type Weight} from './surveyV2'
import {cerezaDisponible,mensajeCuadre,nuevo,validar} from './validation'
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
  const d=data();d.answers.qq_transporte=10;d.answers.tarifa_transporte=2;d.answers.conciliacion_procesamiento='detalle';d.answers.conciliacion_transporte='detalle'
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

it('150 qq de cereza procesada pueden rendir 70, 50 y 40 qq en etapas distintas y vender 30 qq tostados',()=>{
 const f=nuevo()
 Object.assign(f.productor,{codigo_productor:'BIO-150',nombre_completo:'Prueba sintética',territorio_id:'test'})
 Object.assign(f.parcela,{codigo_parcela:'PAR-150',nombre_finca:'Prueba sintética'})
 const v=emptyV2()
 v.lots=[{id:'l',code:'D-1',route:'despulpado',weights:{entrada:weight(150),despulpado:weight(85),secado:weight(70),pilado:weight(50),tostado:weight(40)}}]
 v.movements=[{id:'sale',lotId:'l',stage:'tostado',outlet:'Venta',weight:weight(30),destination:'Prueba',price:120}]
 Object.assign(f.evaluacion,{estado_validacion:'validado',eslabon_actual:'1_produccion_primaria',cosecha_cereza_qq:150,
  destino_procesamiento_qq:30,destino_venta_cereza_qq:0,destino_consumo_hogar_qq:0,destino_semilla_otros_qq:0,destino_perdidas_qq:0})
 f.evaluacion=summarize(f.evaluacion,saveFactors(v,[]),[])
 expect(f.evaluacion).toMatchObject({destino_procesamiento_qq:150,cosecha_cereza_qq:150,cosecha_pergamino_qq:70,cosecha_oro_qq:50,cosecha_tostado_qq:40,ingresos_ventas_total:3600})
 expect(validar(f,[])).toBeNull()
 expect(validateV2(v,true,f.evaluacion.destino_procesamiento_qq,0,[])).toBeNull()
 v.movements[0]!.weight=weight(41)
 expect(validateV2(v,true,150,0,[])).toMatchObject({step:6})
 f.evaluacion.destino_venta_cereza_qq=1
 expect(validar(f,[])).toMatchObject({paso:4,field:'destinos'})
})
it('suma entradas de ambas rutas, sin confundir una entrada desconocida con cero',()=>{
 const v=data(), f=nuevo()
 expect(cherryForProcessing(v,null,[])).toBe(14)
 v.lots[1]!.weights.entrada={...weight(40),unit:'Lata'}
 expect(cherryForProcessing(v,14,[])).toBeNull()
 expect(validateV2(v,true,14,0,[])).toMatchObject({step:4,error:expect.stringContaining('D-01')})
 expect(validateV2(v,false,14,0,[])).toBeNull()
 expect(cherryForProcessing(v,14,[{id:'a',unidad_nombre:'Lata',tipo_cafe:'cereza',factor_a_quintales:0.1}])).toBe(14)
 expect(summarize(f.evaluacion,emptyV2(),[]).destino_procesamiento_qq).toBe(0)
 f.evaluacion.destino_procesamiento_qq=14
 expect(summarize(f.evaluacion,emptyV2(),[]).destino_procesamiento_qq).toBe(14)
})

it('en 150 qq cosechados, 2 de consumo y 5 de pérdida antes de procesar dejan 143 qq para lotes',()=>{
 const f=nuevo()
 Object.assign(f.evaluacion,{cosecha_cereza_qq:150,destino_venta_cereza_qq:0,destino_consumo_hogar_qq:2,destino_semilla_otros_qq:0,destino_perdidas_qq:5})
 expect(cerezaDisponible(f.evaluacion)).toBe(143)
 expect(mensajeCuadre(7)).toContain('7 qq de cereza de más')
 expect(mensajeCuadre(-143)).toContain('Faltan 143')
 const v=data()
 expect(availableCherryForLot(v,'n',143,[])).toBe(139)
 v.lots[1]!.weights.entrada={...weight(4),unit:'Lata'}
 expect(availableCherryForLot(v,'n',143,[])).toBeNull()
 f.evaluacion.destino_venta_cereza_qq=null
 expect(cerezaDisponible(f.evaluacion)).toBeNull()
})
it('B/.180 de secado se conserva exacto como costo total; no se multiplica por 143 qq',()=>{
 const v=data()
 v.costs=[{id:'t',lotId:'n',operation:'Secado',state:'cereza',qq:143,rate:null,total:180}]
 expect(operationTotal(v.costs[0]!)).toBe(180)
 expect(validateV2(v,true,14,0,[])).toBeNull()
 expect(summarize(nuevo().evaluacion,v,[]).costo_monetario_total).toBe(180)
 expect(lastProcessedStage(v.lots[0]!)).toBe('pilado')
 expect(lastProcessedStage(v.lots[1]!)).toBe('tostado')
})
