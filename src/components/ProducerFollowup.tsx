import {useMemo,useRef,useState} from 'react'
import {ArrowRight,CheckCircle2,ClipboardList,Clock3,FileSearch,Flag,Search} from 'lucide-react'
import {buildProducerFollowup,FOLLOWUP_CHECKS,FOLLOWUP_LABELS} from '../producerFollowup'
import {ESLABONES,ESLABON_LABEL,type DatosProyecto,type Eslabon} from '../types'
import {ChainPosition} from './RecordsView'

type Row = ReturnType<typeof buildProducerFollowup>['rows'][number]
type Check = keyof Row['statuses']
type Status = Row['statuses'][Check]
type Attention = 'pendientes'|'tramite'|'sin_dato'
type FilterGroup = Attention|'confirmado'|'nunca'|'desactualizado'
type StageFilter = 'todos'|'sin_eslabon'|Eslabon
type CriteriaFilter = 'todos'|Check

const stages = ['Producción primaria','Postcosecha','Transformación','Comercialización'] as const
const attention: {id:Attention;label:string;description:string;icon:typeof Flag}[] = [
  {id:'pendientes',label:'Pendientes identificados',description:'Se reportó que falta o no se hizo dentro del periodo consultado.',icon:Flag},
  {id:'tramite',label:'En trámite',description:'Se reportó que el trámite ya se inició.',icon:Clock3},
  {id:'sin_dato',label:'Por confirmar',description:'Sin respuesta o sin un corte validado.',icon:FileSearch},
]
const statuses: Record<Status,string> = {
  confirmado:'Sí, reportado',pendiente:'No, reportado',nunca:'Nunca se ha realizado',
  desactualizado:'No en los últimos 12 meses',en_tramite:'En trámite',no_aplica:'No aplica',sin_dato:'Sin dato',
}
const tone: Record<Status,string> = {
  confirmado:'bg-emerald-100 text-emerald-950',pendiente:'bg-amber-100 text-amber-950',
  nunca:'bg-amber-100 text-amber-950',desactualizado:'bg-amber-100 text-amber-950',
  en_tramite:'bg-blue-100 text-blue-950',no_aplica:'bg-slate-100 text-slate-700',sin_dato:'bg-slate-100 text-slate-800',
}
const pending = new Set<Status>(['pendiente','nunca','desactualizado'])
const inGroup = (status:Status,group:FilterGroup) => group==='pendientes'?pending.has(status):status===(group==='tramite'?'en_tramite':group)
const groupLabel:Record<FilterGroup,string>={
 pendientes:'Pendientes identificados',tramite:'En trámite',sin_dato:'Sin dato',
 confirmado:'Sí, reportado',nunca:'Nunca se ha realizado',desactualizado:'No en los últimos 12 meses',
}
const normal = (input:string) => input.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es').trim()
const countBy = (rows: Row[], criteria: Check[], group: FilterGroup) =>
  rows.filter(row=>criteria.some(check=>inGroup(row.statuses[check],group))).length
const nLabel = (n:number,singular:string,plural:string) => n===1?'1 '+singular:n+' '+plural
const PAGE_SIZE = 24

export function filterFollowupRows(rows:Row[],input:{query:string;stage:StageFilter;check:CriteriaFilter;group:FilterGroup|null}) {
  const {query,stage,check,group}=input
  const terms=normal(query).split(/\s+/).filter(Boolean)
  const selectedChecks=check==='todos'?FOLLOWUP_CHECKS:[check]
  return rows.filter(row=>{
    if(stage!=='todos'&&(stage==='sin_eslabon'?row.stage!==null:row.stage!==stage))return false
    if(terms.length){
      const index=normal([row.name,row.code,row.farm,row.commun].filter(Boolean).join(' '))
      if(terms.some(term=>!index.includes(term)))return false
    }
    if(group)return selectedChecks.some(key=>inGroup(row.statuses[key],group))
    return check==='todos'||selectedChecks.some(key=>!['confirmado','no_aplica'].includes(row.statuses[key]))
  })
}

