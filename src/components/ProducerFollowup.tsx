import {useMemo,useRef,useState} from 'react'
import {CheckCircle2,ChevronDown,ChevronRight,ClipboardList,Clock3,FileSearch,Flag,Search} from 'lucide-react'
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
 return <span className="records-flow__status" data-status={status}>{label}</span>
}

function FollowupRow({row,criterion,group,onOpen}:{row:Row;criterion:CriteriaFilter;group:FilterGroup|null;onOpen:(id:string)=>void}){
 const issues=FOLLOWUP_CHECKS.filter(check=>!['confirmado','no_aplica'].includes(row.statuses[check]))
 const preview=criterion!=='todos'?criterion:group?FOLLOWUP_CHECKS.find(check=>inGroup(row.statuses[check],group)):issues.find(check=>pending.has(row.statuses[check]))??issues.find(check=>row.statuses[check]==='en_tramite')??issues[0]
 return <li className="records-flow__row records-flow__row--followup">
  <div className="records-flow__identity">
   <p className="records-flow__kicker">{row.code||'Sin código'}</p>
   <h4>{row.name||'Productor sin nombre'}</h4>
   <p className="records-flow__caption">{[row.farm,row.commun].filter(Boolean).join(' · ')||'Sin nombre de finca ni comunidad'}</p>
  </div>
  <ChainPosition stage={row.stage}/>
  <div className="records-flow__preview">
   {!row.cutLabel?<p className="records-flow__caption">Por confirmar · sin corte validado</p>:
    preview?<p className="records-flow__caption"><strong>{FOLLOWUP_LABELS[preview]}:</strong> <StatusValue check={preview} status={row.statuses[preview]}/></p>:
    <p className="records-flow__caption">Sin pendientes en los criterios revisados</p>}
  </div>
  <button className="records-flow__action" type="button" onClick={()=>onOpen(row.id)} aria-label={'Abrir expediente de '+row.name+(row.farm?' · '+row.farm:'')}>Abrir expediente <ChevronRight size={17} aria-hidden="true"/></button>
  <details className="records-flow__disclosure records-flow__row-details">
   <summary>Ver análisis y documentos <ChevronDown size={15} aria-hidden="true"/></summary>
   <div className="records-flow__row-body">
    <p className="records-flow__caption">Fuente: {row.cutLabel||'sin corte validado'}</p>
    <dl className="records-flow__checks">
     {FOLLOWUP_CHECKS.map(key=><div key={key}><dt>{FOLLOWUP_LABELS[key]}</dt><dd><StatusValue check={key} status={row.statuses[key]}/></dd></div>)}
    </dl>
    {row.limit&&<p className="records-flow__caption"><strong>Limitante reportada:</strong> {row.limit}</p>}
   </div>
  </details>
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
 return <section id="seguimiento-productores" className="records-flow" aria-labelledby="seguimiento-productores-titulo">
  <header className="records-flow__header">
   <div className="min-w-0">
    <p className="eyebrow records-flow__eyebrow"><ClipboardList size={16} aria-hidden="true"/> Acompañamiento técnico</p>
    <h2 id="seguimiento-productores-titulo" className="records-flow__title">Seguimiento por productor</h2>
    <p className="records-flow__caption">Ubica a cada productor en la cadena del café y revisa qué le falta en cada finca.</p>
    <p className="records-flow__results">{nLabel(metrics.producers,'productor','productores')} · {nLabel(metrics.farms,'finca','fincas')}</p>
    {metrics.withoutFarm>0&&<p className="records-flow__caption">{nLabel(metrics.withoutFarm,'productor sin finca registrada','productores sin finca registrada')}. Sus fichas se consultan en Registros.</p>}
   </div>
  </header>

  <div className="records-flow__followup-controls">
   <section aria-labelledby="seguimiento-eslabones">
    <h3 id="seguimiento-eslabones" className="records-flow__section-title">Eslabón actual</h3>
    <p className="records-flow__caption">{metrics.farms-metrics.unassigned} de {metrics.farms} fincas con eslabón registrado. Los conteos no representan un porcentaje de avance.</p>
    <div className="records-flow__options" role="group" aria-label="Filtrar por eslabón actual">
     {stageOptions.map((item,index)=><button type="button" key={item.id} aria-pressed={stage===item.id} aria-controls="seguimiento-resultados" onClick={()=>applyStage(stage===item.id?'todos':item.id)} className="records-flow__option records-flow__stage-option" data-stage={index<ESLABONES.length?index+1:0}>
      <span>{item.label}</span><strong className="tabular-nums">{item.count}</strong>
     </button>)}
    </div>
   </section>

   <details className="records-flow__disclosure records-flow__filterbox">
    <summary><Flag size={17} aria-hidden="true"/>Qué requiere atención <ChevronDown size={16} aria-hidden="true"/></summary>
    <div className="records-flow__filterbody">
     <p className="records-flow__caption">Datos del último corte validado. Una finca puede estar en varios grupos; estos datos no confirman documentos oficialmente.</p>
     <div className="records-flow__options" role="group" aria-label="Filtrar por tipo de atención">
      {attention.map(({id,label,description,icon:Icon})=><button key={id} type="button" title={description} aria-pressed={group===id&&criterion==='todos'} aria-controls="seguimiento-resultados" onClick={()=>applyGroup(id)} className="records-flow__option">
       <Icon aria-hidden="true" size={16}/>{label} <strong className="tabular-nums">{countBy(rows,[...FOLLOWUP_CHECKS],id)}</strong>
      </button>)}
     </div>
    </div>
   </details>

   <details className="records-flow__disclosure records-flow__filterbox">
    <summary><FileSearch size={17} aria-hidden="true"/>Análisis y documentos <ChevronDown size={16} aria-hidden="true"/></summary>
    <div className="records-flow__filterbody">
     <p className="records-flow__caption">Selecciona un conteo para ver las fincas correspondientes. «Sin dato» no significa que falte el documento.</p>
     <ul className="records-flow__criteria">
      {FOLLOWUP_CHECKS.map(key=>{
       const counts=summary[key]!
       return <li key={key}>
        <h4>{FOLLOWUP_LABELS[key]}</h4>
        <p className="records-flow__caption">{metrics.farms-counts.sin_dato} de {metrics.farms} fincas con respuesta{key!=='suelo'&&key!=='residuos'?' · '+counts.na+' no aplica':''}</p>
        <div className="records-flow__options">
         {([
          ['confirmado','Sí, reportado'],['pendientes','Pendientes'],['tramite','En trámite'],['sin_dato','Sin dato'],
          ['nunca','Nunca'],['desactualizado','No en los últimos 12 meses'],
         ] as const).filter(([id])=>key==='suelo'?id!=='pendientes'&&id!=='tramite':id!=='nunca'&&id!=='desactualizado'&&(id!=='tramite'||key!=='residuos')).map(([id,label])=><button key={id} type="button" aria-label={FOLLOWUP_LABELS[key]+': '+label+' ('+counts[id]+')'} aria-controls="seguimiento-resultados" aria-pressed={criterion===key&&group===id} onClick={()=>applyGroup(id,key)} className="records-flow__option">{id==='confirmado'&&<CheckCircle2 size={14} aria-hidden="true"/>}{label} <strong className="tabular-nums">{counts[id]}</strong></button>)}
        </div>
       </li>
      })}
     </ul>
    </div>
   </details>
  </div>

  <section id="seguimiento-resultados" aria-labelledby="seguimiento-resultados-titulo" className="records-flow__followup-results">
   <div className="records-flow__toolbar">
    <div className="records-flow__results-header">
     <h3 id="seguimiento-resultados-titulo" ref={results} tabIndex={-1} className="records-flow__section-title">Fincas y pendientes</h3>
     {filtersActive&&<button className="records-flow__action" type="button" onClick={reset}>Limpiar filtros</button>}
    </div>
    <label className="dashboard-search block"><Search size={17} aria-hidden="true"/><span className="sr-only">Buscar productor, código, finca o comunidad</span><input className="input" type="search" placeholder="Nombre, código, finca o comunidad" value={query} onChange={e=>{setQuery(e.target.value);setLimit(PAGE_SIZE)}}/></label>
    <p role="status" className="records-flow__results">
     {nLabel(matches.length,'finca','fincas')}
     {stage!=='todos'?' · '+(stage==='sin_eslabon'?'Sin eslabón':ESLABON_LABEL[stage]):''}
     {criterion!=='todos'?' · '+FOLLOWUP_LABELS[criterion]:''}
     {group?' · '+groupLabel[group]:''}
    </p>
   </div>
   {matches.length>0?<ul className="records-flow__list" aria-label="Fincas por productor">{matches.slice(0,limit).map(row=><FollowupRow key={row.id} row={row} criterion={criterion} group={group} onOpen={onOpenRecord}/>)}</ul>:
    <p className="records-flow__empty">{rows.length?'No hay fincas para estos filtros.':'Todavía no hay fincas registradas para este seguimiento.'}</p>}
   {matches.length>limit&&<button type="button" className="secondary justify-self-start" onClick={()=>setLimit(n=>n+PAGE_SIZE)}>Mostrar más ({Math.min(limit,matches.length)} de {matches.length})</button>}
  </section>
 </section>
}
