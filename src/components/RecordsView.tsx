import {ubicacionDeProductor} from '../territorioManual'
import {useEffect,useId,useMemo,useRef,useState} from 'react'
import {ChevronDown,ChevronRight,ClipboardList,CloudOff,FileWarning,Plus,Search,SlidersHorizontal} from 'lucide-react'
import type {Task} from '../syncService'
import {ESLABONES,ESLABON_LABEL,type DatosProyecto,type Estado,type Evaluacion,type Parcela,type Productor,type TipoEvaluacion} from '../types'
import './records-flow.css'

type StageSort='avanzado'|'inicio'|'nombre'
type RecordsFilter='todos'|'inicial'|'final'|'observados'|'borradores'|'completos'|'pendientes'
type OfficialRecord={
 id:string;productor?:Productor;parcela?:Parcela;territorio?:ReturnType<typeof ubicacionDeProductor>
 inicial?:Evaluacion;final?:Evaluacion;eslabon:Parcela['eslabon_actual'];pendingCount:number;search:string
}
type PendingRecord={task:Task;name:string;code:string;title:string;search:string;isAlert:boolean}
type RecordsModel={official:OfficialRecord[];local:PendingRecord[];initials:number;finals:number;pairs:number}
export type RecordsViewProps={
 data:DatosProyecto
 pending:readonly Task[]
 onOpenRecord:(parcelaId:string)=>void
 onOpenPending:(task:Task)=>void
 onNew?:()=>void
 online?:boolean
 startInQueue?:boolean
}
const clean=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').trim()
const valid=(e?:Evaluacion)=>e?.estado_validacion==='validado'
const completed=(r:OfficialRecord)=>valid(r.inicial)&&valid(r.final)
const byDate=(e:Evaluacion)=>e.updated_at||e.fecha_levantamiento||''
const terms=(parts:(string|undefined|null)[])=>clean(parts.filter(Boolean).join(' '))
const findText=(index:string,query:string)=>clean(query).split(/\s+/).every(token=>index.includes(token))
const cutLabel:Record<TipoEvaluacion,string>={inicial:'Evaluación inicial',final:'Evaluación final'}
const statusLabel:Record<Estado,string>={validado:'Validada',borrador:'Borrador',observado:'Observada'}
const recordFilters:readonly {id:RecordsFilter;label:string}[]=[
 {id:'todos',label:'Todos'},
 {id:'inicial',label:'Sin inicial validada'},
 {id:'final',label:'Sin final validada'},
 {id:'observados',label:'Con observaciones'},
 {id:'borradores',label:'Borradores'},
 {id:'completos',label:'Ambos cortes validados'},
 {id:'pendientes',label:'Sin enviar'},
]