function StatusValue({check,status}:{check:Check;status:Status}){
 const label=check==='suelo'&&status==='confirmado'?'Sí, en los últimos 12 meses':statuses[status]
 return <span className={'inline-flex rounded-md px-2 py-1 text-xs font-semibold '+tone[status]}>{label}</span>
}

function FollowupCard({row,onOpen}:{row:Row;onOpen:(id:string)=>void}){
 return <li className="panel grid min-w-0 gap-4 !p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
  <div className="min-w-0">
   <p className="text-xs font-bold text-emerald-900 [overflow-wrap:anywhere]">{row.code||'Sin código'}</p>
   <h4 className="font-bold [overflow-wrap:anywhere]">{row.name||'Productor sin nombre'}</h4>
   <p className="mt-1 text-sm text-slate-600 [overflow-wrap:anywhere]">{[row.farm,row.commun].filter(Boolean).join(' · ')||'Sin nombre de finca ni comunidad'}</p>
   <ChainPosition stage={row.stage}/>
  </div>
  <div className="min-w-0">
   <p className="mb-2 text-xs font-semibold text-slate-600">Fuente: {row.cutLabel||'sin corte validado'}</p>
   <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
    {FOLLOWUP_CHECKS.map(key=><div key={key} className="min-w-0"><dt className="mb-1 text-xs font-semibold text-slate-700">{FOLLOWUP_LABELS[key]}</dt><dd><StatusValue check={key} status={row.statuses[key]}/></dd></div>)}
   </dl>
   {row.limit&&<p className="mt-3 text-sm text-slate-700 [overflow-wrap:anywhere]"><strong>Limitante reportada:</strong> {row.limit}</p>}
  </div>
  <button className="secondary min-h-11 self-start justify-self-start" type="button" onClick={()=>onOpen(row.id)} aria-label={'Abrir expediente de '+row.name+(row.farm?' · '+row.farm:'')}>Abrir expediente <ArrowRight size={16} aria-hidden="true"/></button>
 </li>
}

