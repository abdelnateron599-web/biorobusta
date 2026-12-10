import type {Answer,Technology} from '../surveyV2'
import {emptyV2} from '../surveyV2'
import {ESLABONES,ESLABON_LABEL,type Eslabon,type Evaluacion} from '../types'
import {Field,type Option} from './SurveyControls'

type Choice = readonly [code:string,label:string]
type StructuredTechnology=Technology & {horario_tipo?:Answer;horas_rango?:Answer}

const schedules=[
 ['madrugada','Madrugada · 12:00 a 5:59 a. m.'],['manana','Mañana · 6:00 a 11:59 a. m.'],
 ['tarde','Tarde · 12:00 a 5:59 p. m.'],['noche','Noche · 6:00 a 11:59 p. m.'],
 ['variable','Varía; no tiene un horario fijo'],['otro','Otro horario'],
] as const satisfies readonly Choice[]
const hourBands=[
 ['menos_1','Menos de 1 hora'],['entre_1_y_2','1 a 2 horas'],['mas_2_hasta_4','Más de 2 y hasta 4 horas'],
 ['mas_4_hasta_8','Más de 4 y hasta 8 horas'],['mas_8_hasta_24','Más de 8 horas'],
 ['otra','Otra: indicar un estimado numérico'],
] as const satisfies readonly Choice[]
const channelOptions=[
 ['directo','Directo al consumidor'],['asociacion_cooperativa','Asociación o cooperativa'],['intermediario','Intermediario'],
 ['comercio','Comercio (tienda, cafetería o restaurante)'],['otro','Otro canal'],['no_vende','No vende'],
] as const satisfies readonly Choice[]
const historicChannelNames:Record<string,string>={
 directo:'Directo',asociacion_cooperativa:'Asociación o cooperativa',intermediario:'Intermediario',comercio:'Comercio',otro:'Otro',no_vende:'No vende',
}
const marketOptions=[
 ['local','Local (comunidad o zona cercana)'],['nacional','Nacional (otras zonas de Panamá)'],['internacional','Internacional (fuera de Panamá)'],
 ['no_comercializa','No comercializa'],
] as const satisfies readonly Choice[]
const documentOptions=[
 ['tenencia_finca','Tenencia de la finca: título de propiedad, contrato de arrendamiento o constancia de posesión'],
 ['operacion_comercial','Operación comercial: aviso de operación u otro permiso de la actividad'],
 ['registro_sanitario','Registro sanitario o permiso sanitario del producto, si aplica'],
 ['registro_organizacion','Personería jurídica o inscripción de la asociación o cooperativa, si aplica'],
 ['otro','Otro documento'],['ninguno','No tiene documentos'],
] as const satisfies readonly Choice[]
const activityOptions:Choice[]=ESLABONES.map(k=>[k,ESLABON_LABEL[k]] as const)

const str=(v:unknown):string|null=>typeof v==='string'&&v.trim()?v:null
const displayChoice=(options:readonly Choice[],id:string)=>options.find(([key])=>key===id)?.[1]??id
const known=(options:readonly Choice[],id:unknown):id is string=>typeof id==='string'&&options.some(([key])=>key===id)
const stableList=(v:unknown):string[]=>Array.isArray(v)?[...new Set(v.filter((x):x is string=>typeof x==='string'&&!!x.trim()))]:[]
const selection=(options:readonly Choice[],v:unknown,fallback:string[]=[])=>Array.isArray(v)?stableList(v).filter(x=>known(options,x)):fallback
const updateAnswers=(e:Evaluacion,patch:Record<string,Answer>):Partial<Evaluacion>=>{
 const current=e.encuesta_v2??emptyV2()
 return {encuesta_v2:{...current,answers:{...current.answers,...patch}}}
}
export function toggleChoice(selected:string[],code:string,checked:boolean,exclusive?:string){
 if(!checked)return selected.filter(v=>v!==code)
 if(code===exclusive)return [code]
 return [...new Set([...selected.filter(v=>v!==exclusive),code])]
}
export function reorderChoice(selected:string[],index:number,step:-1|1){
 const target=index+step
 if(index<0||target<0||index>=selected.length||target>=selected.length)return selected
 const next=selected.slice()
 ;[next[index],next[target]]=[next[target]!,next[index]!]
 return next
}
function CheckChoiceGroup({label,options,selected,onChange,exclusive,field,error,help}:{label:string;options:readonly Choice[];selected:string[];onChange:(next:string[])=>void;exclusive?:string;field?:string;error?:string;help?:string}){
 return <fieldset tabIndex={field?-1:undefined} data-survey-field={field} className="min-w-0 sm:col-span-2">
  <legend className="font-semibold">{label}</legend>
  {help&&<p className="mb-1 text-sm text-slate-600">{help}</p>}
  <div className="mt-1 grid gap-1 sm:grid-cols-2">{options.map(([id,text])=><label key={id} className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-emerald-900/10 bg-white/70 px-3 py-2">
   <input className="size-4 shrink-0 accent-emerald-800" type="checkbox" checked={selected.includes(id)} onChange={ev=>onChange(toggleChoice(selected,id,ev.target.checked,exclusive))}/>
   <span className="break-words">{text}</span>
  </label>)}</div>
  {error&&<p className="mt-1 text-sm font-semibold text-red-800">{error}</p>}
 </fieldset>
}