/** Only server/cache records are eligible for coverage. Queue entries are a separate local overlay. */
export function buildRecordsView(data:DatosProyecto,pending:readonly Task[]):RecordsModel{
 const producers=new Map(data.productores.map(p=>[p.id,p]))
 const territories=new Map(data.territorios.map(t=>[t.id,t]))
 const evaluations=new Map<string,Evaluacion>()
 const history=new Map<string,DatosProyecto['bitacora'][number]>()
 const localByPlot=new Map<string,number>()
 for(const e of data.evaluaciones){
  const key=e.parcela_id+':'+e.tipo_evaluacion,prior=evaluations.get(key)
  if(!prior||e.revision>prior.revision||(e.revision===prior.revision&&byDate(e)>byDate(prior)))evaluations.set(key,e)
 }
 for(const event of data.bitacora){
  const before=history.get(event.parcela_id)
  if(!before||event.fecha_cambio>before.fecha_cambio||(event.fecha_cambio===before.fecha_cambio&&event.id>before.id))history.set(event.parcela_id,event)
 }
 const ownParcels=new Set(data.parcelas.map(p=>p.productor_id))
 const official:OfficialRecord[]=[]
 const add=(productor?:Productor,parcela?:Parcela)=>{
  const territorio=ubicacionDeProductor(productor,territories)
  const inicial=parcela?evaluations.get(parcela.id+':inicial'):undefined
  const final=parcela?evaluations.get(parcela.id+':final'):undefined
  const validated=[inicial,final].filter((r):r is Evaluacion=>valid(r)&&Boolean(r?.eslabon_actual))
   .sort((a,b)=>(b.fecha_levantamiento||'').localeCompare(a.fecha_levantamiento||''))
  const eslabon=(parcela?history.get(parcela.id)?.eslabon_nuevo??parcela.eslabon_actual:null)??validated[0]?.eslabon_actual??null
  official.push({id:parcela?'parcela:'+parcela.id:'productor:'+productor!.id,productor,parcela,territorio,inicial,final,eslabon,pendingCount:0,
   search:terms([productor?.nombre_completo,productor?.codigo_productor,parcela?.nombre_finca,parcela?.codigo_parcela,territorio?.distrito,territorio?.corregimiento,territorio?.comunidad,territorio?.lugar_poblado,eslabon?ESLABON_LABEL[eslabon]:null])})
 }
 for(const h of data.parcelas)add(producers.get(h.productor_id),h)
 for(const p of data.productores)if(!ownParcels.has(p.id))add(p)
 const officialPlots=new Map(official.filter(r=>r.parcela).map(r=>[r.parcela!.id,r]))
 const local=pending.map(task=>{
  const plot=task.data.kind==='survey'?task.data.value.parcela.id:task.data.value.parcelaId
  const main=officialPlots.get(plot)
  localByPlot.set(plot,(localByPlot.get(plot)??0)+1)
  const localRecord=task.data.kind==='survey'?task.data.value:undefined
  const p=localRecord?.productor??main?.productor, h=localRecord?.parcela??main?.parcela
  const name=p?.nombre_completo?.trim()||h?.nombre_finca?.trim()||(localRecord?'Borrador sin nombre':'Evidencia sin ficha en este dispositivo')
  const code=[p?.codigo_productor,h?.codigo_parcela].filter(Boolean).join(' · ')
  const title=localRecord?cutLabel[localRecord.evaluacion.tipo_evaluacion]:'Evidencia de eslabón'
  return {task,name,code,title,isAlert:!!(task.error||task.blocked),search:terms([main?.search,title,name,code,p?.nombre_completo,h?.nombre_finca])}
 }).sort((a,b)=>Number(b.isAlert)-Number(a.isAlert)||a.task.created-b.task.created)
 for(const r of official)if(r.parcela)r.pendingCount=localByPlot.get(r.parcela.id)??0
 official.sort((a,b)=>(a.productor?.nombre_completo||a.parcela?.nombre_finca||'').localeCompare(b.productor?.nombre_completo||b.parcela?.nombre_finca||'','es',{sensitivity:'base'})||a.id.localeCompare(b.id))
 return {official,local,initials:official.filter(r=>valid(r.inicial)).length,finals:official.filter(r=>valid(r.final)).length,pairs:official.filter(completed).length}
}

export function filterOfficialRecords(rows:OfficialRecord[],filter:Exclude<RecordsFilter,'pendientes'>,query=''){
 return rows.filter(r=>findText(r.search,query)&&(
  filter==='todos'||
  filter==='inicial'&&!valid(r.inicial)||
  filter==='final'&&!valid(r.final)||
  filter==='observados'&&[r.inicial,r.final].some(e=>e?.estado_validacion==='observado')||
  filter==='borradores'&&[r.inicial,r.final].some(e=>e?.estado_validacion==='borrador')||
  filter==='completos'&&completed(r)))
}

const chainShort=['Producción','Postcosecha','Transformación','Comercialización'] as const
const position=(stage:OfficialRecord['eslabon'])=>stage?ESLABONES.indexOf(stage):-1
export function orderByChain(rows:OfficialRecord[],order:StageSort){
 if(order==='nombre')return rows
 return [...rows].sort((a,b)=>{
  const left=position(a.eslabon),right=position(b.eslabon)
  if(left<0||right<0)return Number(left<0)-Number(right<0)
  return order==='avanzado'?right-left:left-right
 })
}
export function ChainPosition({stage}:{stage:OfficialRecord['eslabon']}){
 const selected=position(stage),label=selected<0?'Sin eslabón registrado':ESLABON_LABEL[ESLABONES[selected]!]
 return <div className="record-chain" data-stage={selected+1} role="img" aria-label={'Eslabón actual: '+label}>
  <div className="record-chain__track" aria-hidden="true">
   {chainShort.map((name,index)=><span key={name} className="record-chain__segment" data-current={index===selected?'true':undefined} title={name} />)}
  </div>
  <p className="record-chain__label">{label}</p>
 </div>
}

function CutLine({cut,value}:{cut:TipoEvaluacion;value?:Evaluacion}){
 const state=value?.estado_validacion
 return <span className="records-flow__cut" data-status={state??'sin_dato'}>
  <span>{cut==='inicial'?'Inicial':'Final'}</span><strong>{state?statusLabel[state]:'Sin levantar'}</strong>
 </span>
}