export function ProducerFollowup({data,onOpenRecord}:{data:DatosProyecto;onOpenRecord:(id:string)=>void}){
 const {rows,metrics}=useMemo(()=>buildProducerFollowup(data),[data])
 const [query,setQuery]=useState(''),[stage,setStage]=useState<StageFilter>('todos')
 const [criterion,setCriterion]=useState<CriteriaFilter>('todos'),[group,setGroup]=useState<FilterGroup|null>(null)
 const [limit,setLimit]=useState(PAGE_SIZE)
 const results=useRef<HTMLHeadingElement>(null)
 const stageOptions=[...ESLABONES.map((id,index)=>({id,label:stages[index]!,count:metrics.byStage[id]})),{id:'sin_eslabon' as const,label:'Sin eslabón',count:metrics.unassigned}]
 const summary=useMemo(()=>Object.fromEntries(FOLLOWUP_CHECKS.map(key=>[key,{
  pendientes:countBy(rows,[key],'pendientes'),tramite:countBy(rows,[key],'tramite'),sin_dato:countBy(rows,[key],'sin_dato'),
  confirmado:countBy(rows,[key],'confirmado'),nunca:countBy(rows,[key],'nunca'),desactualizado:countBy(rows,[key],'desactualizado'),
  na:rows.filter(row=>row.statuses[key]==='no_aplica').length,
 }])),[rows])
 const matches=useMemo(()=>filterFollowupRows(rows,{query,stage,check:criterion,group}),[rows,query,stage,criterion,group])
 const filtersActive=Boolean(query.trim()||stage!=='todos'||criterion!=='todos'||group)
 const visitResults=()=>results.current?.focus()
 const applyStage=(value:StageFilter)=>{setStage(value);setLimit(PAGE_SIZE);visitResults()}
 const applyGroup=(value:FilterGroup,key:CriteriaFilter='todos')=>{setGroup(group===value&&criterion===key?null:value);setCriterion(group===value&&criterion===key?'todos':key);setLimit(PAGE_SIZE);visitResults()}
 const reset=()=>{setQuery('');setStage('todos');setCriterion('todos');setGroup(null);setLimit(PAGE_SIZE)}
 return <section id="seguimiento-productores" className="dashboard-layout" aria-labelledby="seguimiento-productores-titulo">
  <header className="panel">
   <p className="eyebrow flex items-center gap-2"><ClipboardList size={16} aria-hidden="true"/> Acompañamiento técnico</p>
   <div className="section-heading mt-2"><h2 id="seguimiento-productores-titulo">Seguimiento por productor</h2></div>
   <p className="text-sm text-slate-700">Ubica a cada productor en la cadena del café y revisa qué le falta en cada finca.</p>
   <p className="mt-3 text-sm font-semibold text-emerald-900">{nLabel(metrics.producers,'productor','productores')} · {nLabel(metrics.farms,'finca','fincas')} · Una fila por finca</p>
   {metrics.withoutFarm>0&&<p className="mt-1 text-sm text-slate-600">{nLabel(metrics.withoutFarm,'productor sin finca registrada','productores sin finca registrada')}. Sus fichas se consultan en Registros.</p>}
  </header>

  <section aria-labelledby="seguimiento-eslabones">
   <div className="section-heading"><h3 id="seguimiento-eslabones" className="text-xl font-bold">Eslabón actual</h3></div>
   <p className="mb-3 text-sm text-slate-600">{metrics.farms-metrics.unassigned} de {metrics.farms} fincas con eslabón registrado. Los conteos no representan un porcentaje de avance.</p>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Filtrar por eslabón actual">
    {stageOptions.map((item,index)=><button type="button" key={item.id} aria-pressed={stage===item.id} aria-controls="seguimiento-resultados" onClick={()=>applyStage(stage===item.id?'todos':item.id)} className={'panel grid gap-1 text-left !p-3 hover:!border-emerald-800 '+(stage===item.id?'!border-emerald-900 !bg-emerald-50 ring-1 ring-emerald-900':'')}>
     <span className="text-xs font-semibold uppercase tracking-wide text-emerald-900">{index<ESLABONES.length?'Eslabón '+(index+1):'Por ubicar'}</span>
     <strong className="text-3xl leading-none tabular-nums">{item.count}</strong>
     <span className="mt-1 text-sm font-semibold">{item.label}</span>
    </button>)}
   </div>
  </section>

  <section aria-labelledby="seguimiento-atencion">
   <div className="section-heading"><h3 id="seguimiento-atencion" className="text-xl font-bold">Qué requiere atención</h3></div>
   <p className="mb-3 text-sm text-slate-600">Respuestas del último corte validado de cada finca. Una finca puede aparecer en más de un grupo. No son requisitos para todas las fincas ni confirman documentos oficialmente.</p>
   <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Filtrar por tipo de atención">
    {attention.map(({id,label,description,icon:Icon})=><button key={id} type="button" aria-pressed={group===id&&criterion==='todos'} aria-controls="seguimiento-resultados" onClick={()=>applyGroup(id)} className={'panel grid gap-2 text-left !p-3 hover:!border-emerald-800 '+(group===id&&criterion==='todos'?'!border-emerald-900 !bg-emerald-50 ring-1 ring-emerald-900':'')}>
     <span className="flex items-center gap-2 text-sm font-semibold"><Icon aria-hidden="true" size={18} className="shrink-0 text-emerald-800"/>{label}</span>
     <strong className="text-2xl tabular-nums">{nLabel(countBy(rows,[...FOLLOWUP_CHECKS],id),'finca','fincas')}</strong>
     <span className="text-xs text-slate-700">{description}</span>
    </button>)}
   </div>
  </section>

  <section className="panel" aria-labelledby="seguimiento-criterios">
   <div className="section-heading"><h3 id="seguimiento-criterios" className="text-lg font-bold">Análisis y documentos</h3></div>
   <p className="mb-3 text-sm text-slate-600">Selecciona un conteo para ver las fincas que corresponden. «Sin dato» no significa que falte el documento.</p>
   <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
    {FOLLOWUP_CHECKS.map(key=>{
     const counts=summary[key]!
     return <li key={key} className="rounded-xl border border-emerald-900/15 bg-white p-3">
      <h4 className="font-semibold">{FOLLOWUP_LABELS[key]}</h4>
      <p className="mt-1 text-xs text-slate-600">{metrics.farms-counts.sin_dato} de {metrics.farms} fincas con respuesta{key!=='suelo'&&key!=='residuos'?' · '+counts.na+' no aplica':''}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
       {([
        ['confirmado','Sí, reportado'],['pendientes','Pendientes'],['tramite','En trámite'],['sin_dato','Sin dato'],
        ['nunca','Nunca'],['desactualizado','No en los últimos 12 meses'],
       ] as const).filter(([id])=>key==='suelo'?id!=='pendientes'&&id!=='tramite':id!=='nunca'&&id!=='desactualizado'&&(id!=='tramite'||key!=='residuos')).map(([id,label])=><button key={id} type="button" aria-label={FOLLOWUP_LABELS[key]+': '+label+' ('+counts[id]+')'} aria-controls="seguimiento-resultados" aria-pressed={criterion===key&&group===id} onClick={()=>applyGroup(id,key)} className={'inline-flex min-h-10 items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold hover:border-emerald-800 '+(criterion===key&&group===id?'border-emerald-900 bg-emerald-50':'border-emerald-900/15 bg-slate-50')}>{id==='confirmado'&&<CheckCircle2 size={14} aria-hidden="true" className="shrink-0 text-emerald-800"/>}{label} <span className="tabular-nums">{counts[id]}</span></button>)}
      </div>
     </li>
    })}
   </ul>
  </section>

  <section id="seguimiento-resultados" aria-labelledby="seguimiento-resultados-titulo" className="grid min-w-0 gap-3">
   <div className="panel">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <h3 id="seguimiento-resultados-titulo" ref={results} tabIndex={-1} className="text-xl font-bold scroll-mt-24">Fincas y pendientes</h3>
     {filtersActive&&<button className="secondary min-h-11" type="button" onClick={reset}>Limpiar filtros</button>}
    </div>
    <label className="dashboard-search mt-3"><Search size={17} aria-hidden="true"/><span className="sr-only">Buscar productor, código, finca o comunidad</span><input className="input" type="search" placeholder="Nombre, código, finca o comunidad" value={query} onChange={e=>{setQuery(e.target.value);setLimit(PAGE_SIZE)}}/></label>
    <p role="status" className="mt-3 text-sm text-slate-700">
     {nLabel(matches.length,'finca','fincas')}
     {stage!=='todos'?' · '+(stage==='sin_eslabon'?'Sin eslabón':ESLABON_LABEL[stage]):''}
     {criterion!=='todos'?' · '+FOLLOWUP_LABELS[criterion]:''}
     {group?' · '+groupLabel[group]:''}
    </p>
   </div>
   {matches.length>0?<ul className="grid gap-3" aria-label="Fincas por productor">{matches.slice(0,limit).map(row=><FollowupCard key={row.id} row={row} onOpen={onOpenRecord}/>)}</ul>:
    <p className="panel text-sm text-slate-700">{rows.length?'No hay fincas para estos filtros.':'Todavía no hay fincas registradas para este seguimiento.'}</p>}
   {matches.length>limit&&<button type="button" className="secondary justify-self-start" onClick={()=>setLimit(n=>n+PAGE_SIZE)}>Mostrar más ({Math.min(limit,matches.length)} de {matches.length})</button>}
  </section>
 </section>
}