export function connectionState(value:StructuredTechnology){
 const priorSchedule=str(value.horario)
 const storedHours=typeof value.horas==='number'&&Number.isFinite(value.horas)?value.horas:null
 return {
  schedule:known(schedules,value.horario_tipo)?value.horario_tipo:priorSchedule?'otro':null,
  hours:known(hourBands,value.horas_rango)?value.horas_rango:storedHours!==null?'otra':null,
  priorSchedule,storedHours,
 }
}
export function ConnectionChoices({value,onChange,error,scheduleError}:{value:StructuredTechnology;onChange:(next:StructuredTechnology)=>void;error?:string;scheduleError?:string}){
 const {schedule,hours,priorSchedule,storedHours}=connectionState(value)
 return <>
  <Field label="Horario habitual de conexión" kind="select" opts={[...schedules]} val={schedule} field="horario_tipo" onChange={q=>{
   const next=known(schedules,q)?q:null
   onChange({...value,horario_tipo:next,horario:next==='otro'?priorSchedule:null})
  }}/>
  {schedule==='otro'&&<Field label="¿En qué horario suele conectarse?" hint="Ejemplo: 6 a 8 p. m. entre semana." val={priorSchedule} field="horario" error={scheduleError} onChange={q=>onChange({...value,horario_tipo:'otro',horario:typeof q==='string'?q:null})}/>}
  <Field label="Tiempo aproximado de conexión al día" kind="select" opts={[...hourBands]} val={hours} field={hours==='otra'?'horas_rango':'horas'} hint="Marca el rango que mejor describe un día habitual." error={hours==='otra'?undefined:error} onChange={q=>{
   const next=known(hourBands,q)?q:null
   onChange({...value,horas_rango:next,horas:next==='otra'?storedHours:null})
  }}/>
  {hours==='otra'&&<Field label="Horas de conexión por día (estimado)" kind="number" min={0} max={24} step={0.25} val={storedHours} field="horas" error={error} hint="Entre 0 y 24. Por ejemplo, 1.5 para una hora y media." onChange={q=>onChange({...value,horas_rango:'otra',horas:typeof q==='number'?q:null})}/>}
 </>
}

export function salesChoiceState(e:Evaluacion){
 const a=e.encuesta_v2?.answers??{}
 const prior=str(e.canal_venta_principal)
 const priorCode=prior?Object.keys(historicChannelNames).find(k=>historicChannelNames[k]?.toLowerCase()===prior.toLowerCase())??'otro':null
 const priorMarket=known(marketOptions,e.mercado_actual)?e.mercado_actual:null
 return {
  channels:selection(channelOptions,a.canales_venta,priorCode?[priorCode]:[]),
  channelOther:str(a.canal_venta_otro)??(priorCode==='otro'&&prior!=='Otro'?prior:null),
  markets:selection(marketOptions,a.mercados_venta,priorMarket?[priorMarket]:[]),
 }
}
export function saveChannels(e:Evaluacion,channels:string[],other:string|null):Partial<Evaluacion>{
 const ids=selection(channelOptions,channels)
 return {
  ...updateAnswers(e,{canales_venta:ids,canal_venta_otro:ids.includes('otro')?other:null}),
  canal_venta_principal:ids[0]?historicChannelNames[ids[0]]??null:null,
 }
}
export function saveMarkets(e:Evaluacion,markets:string[]):Partial<Evaluacion>{
 const ids=selection(marketOptions,markets)
 return {
  ...updateAnswers(e,{mercados_venta:ids}),
  mercado_actual:ids.find(id=>id===e.mercado_actual)??ids[0]??null,
 }
}
export function SalesChoices({evaluation:e,onChange}:{evaluation:Evaluacion;onChange:(patch:Partial<Evaluacion>)=>void}){
 const {channels,channelOther,markets}=salesChoiceState(e)
 return <>
  <CheckChoiceGroup label="Canales que utiliza para vender café" options={channelOptions} selected={channels} onChange={next=>onChange(saveChannels(e,next,channelOther))} exclusive="no_vende" help="Marca todos los que utiliza. Si marca varios, pon primero el que usa más."/>
  {channels.length>1&&<ol className="min-w-0 space-y-2 rounded-xl bg-emerald-50 p-3 sm:col-span-2" aria-label="Orden de los canales de venta">
   {channels.map((id,i)=><li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="mr-auto break-words"><strong>{i+1}. {i===0?'Principal: ':''}</strong>{displayChoice(channelOptions,id)}</span>
    <button type="button" className="secondary min-h-11" disabled={i===0} aria-label={'Subir '+displayChoice(channelOptions,id)} onClick={()=>onChange(saveChannels(e,reorderChoice(channels,i,-1),channelOther))}>Subir</button>
    <button type="button" className="secondary min-h-11" disabled={i===channels.length-1} aria-label={'Bajar '+displayChoice(channelOptions,id)} onClick={()=>onChange(saveChannels(e,reorderChoice(channels,i,1),channelOther))}>Bajar</button>
   </li>)}
  </ol>}
  {channels.includes('otro')&&<Field label="¿Qué otro canal de venta utiliza?" val={channelOther} onChange={q=>onChange(saveChannels(e,channels,typeof q==='string'?q:null))}/>}
  <CheckChoiceGroup label="Mercados donde vende su café" options={marketOptions} selected={markets} onChange={next=>onChange(saveMarkets(e,next))} exclusive="no_comercializa" help="Marca todos los destinos que correspondan."/>
 </>
}

