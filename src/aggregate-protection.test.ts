import {expect,it} from 'vitest'
import {FINANCIAL_REVISION,emptyV2,reconcileFinancial,summarize,type SurveyV2} from './surveyV2'
import {getReviewFields,stageConflictReview} from './conflictReview'
import {nuevo} from './validation'

const baseline=()=>{
 const e=nuevo().evaluacion
 return {...e,revision:2,costo_monetario_total:220,ingresos_ventas_total:1000,destino_venta_cereza_qq:2,
  costos_desglose:{insumos:10,procesamiento_secado:150,empaque:40,transporte:20}}
}
const sample=():SurveyV2=>({
 ...emptyV2(),
 lots:[{id:'x',code:'LOT-001',route:'natural',weights:{}}],
 costs:[{id:'a',lotId:'x',operation:'Secado',state:'cereza',qq:1,rate:null,total:180}],
 movements:[{id:'b',lotId:'directa',stage:'entrada',outlet:'Venta',weight:{amount:2,unit:'Quintal',status:'medido',factor:1},price:200,destination:'Comprador ficticio'}],
})
it('muestra nuevos desgloses parciales por separado y conserva los montos al reabrir',()=>{
 const e=baseline(),v=sample()
 const model=reconcileFinancial(e,v,[])
 expect(model.items.procesamiento_secado).toMatchObject({prior:150,total:180,totalOfficial:150})
 expect(model.items.ventas).toMatchObject({prior:1000,total:400,totalOfficial:1000})
 const saved=summarize(e,v,[])
 expect(saved.costos_desglose).toEqual(e.costos_desglose)
 expect(saved.costo_monetario_total).toBe(220)
 expect(saved.ingresos_ventas_total).toBe(1000)
 const reopened=summarize({...saved,revision:3},structuredClone(saved.encuesta_v2!),[])
 expect(reopened).toMatchObject({costo_monetario_total:220,ingresos_ventas_total:1000,
  encuesta_v2:{answers:{conciliacion_procesamiento:'conservar',conciliacion_ventas:'conservar',[FINANCIAL_REVISION]:3}}})
})
it('solo reemplaza el rubro expresamente conciliado y no suma dos veces',()=>{
 const e=baseline(),v=sample()
 v.answers.conciliacion_procesamiento='detalle'
 v.answers.conciliacion_ventas='detalle'
 const out=summarize(e,v,[])
 expect(out).toMatchObject({costo_monetario_total:250,ingresos_ventas_total:400,costos_desglose:{insumos:10,procesamiento_secado:180,empaque:40,transporte:20}})
 expect(out.encuesta_v2?.answers[FINANCIAL_REVISION]).toBe(2)
 const next=structuredClone(out.encuesta_v2!)
 next.costs=[]
 next.movements[0]!.price=null
 const missing=summarize({...out,revision:3},next,[])
 expect(missing).toMatchObject({costo_monetario_total:250,ingresos_ventas_total:400,encuesta_v2:{answers:{conciliacion_procesamiento:'conservar',conciliacion_ventas:'conservar'}}})
})
it('mantiene un total independiente, incluso cero, hasta que se confirme su reemplazo',()=>{
 const e={...baseline(),costos_desglose:{}}
 expect(summarize(e,emptyV2(),[]).costo_monetario_total).toBe(220)
 expect(summarize({...e,costo_monetario_total:0},emptyV2(),[]).costo_monetario_total).toBe(0)
 const v=sample()
 const editing={...e,costos_desglose:{insumos:15}}
 expect(summarize(editing,v,[],e).costo_monetario_total).toBe(220)
 v.answers.conciliacion_total_costos='detalle'
 expect(summarize(editing,v,[],e).costo_monetario_total).toBe(195)
})
it('traslado final solo no borra el costo previo ni rubros ajenos',()=>{
 const e=baseline(),v=sample()
 v.costs=[{...v.costs[0]!,operation:'Transporte final',total:16}]
 const out=summarize(e,v,[])
 expect(out).toMatchObject({costo_monetario_total:220,costos_desglose:{transporte:20,empaque:40,procesamiento_secado:150}})
 v.answers.conciliacion_transporte='detalle'
 v.answers.qq_transporte=5
 v.answers.tarifa_transporte=2
 expect(summarize(e,v,[])).toMatchObject({costo_monetario_total:226,costos_desglose:{transporte:26,empaque:40,procesamiento_secado:150}})
})
it('venta parcial que no cubre la cereza declarada no sustituye el ingreso previo',()=>{
 const e={...baseline(),destino_venta_cereza_qq:10},v=sample()
 v.answers.conciliacion_ventas='detalle'
 expect(summarize(e,v,[]).ingresos_ventas_total).toBe(1000)
 expect(summarize({...e,ingresos_ventas_total:null},v,[]).ingresos_ventas_total).toBeNull()
 const zero=emptyV2()
 zero.answers.conciliacion_ventas='cero'
 zero.answers.conciliacion_procesamiento='cero'
 expect(summarize({...e,destino_venta_cereza_qq:0},zero,[])).toMatchObject({costo_monetario_total:70,ingresos_ventas_total:0})
 expect(summarize(e,zero,[]).ingresos_ventas_total).toBe(1000)
})
it('compara datos y totales como un grupo y renueva la marca al preparar sobre la revisión actual',()=>{
 const x=nuevo(),e={...baseline(),id:x.evaluacion.id,parcela_id:x.parcela.id}
 x.evaluacion=summarize(e,sample(),[])
 const current={...e,revision:3,cosecha_tostado_qq:x.evaluacion.cosecha_tostado_qq,ingresos_ventas_total:1400,encuesta_v2:emptyV2()}
 const remote={productor:null,parcela:null,evaluacion:current}
 expect(getReviewFields(x,remote).map(f=>f.id)).toEqual(['evaluacion:conciliacion_financiera'])
 const staged=stageConflictReview(x,remote,{'evaluacion:conciliacion_financiera':'actual'})
 expect(staged.evaluacion.encuesta_v2).toEqual(current.encuesta_v2)
 expect(staged.evaluacion.ingresos_ventas_total).toBe(1400)
 const local=stageConflictReview(x,remote,{'evaluacion:conciliacion_financiera':'local'})
 expect(local.evaluacion.encuesta_v2).toEqual(x.evaluacion.encuesta_v2)
 expect(local.evaluacion.ingresos_ventas_total).toBe(1000)
 expect(summarize(local.evaluacion,local.evaluacion.encuesta_v2!,[]).encuesta_v2?.answers[FINANCIAL_REVISION]).toBe(3)
})
