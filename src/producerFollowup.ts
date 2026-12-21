import {ubicacionDeProductor} from './territorioManual'
import {ESLABONES,type Bitacora,type DatosProyecto,type Eslabon,type Evaluacion} from './types'

export const FOLLOWUP_CHECKS=['suelo','residuos','sigap','agroindustrias','marca'] as const
export type FollowupCheck=typeof FOLLOWUP_CHECKS[number]
export type FollowupStatus='confirmado'|'pendiente'|'nunca'|'desactualizado'|'en_tramite'|'no_aplica'|'sin_dato'
export const FOLLOWUP_LABELS:Record<FollowupCheck,string>={
 suelo:'Análisis de suelo',residuos:'Evaluación de residuos',sigap:'SIGAP / MIDA',agroindustrias:'Registro de Agroindustrias',marca:'Registro de marca',
}

export type ProducerFollowupRow={
 id:string;name:string;code:string;farm:string;stage:Eslabon|null;cutLabel:string|null;commun:string|null;
 statuses:Record<FollowupCheck,FollowupStatus>;limit:string|null;
}
export type ProducerFollowupMetrics={producers:number;farms:number;byStage:Record<Eslabon,number>;unassigned:number;withoutFarm:number}

const labelDate=new Intl.DateTimeFormat('es-PA',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const clean=(value:string|null|undefined)=>typeof value==='string'?value.trim()||null:null
const officialStage=(value:Eslabon|null|undefined)=>value&&ESLABONES.includes(value)?value:null
function evaluationDate(row:Evaluacion){
 const date=row.fecha_levantamiento
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null
 const value=new Date(`${date}T00:00:00Z`)
 return Number.isFinite(value.valueOf())&&value.toISOString().slice(0,10)===date?value:null
}
function compareCuts(a:Evaluacion,b:Evaluacion){
 const dayA=evaluationDate(a)?.valueOf()??-Infinity
 const dayB=evaluationDate(b)?.valueOf()??-Infinity
 if(dayA!==dayB)return dayA>dayB?1:-1
 if(a.tipo_evaluacion!==b.tipo_evaluacion)return a.tipo_evaluacion==='final'?1:-1
 if(a.revision!==b.revision)return a.revision>b.revision?1:-1
 return a.id.localeCompare(b.id)
}
function checkStatus(answer:unknown):FollowupStatus {
 switch(answer){
  case 'si':return 'confirmado'
  case 'no':return 'pendiente'
  case 'en_tramite':return 'en_tramite'
  case 'no_aplica':return 'no_aplica'
  default:return 'sin_dato'
 }
}
function evaluatedStatuses(e:Evaluacion|undefined):Record<FollowupCheck,FollowupStatus>{
 return {
  // The annual question is relative to the visit, not a measured expiration date.
  suelo:e?.analisis_suelo_nunca===true?'nunca':e?.analisis_suelo_12m===true?'confirmado':e?.analisis_suelo_12m===false?'desactualizado':'sin_dato',
  residuos:e?.tiene_evaluacion_residuos===true?'confirmado':e?.tiene_evaluacion_residuos===false?'pendiente':'sin_dato',
  sigap:checkStatus(e?.registro_mida),
  agroindustrias:checkStatus(e?.encuesta_v2?.answers?.registro_agroindustrias),
  marca:checkStatus(e?.encuesta_v2?.answers?.registro_marca),
 }
}
function cutLabel(e:Evaluacion|undefined){
 if(!e)return null
 const date=evaluationDate(e)
 return `${e.tipo_evaluacion==='final'?'Evaluación final':'Línea base'} · ${date?labelDate.format(date):'Sin fecha'}`
}

export function buildProducerFollowup(data:DatosProyecto):{rows:ProducerFollowupRow[];metrics:ProducerFollowupMetrics}{
 const producers=new Map(data.productores.map(row=>[row.id,row]))
 const territories=new Map(data.territorios.map(row=>[row.id,row]))
 const latest=new Map<string,Evaluacion>()
 const reportedStage=new Map<string,Evaluacion>()
 const latestMove=new Map<string,Bitacora>()
 for(const row of data.evaluaciones){
  if(row.estado_validacion!=='validado')continue
  const before=latest.get(row.parcela_id)
  if(!before||compareCuts(row,before)>0)latest.set(row.parcela_id,row)
  const stageBefore=reportedStage.get(row.parcela_id)
  if(officialStage(row.eslabon_actual)&&(!stageBefore||compareCuts(row,stageBefore)>0))reportedStage.set(row.parcela_id,row)
 }
 for(const move of data.bitacora){
  if(!officialStage(move.eslabon_nuevo))continue
  const before=latestMove.get(move.parcela_id)
  if(!before||move.fecha_cambio>before.fecha_cambio||(move.fecha_cambio===before.fecha_cambio&&move.id>before.id))latestMove.set(move.parcela_id,move)
 }
 const represented=new Set<string>()
 const byStage:Record<Eslabon,number>={
  '1_produccion_primaria':0,'2_postcosecha_beneficio':0,'3_transformacion_tostado':0,'4_comercializacion_agregacion':0,
 }
 let unassigned=0
 const rows:ProducerFollowupRow[]=[]
 for(const farm of data.parcelas){
  const producer=producers.get(farm.productor_id)
  if(!producer)continue
  represented.add(producer.id)
  const evaluation=latest.get(farm.id)
  // Match Registros: use the latest official move, then the parcel master,
  // then a validated reported eslabón. Never select the highest stage as progress.
  const stage=officialStage(latestMove.get(farm.id)?.eslabon_nuevo)??officialStage(farm.eslabon_actual)
   ??officialStage(reportedStage.get(farm.id)?.eslabon_actual)
  if(stage)byStage[stage]++
  else unassigned++
  rows.push({
   id:farm.id,name:producer.nombre_completo,code:producer.codigo_productor,farm:clean(farm.nombre_finca)??farm.codigo_parcela,stage,
   cutLabel:cutLabel(evaluation),commun:clean(ubicacionDeProductor(producer,territories)?.comunidad),
   statuses:evaluatedStatuses(evaluation),limit:clean(evaluation?.traba_subir_eslabon),
  })
 }
 rows.sort((a,b)=>a.name.localeCompare(b.name,'es-PA')||a.code.localeCompare(b.code,'es-PA')||a.farm.localeCompare(b.farm,'es-PA')||a.id.localeCompare(b.id))
 return {rows,metrics:{producers:represented.size,farms:rows.length,byStage,unassigned,withoutFarm:producers.size-represented.size}}
}