export function activityChoiceState(e:Evaluacion):Eslabon[]{
 const raw=e.encuesta_v2?.answers.eslabones_actividad
 return ESLABONES.filter(x=>Array.isArray(raw)?raw.includes(x):x===e.eslabon_actual)
}
export function saveActivities(e:Evaluacion,selected:string[],representative?:Eslabon):Partial<Evaluacion>{
 const ids=ESLABONES.filter(id=>selected.includes(id))
 const requested=representative??e.eslabon_actual
 return {
  ...updateAnswers(e,{eslabones_actividad:ids}),
  eslabon_actual:requested&&ids.includes(requested)?requested:ids.at(-1)??null,
 }
}
export function ActivityChoices({evaluation:e,onChange,error}:{evaluation:Evaluacion;onChange:(patch:Partial<Evaluacion>)=>void;error?:string}){
 const selected=activityChoiceState(e)
 const options:Option[]=activityOptions.filter(([id])=>selected.some(x=>x===id))
 return <>
  <CheckChoiceGroup label="Eslabones en los que participa durante esta evaluación" options={activityOptions} selected={selected} onChange={q=>onChange(saveActivities(e,q))} field="eslabon_actual" error={error} help="Marca todos los que correspondan. Esto no registra un avance en la bitácora de la cadena."/>
  {selected.length>1&&<Field label="Eslabón representativo de esta evaluación" kind="select" opts={options} val={e.eslabon_actual??selected.at(-1)??null} onChange={q=>{const chosen=selected.find(id=>id===q);if(chosen)onChange(saveActivities(e,selected,chosen))}} hint="Se usa en el resumen de esta evaluación. Los demás eslabones también quedan registrados."/>}
 </>
}

const legacyDocuments=(e:Evaluacion):Choice[]=>stableList(e.documentos_legales).filter(id=>!known(documentOptions,id)).map(id=>[id,id])
export function saveLegalDocuments(e:Evaluacion,selected:string[],other:string|null):Partial<Evaluacion>{
 const ids=selection([...documentOptions,...legacyDocuments(e)],selected)
 return {...updateAnswers(e,{documentos_legales_otro:ids.includes('otro')?other:null}),documentos_legales:ids}
}
export function LegalDocumentChoices({evaluation:e,onChange}:{evaluation:Evaluacion;onChange:(patch:Partial<Evaluacion>)=>void}){
 const codes=stableList(e.documentos_legales)
 const prior=legacyDocuments(e)
 const other=str(e.encuesta_v2?.answers.documentos_legales_otro)
 return <>
  <CheckChoiceGroup label="Documentos de respaldo de la finca o del negocio" options={[...documentOptions,...prior]} selected={codes} onChange={next=>onChange(saveLegalDocuments(e,next,other))} exclusive="ninguno" help="Indica qué documentos tiene. No escribas números de identificación ni adjuntes los documentos aquí. SIGAP y registro de marca se responden arriba."/>
  {codes.includes('otro')&&<Field label="¿Qué otro documento tiene?" val={other} onChange={q=>onChange(saveLegalDocuments(e,codes,typeof q==='string'?q:null))}/>}
 </>
}