function OfficialRow({row,onOpen}:{row:OfficialRecord;onOpen:(id:string)=>void}){
 const {productor,parcela,territorio}=row
 return <li className="records-flow__row">
  <div className="records-flow__identity">
   <p className="records-flow__kicker">{[productor?.codigo_productor,parcela?.codigo_parcela].filter(Boolean).join(' · ')}</p>
   <h3>{productor?.nombre_completo||parcela?.nombre_finca||'Expediente sin nombre'}</h3>
   <p className="records-flow__caption">{[parcela?.nombre_finca,territorio?.comunidad||territorio?.distrito].filter(Boolean).join(' · ')||'Sin ubicación en la ficha'}</p>
  </div>
  <ChainPosition stage={row.eslabon}/>
  <div className="records-flow__cuts">
   <CutLine cut="inicial" value={row.inicial}/><CutLine cut="final" value={row.final}/>
   {row.pendingCount>0&&<span className="records-flow__queue-note"><CloudOff size={14} aria-hidden="true"/>{row.pendingCount===1?'1 cambio local':row.pendingCount+' cambios locales'}</span>}
  </div>
  {parcela&&productor?<button className="records-flow__action" type="button" onClick={()=>onOpen(parcela.id)} aria-label={'Abrir ficha de '+(productor.nombre_completo||parcela.nombre_finca||parcela.codigo_parcela)}>Abrir ficha <ChevronRight size={17} aria-hidden="true"/></button>:
  <p className="records-flow__caption">{parcela?'Falta la ficha del productor':'Sin parcela registrada'}</p>}
 </li>
}

function LocalRow({row,onOpen,online}:{row:PendingRecord;onOpen:(t:Task)=>void;online:boolean}){
 const survey=row.task.data.kind==='survey'
 const label=survey
  ? row.task.issue?'Ir a corregir':row.isAlert?(online?'Revisar envío':'Abrir copia local'):'Abrir borrador'
  : 'Ver envío pendiente'
 return <li className="records-flow__row records-flow__row--local">
  <div className="records-flow__identity">
   <p className="records-flow__kicker">{row.code||'Sin código'}</p>
   <h3>{row.name}</h3>
   <p className="records-flow__caption">{row.title} · <strong>{row.isAlert?'Requiere atención':'En espera de envío'}</strong></p>
   {row.task.error&&<p className="records-flow__alert" role="note">{row.task.issue?.error??row.task.error}</p>}
  </div>
  <button className="records-flow__action" type="button" onClick={()=>onOpen(row.task)} aria-label={label+': '+row.name}>{label}<ChevronRight size={17} aria-hidden="true"/></button>
 </li>
}

