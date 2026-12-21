import type {Equivalencia,Evaluacion} from './types'
import {harvestTransport} from './fieldCosts'

export const routes=['natural','despulpado'] as const
export type Route=typeof routes[number]
export const routeLabel:Record<Route,string>={natural:'Natural',despulpado:'Despulpado'}
export const stages=['entrada','despulpado','secado','pilado','tostado'] as const
export type Stage=typeof stages[number]
export type StageState='cereza'|'cereza_seca'|'pergamino_humedo'|'pergamino'|'oro'|'tostado'
export type Weight={amount:number|null;unit:string;status:'medido'|'sin_dato'|'no_aplica';factor?:number|null}
export type Lot={id:string;code:string;route:Route;weights:Partial<Record<Stage,Weight>>}
export const outlets=['Venta','Siguiente etapa','Autoconsumo','Almacenaje','Pérdida','Semilla u otro'] as const
export type Outlet=typeof outlets[number]
export type Movement={id:string;lotId:string;stage:Stage;outlet:Outlet;weight:Weight;destination:string;price:number|null}
export const operations=['Secado','Despulpado','Pilado','Tostado','Empaque','Transporte final'] as const
export type Operation=typeof operations[number]
export type Cost={id:string;lotId:string;operation:Operation;state:StageState;qq:number|null;rate:number|null;total?:number|null}
export type Answer=string|string[]|number|boolean|null
export type Technology=Partial<Record<'dispositivos'|'conexion'|'horario'|'horario_tipo'|'horas'|'horas_rango'|'reuniones'|'plataformas'|'encuestas'|'qr'|'mensajes'|'llamadas'|'videollamadas',Answer>>
export type SurveyV2={answers:Record<string,Answer>;lots:Lot[];movements:Movement[];costs:Cost[]}
export const emptyV2=():SurveyV2=>({answers:{},lots:[],movements:[],costs:[]})
export const STAGE_LABEL:Record<Stage,string>={entrada:'Cereza de entrada',despulpado:'Salida de despulpado',secado:'Salida de secado',pilado:'Salida de pilado',tostado:'Salida de tostado'}
export const STATE_LABEL:Record<StageState,string>={cereza:'Cereza',cereza_seca:'Cereza seca',pergamino_humedo:'Pergamino húmedo',pergamino:'Pergamino seco',oro:'Oro',tostado:'Tostado'}
export const stageState=(route:Route,stage:Stage):StageState=>stage==='entrada'?'cereza':stage==='despulpado'?'pergamino_humedo':stage==='secado'?(route==='natural'?'cereza_seca':'pergamino'):stage==='pilado'?'oro':'tostado'
export const applicableStages=(route:Route)=>stages.filter(s=>s!=='despulpado'||route==='despulpado')
export const blankWeight=():Weight=>({amount:null,unit:'Quintal',status:'medido',factor:null})
export const round=(n:number,places=2)=>Number(n.toFixed(places))
export const displayNumber=(n:number|null)=>n===null?'Sin dato':new Intl.NumberFormat('es-PA',{maximumFractionDigits:4}).format(n)
export function factorFor(unit:string,state:StageState,eq:Equivalencia[]){
 if(unit.trim().toLowerCase()==='quintal')return 1
 // No usar el factor de cereza fresca o pergamino seco para estados distintos.
 return eq.find(x=>x.activo!==false&&x.tipo_cafe===state&&x.unidad_nombre.trim().toLowerCase()===unit.trim().toLowerCase())?.factor_a_quintales??null
}
export function normalizedQQ(w:Weight|undefined,state:StageState,eq:Equivalencia[]){
 if(!w||w.status!=='medido'||w.amount===null)return null
 const f=w.factor??factorFor(w.unit,state,eq)
 return f!==null&&Number.isFinite(f)&&f>0?round(w.amount*f,6):null
}
export const money=(quantity:number|null,price:number|null)=>quantity===null||price===null?null:round(quantity*price)
export const operationTotal=(c:Cost)=>'total' in c?(c.total==null?null:round(c.total)):money(c.qq,c.rate)
export const sumKnown=(ns:(number|null)[])=>ns.some(n=>n!==null)?round(ns.reduce<number>((sum,n)=>sum+(n??0),0),6):null
export function lastProcessedStage(lot:Lot):Stage{
 return [...applicableStages(lot.route)].reverse().find(s=>s!=='entrada'&&lot.weights[s]?.status==='medido'&&lot.weights[s]?.amount!=null)??'secado'
}
export function availableCherryForLot(v:SurveyV2,lotId:string,processingBudget:number|null,eq:Equivalencia[]):number|null{
 if(processingBudget===null||!Number.isFinite(processingBudget)||processingBudget<0)return null
 const others=v.lots.filter(l=>l.id!==lotId).map(l=>normalizedQQ(l.weights.entrada,'cereza',eq))
 if(others.some(x=>x===null||!validNumber(x)))return null
 const remaining=round(processingBudget-(sumKnown(others)??0),6)
 return remaining>=0?remaining:null
}
export const lookupLot=(v:SurveyV2,id:string)=>v.lots.find(l=>l.id===id)
export function stageTotal(v:SurveyV2,route:Route|undefined,stage:Stage,eq:Equivalencia[]){
 const rows=v.lots.filter(l=>(!route||l.route===route)&&applicableStages(l.route).includes(stage))
 const qty=rows.map(l=>normalizedQQ(l.weights[stage],stageState(l.route,stage),eq))
 const partial=rows.some((l,i)=>qty[i]===null&&l.weights[stage]?.status!=='no_aplica')
 return {total:sumKnown(qty),partial}
}
// Processing is a destination of fresh cherry, not a sum of outputs or sales.
export function cherryForProcessing(v:SurveyV2,previous:number|null,eq:Equivalencia[]):number|null{
 if(!v.lots.length)return previous??0
 if(v.lots.some(l=>!isUsableCherryEntry(l,eq)))return null
 return stageTotal(v,undefined,'entrada',eq).total
}
function isUsableCherryEntry(l:Lot,eq:Equivalencia[]){
 const n=normalizedQQ(l.weights.entrada,'cereza',eq)
 return n!==null&&validNumber(n)
}
export const saleTotal=(v:SurveyV2)=>sumKnown(v.movements.filter(x=>x.outlet==='Venta').map(x=>money(x.weight.amount,x.price)))
export function saveFactors(v:SurveyV2,eq:Equivalencia[]):SurveyV2{
 const remember=(w:Weight,state:StageState):Weight=>({...w,factor:w.status==='medido'?(w.factor??factorFor(w.unit,state,eq)):null})
 return {...v,lots:v.lots.map(l=>({...l,weights:Object.fromEntries(applicableStages(l.route).flatMap(s=>l.weights[s]?[[s,remember(l.weights[s]!,stageState(l.route,s))]]:[]))})),
  movements:v.movements.map(m=>({...m,weight:remember(m.weight,stageState(lookupLot(v,m.lotId)?.route??'natural',m.stage))}))}
}
export const FINANCIAL_FIELDS={
 procesamiento_secado:{key:'conciliacion_procesamiento',label:'Procesamiento y secado'},
 empaque:{key:'conciliacion_empaque',label:'Empaque'},
 transporte:{key:'conciliacion_transporte',label:'Transporte'},
 ventas:{key:'conciliacion_ventas',label:'Ingresos por ventas'},
} as const
export const TOTAL_COST_CHOICE='conciliacion_total_costos'
export const FINANCIAL_REVISION='conciliacion_revision'
export type FinancialItem=keyof typeof FINANCIAL_FIELDS
export type FinancialMode='conservar'|'detalle'|'cero'
const buckets=['procesamiento_secado','empaque','transporte'] as const
const finiteAmount=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<1e9
const fieldCost=(c:Cost):typeof buckets[number]=>c.operation==='Empaque'?'empaque':c.operation==='Transporte final'?'transporte':'procesamiento_secado'
const statedMode=(v:SurveyV2,key:string):FinancialMode|null=>{
 const mode=v.answers[key]
 return mode==='conservar'||mode==='detalle'||mode==='cero'?mode:null
}
const sumMoney=(amounts:unknown[]):number|null=>{
 const valid=amounts.filter(finiteAmount)
 return valid.length?round(valid.reduce((total,n)=>total+round(n),0)):null
}
type DetailAmount={total:number|null;complete:boolean;rows:number}
export function financialDetail(v:SurveyV2,e:Evaluacion,eq:Equivalencia[]):Record<FinancialItem,DetailAmount>{
 const cost=(field:typeof buckets[number])=>{
  const entries=v.costs.filter(c=>fieldCost(c)===field)
  const amounts=entries.map(operationTotal)
  const q=v.answers.qq_transporte,t=v.answers.tarifa_transporte
  const transport=harvestTransport(v.answers)
  if(field==='transporte'){
   if(transport.active)amounts.push(transport.cost)
   else if(q!=null||t!=null)amounts.push(finiteAmount(q)&&finiteAmount(t)?money(q,t):null)
  }
  return {total:sumMoney(amounts),rows:amounts.length,complete:amounts.length>0&&amounts.every(finiteAmount)&&entries.every(c=>finiteAmount(c.qq)&&!!lookupLot(v,c.lotId))}
 }
 const sales=v.movements.filter(x=>x.outlet==='Venta')
 const soldDirect=sumKnown(sales.filter(x=>x.lotId==='directa').map(x=>normalizedQQ(x.weight,'cereza',eq)))
 const direct=e.destino_venta_cereza_qq??0
 const recordedDirect=sales.filter(x=>x.lotId==='directa')
 const directCovered=direct<=0||(soldDirect!==null&&Math.abs(direct-soldDirect)<=0.01&&recordedDirect.every(x=>normalizedQQ(x.weight,'cereza',eq)!==null))
 return {procesamiento_secado:cost('procesamiento_secado'),empaque:cost('empaque'),transporte:cost('transporte'),ventas:{
  total:sumMoney(sales.map(x=>money(x.weight.amount,x.price))),rows:sales.length,complete:sales.length>0&&directCovered&&sales.every(x=>x.weight.status==='medido'&&finiteAmount(x.weight.amount)&&finiteAmount(x.price)&&!!x.destination.trim()&&!!x.weight.unit.trim()),
 }}
}
export function reconcileFinancial(e:Evaluacion,v:SurveyV2,eq:Equivalencia[],baseline:Evaluacion=e){
 const costs={...e.costos_desglose}
 const details=financialDetail(v,e,eq),answers={...v.answers}
 const items={} as Record<FinancialItem,DetailAmount&{prior:number|null;requested:FinancialMode;used:FinancialMode;totalOfficial:number|null}>
 for(const field of [...buckets,'ventas'] as const){
  const {key}=FINANCIAL_FIELDS[field]
  const detail=details[field]
  const prior=(field==='ventas'?baseline.ingresos_ventas_total:baseline.costos_desglose?.[field])??null
  const chosen=statedMode(v,key)
  const requested=chosen??(prior===null?'detalle':'conservar')
  const canBeZero=field!=='ventas'||(e.destino_venta_cereza_qq??0)<=0
  const validZero=canBeZero&&(!detail.rows||detail.complete&&detail.total===0)
  const used=requested==='detalle'&&!detail.complete||requested==='cero'&&!validZero?'conservar':requested
  const totalOfficial=used==='cero'?0:used==='detalle'?detail.total:prior
  // A removed last row does not mean zero. After saving an incomplete edit the archived
  // value stays protected until the technician explicitly reconciles the new breakdown.
  if(totalOfficial!==null||chosen!==null)answers[key]=used
  if(field!=='ventas'&&(totalOfficial!==null||field in costs))costs[field]=totalOfficial
  items[field]={...detail,prior,requested,used,totalOfficial}
 }
 const oldCostTotal=baseline.costo_monetario_total
 const oldBreakdown=sumMoney(Object.values(baseline.costos_desglose??{}))
 const calculatedCostTotal=sumMoney(Object.values(costs))
 const hasIndependentTotal=oldCostTotal!=null&&oldCostTotal!==oldBreakdown
 const requestedTotal=statedMode(v,TOTAL_COST_CHOICE)??(hasIndependentTotal?'conservar':'detalle')
 const keepTotal=oldCostTotal!=null&&(requestedTotal==='conservar'||calculatedCostTotal===null)
 const totalCost=keepTotal?oldCostTotal:calculatedCostTotal
 if(hasIndependentTotal||statedMode(v,TOTAL_COST_CHOICE)!==null)answers[TOTAL_COST_CHOICE]=keepTotal?'conservar':'detalle'
 // Only the updated form stamps the current base revision. A cached client that
 // carries yesterday's reconciliation answers cannot authorize a new replacement.
 if(FINANCIAL_REVISION in answers||totalCost!==null||Object.values(items).some(item=>item.rows||item.totalOfficial!==null))
  answers[FINANCIAL_REVISION]=baseline.revision
 return {costs,items,answers,totalCost,calculatedCostTotal,oldCostTotal,hasIndependentTotal,keepTotal,requestedTotal}
}
export function summarize(e:Evaluacion,v:SurveyV2,eq:Equivalencia[],baseline:Evaluacion=e):Evaluacion{
 const financial=reconcileFinancial(e,v,eq,baseline)
 const official=(stage:Stage,route?:Route)=>{const s=stageTotal(v,route,stage,eq);return s.partial?null:s.total}
 const processing=cherryForProcessing(v,e.destino_procesamiento_qq,eq)
 return {...e,encuesta_v2:{...v,answers:financial.answers},destino_procesamiento_qq:processing??e.destino_procesamiento_qq,costos_desglose:financial.costs,
  costo_monetario_total:financial.totalCost,ingresos_ventas_total:financial.items.ventas.totalOfficial,
  ...(v.lots.length?{cosecha_pergamino_qq:official('secado','despulpado'),cosecha_oro_qq:official('pilado'),cosecha_tostado_qq:official('tostado')}:{}),}
}
export const validNumber=(n:number|null)=>n===null||(Number.isFinite(n)&&n>=0&&n<1e9)
export function validateV2(v:SurveyV2,final:boolean,processQQ:number|null,saleCherryQQ:number|null,eq:Equivalencia[]):{step:number;error:string}|null{
 const err=(step:number,error:string)=>({step,error})
 if(v.lots.length>40||v.movements.length>100||v.costs.length>100)return err(4,'Este corte supera el máximo de 40 lotes, 100 salidas o 100 costos.')
 const values=[...v.lots.flatMap(l=>Object.values(l.weights).map(w=>w.amount)),...v.movements.flatMap(m=>[m.weight.amount,m.price]),...v.costs.flatMap(c=>[c.qq,c.rate,c.total??null])]
 if(values.some(n=>!validNumber(n)))return err(4,'Los pesos, costos y precios deben ser números válidos y no negativos.')
 const tQ=v.answers.qq_transporte,tR=v.answers.tarifa_transporte
 if([tQ,tR].some(k=>typeof k==='number'&&!validNumber(k)))return err(4,'Revisa los datos de transporte de cosecha.')
 if(!final)return null
 const names=v.lots.map(l=>l.code.trim().toLowerCase())
 if(names.some(n=>!n)||new Set(names).size!==names.length)return err(4,'Identifica cada lote con un código distinto.')
 if(v.lots.some(l=>l.weights.entrada?.status==='no_aplica'))return err(4,'En un lote, la entrada en cereza no puede marcarse “No aplica”.')
 const missing=v.lots.find(l=>!isUsableCherryEntry(l,eq))
 if(missing)return err(4,'Completa la cereza de entrada del lote '+missing.code+' en quintales o en una unidad con equivalencia aprobada. Los pesos de salida no sustituyen la entrada.')
 const entry=stageTotal(v,undefined,'entrada',eq)
 if(!v.lots.length&&(processQQ??0)>0)return err(4,'Hay cereza destinada a procesamiento. Agrega el lote e indica los quintales de cereza que entraron.')
 if(Math.abs((entry.total??0)-(processQQ??0))>0.01)return err(4,'Revisa el total de cereza al inicio de los lotes. No uses los pesos de despulpado, secado, pilado, tostado ni venta para este cuadre.')
 const checks=new Map<string,{m:Movement;lot:Lot|undefined;total:number}>()
 for(const m of v.movements){
  const lot=lookupLot(v,m.lotId), isDirect=m.lotId==='directa'
  if(!isDirect&&(!lot||!applicableStages(lot.route).includes(m.stage)))return err(6,'Hay una salida sin lote o etapa válida.')
  if(isDirect&&(m.outlet!=='Venta'||m.stage!=='entrada'))return err(6,'La salida directa solo registra ventas en cereza.')
  if(m.weight.amount===null||!m.weight.unit.trim()||!m.destination.trim()||(m.outlet==='Venta'&&m.price===null))return err(6,'Completa cantidad, unidad, destino y precio de cada venta o salida.')
  const qq=normalizedQQ(m.weight,stageState(lot?.route??'natural',m.stage),eq)
  if(qq!==null){const k=JSON.stringify([m.lotId,m.stage]);const prev=checks.get(k);checks.set(k,{m,lot,total:(prev?.total??0)+qq})}
 }
 for(const {m,lot,total} of checks.values()){
  const available=lot?normalizedQQ(lot.weights[m.stage],stageState(lot.route,m.stage),eq):saleCherryQQ
  if(available!==null&&total-available>0.01)return err(6,'Las salidas de un lote o de venta directa superan el peso disponible en ese mismo estado.')
 }
 for(const c of v.costs){
  const lot=lookupLot(v,c.lotId)
  if(!lot||c.qq===null||operationTotal(c)===null||(lot.route==='natural'&&c.operation==='Despulpado'))return err(5,'Completa lote, quintales trabajados y costo total o por quintal. La ruta natural no se despulpa.')
 }
 return null
}