const pageSize=24
export function RecordsView({data,pending,onOpenRecord,onOpenPending,onNew,online=true,startInQueue=false}:RecordsViewProps){
 const [filter,setFilter]=useState<RecordsFilter>(()=>startInQueue?'pendientes':'todos'),[query,setQuery]=useState(''),[limit,setLimit]=useState(pageSize),[sort,setSort]=useState<StageSort>('avanzado')
 const model=useMemo(()=>buildRecordsView(data,pending),[data,pending])
 const filterId=useId(),localOnly=filter==='pendientes'
 const startHeading=useRef<HTMLHeadingElement>(null)
 useEffect(()=>{if(startInQueue)startHeading.current?.focus()},[startInQueue])
 const counts=useMemo(()=>Object.fromEntries(recordFilters.map(({id})=>[id,id==='pendientes'?model.local.filter(r=>findText(r.search,query)).length:filterOfficialRecords(model.official,id,query).length])),[model,query])
 const official=localOnly?[]:orderByChain(filterOfficialRecords(model.official,filter,query),sort)
 const local=localOnly?model.local.filter(r=>findText(r.search,query)):[]
 const total=localOnly?local.length:official.length
 const resultName=localOnly?(total===1?'cambio local':'cambios locales'):(total===1?'expediente':'expedientes')
 const select=(v:RecordsFilter)=>{setFilter(v);setLimit(pageSize)}
 return <section className="records-flow" aria-labelledby={filterId+'-title'}>
  <header className="records-flow__header">
   <div className="min-w-0">
    <p className="eyebrow records-flow__eyebrow"><ClipboardList size={16} aria-hidden="true"/>Seguimiento de campo</p>
    <h2 id={filterId+'-title'} tabIndex={-1} ref={startHeading} className="records-view__heading records-flow__title">{localOnly?'Registros sin enviar':'Registros'}</h2>
    <p className="records-flow__caption">{localOnly?(online?'Los cambios están en este dispositivo. Usa «Sincronizar» para enviarlos; si un cambio requiere atención, ábrelo y corrige lo indicado.':'Los cambios están en este dispositivo. Cuando vuelva la conexión podrán enviarse; si un cambio requiere atención, ábrelo y corrige lo indicado.'):'Consulta los expedientes y lo que falta en cada finca.'}</p>
   </div>
   {onNew&&<button className="button" type="button" onClick={onNew}><Plus size={17} aria-hidden="true"/>Nuevo productor</button>}
  </header>
  <div className="records-flow__overview" role="group" aria-label="Resumen de registros">
   <button type="button" onClick={()=>select('todos')}><strong>{model.official.length}</strong><span>Expedientes registrados<small>{model.initials} con inicial validada</small></span></button>
   <button type="button" onClick={()=>select('completos')}><strong>{model.pairs}<small> de {model.official.length}</small></strong><span>Ambos cortes validados<small>{model.finals} con final validada</small></span></button>
   <button type="button" onClick={()=>select('pendientes')}><strong>{model.local.length}</strong><span>Cambios sin enviar<small>Solo en este dispositivo</small></span></button>
  </div>
  <div className="records-flow__toolbar">
   <label className="dashboard-search block" htmlFor={filterId+'-search'}><Search size={17} aria-hidden="true"/><span className="sr-only">Buscar expedientes</span><input id={filterId+'-search'} className="input" type="search" placeholder="Nombre, código, finca o comunidad" value={query} onChange={e=>{setQuery(e.target.value);setLimit(pageSize)}}/></label>
   <details className="records-flow__disclosure records-flow__filterbox">
    <summary><SlidersHorizontal size={17} aria-hidden="true"/>Filtros y orden <span className="records-flow__filter-label">{recordFilters.find(x=>x.id===filter)?.label}</span><ChevronDown size={16} aria-hidden="true"/></summary>
    <div className="records-flow__filterbody">
     <div role="group" aria-label="Filtrar registros" className="records-flow__options">
      {recordFilters.map(({id,label})=><button key={id} className="records-flow__option" type="button" aria-pressed={id===filter} onClick={()=>select(id)}>{label} <span className="tabular-nums" aria-hidden="true">({counts[id]})</span></button>)}
     </div>
     {!localOnly&&<label className="records-flow__order"><span id={filterId+'-order'}>Ordenar por</span>
      <select className="input" aria-labelledby={filterId+'-order'} value={sort} onChange={e=>{setSort(e.target.value as StageSort);setLimit(pageSize)}}>
       <option value="avanzado">De comercialización a producción</option>
       <option value="inicio">De producción a comercialización</option>
       <option value="nombre">Nombre del productor</option>
      </select>
     </label>}
    </div>
   </details>
  </div>
  <p className="records-flow__results" role="status">{total} {resultName}{query.trim()?' para la búsqueda':''}{!online?' · Sin conexión: se muestran los datos guardados en este dispositivo.':''}</p>
  {total>0?<>
   {localOnly&&<p className="records-flow__queue-note"><CloudOff size={18} aria-hidden="true"/>Los cambios locales no se cuentan como cortes validados. Los expedientes registrados se consultan en «Todos».</p>}
   <ul aria-label={localOnly?'Cambios sin enviar':'Expedientes registrados'} className="records-flow__list">
    {localOnly?local.slice(0,limit).map(r=><LocalRow key={r.task.id} row={r} onOpen={onOpenPending} online={online}/>):official.slice(0,limit).map(r=><OfficialRow key={r.id} row={r} onOpen={onOpenRecord}/>)}
   </ul>
   {limit<total&&<button className="secondary justify-self-start" type="button" onClick={()=>setLimit(n=>n+pageSize)}>Mostrar más <span className="tabular-nums">({Math.min(limit,total)} de {total})</span></button>}
  </>:<div className="records-flow__empty"><FileWarning size={20} aria-hidden="true"/><p>{localOnly&&!query?'No hay cambios sin enviar en este dispositivo.':filter==='todos'&&!query?'Todavía no hay expedientes registrados.':'No hay coincidencias para este filtro.'}</p>{query&&<button type="button" className="records-flow__action" onClick={()=>{setQuery('');setLimit(pageSize)}}>Limpiar búsqueda</button>}</div>}
 </section>
}
