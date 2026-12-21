import {useId,useState,type ReactNode} from 'react'
import type {Equivalencia} from '../types'
import {STATE_LABEL,STAGE_LABEL,applicableStages,availableCherryForLot,blankWeight,displayNumber,lastProcessedStage,money,normalizedQQ,operationTotal,operations,outlets,routeLabel,routes,saleTotal,stageState,stageTotal,stages,sumKnown,type Cost,type Lot,type Movement,type Operation,type Outlet,type Stage,type StageState,type SurveyV2,type Weight} from '../surveyV2'

export type Value=string|boolean|number|string[]|null
export type Option=string|readonly [string,string]
type Kind='text'|'number'|'date'|'select'|'bool'|'list'|'memo'
export function Field({label,val,onChange,kind='text',opts=[],min=0,max,integer=false,disabled=false,hint,field,error,step}:{label:string;val:Value;onChange:(v:Value)=>void;kind?:Kind;opts?:Option[];min?:number;max?:number;integer?:boolean;disabled?:boolean;hint?:string;field?:string;error?:string;step?:number}){
 const id=useId(),raw=Array.isArray(val)?val.join(', '):val===null?'':String(val)
 const props={id,className:'input w-full min-w-0',disabled,'data-survey-field':field,'aria-invalid':error?true:undefined,'aria-describedby':[hint?id+'-hint':null,error?id+'-error':null].filter(Boolean).join(' ')||undefined}
 return <label className="block min-w-0 break-words font-medium" htmlFor={id}>{label}
 {kind==='bool'?<select {...props} value={raw} onChange={e=>onChange(e.target.value===''?null:e.target.value==='true')}><option value="">Sin dato</option><option value="true">Sí</option><option value="false">No</option></select>:
 kind==='select'?<select {...props} value={raw} onChange={e=>onChange(e.target.value||null)}><option value="">Selecciona</option>{opts.map(o=>{const [v,t]=typeof o==='string'?[o,o]:o;return <option key={v} value={v}>{t}</option>})}</select>:
 kind==='memo'?<textarea {...props} rows={3} value={raw} onChange={e=>onChange(e.target.value||null)} maxLength={1000}/>:
 kind==='list'?<input {...props} type="text" defaultValue={raw} onChange={e=>onChange(e.target.value.split(',').map(s=>s.trim()).filter(Boolean))} maxLength={900}/>:
 <input {...props} type={kind} value={raw} onChange={e=>onChange(kind==='number'?e.target.value===''?null:e.target.valueAsNumber:e.target.value||null)} min={kind==='number'?min:undefined} max={max} step={kind==='number'?step??(integer?1:'any'):undefined} inputMode={kind==='number'?integer?'numeric':'decimal':undefined} maxLength={240}/>}
 {error&&<small id={id+'-error'} className="mt-1 block font-semibold text-red-800">{error}</small>}
 {hint||kind==='list'?<small className="mt-1 block font-normal text-slate-600" id={id+'-hint'}>{hint??'Escribe los elementos separados por coma.'}</small>:null}</label>
}
export type RecordPrefix='PRO'|'PAR'|'LOT'
const numberPattern=/^[0-9]{1,6}$/
export function readRecordNumber(prefix:RecordPrefix,input:string):string|null{
 const text=input.trim().toUpperCase(),number=text.startsWith(prefix+'-')?text.slice(prefix.length+1):text
 return number===''&&text===''?'':numberPattern.test(number)?number:null
}
export function formatRecordCode(prefix:RecordPrefix,number:string):string{
 return numberPattern.test(number)&&Number(number)>0?prefix+'-'+String(Number(number)).padStart(3,'0'):''
}
export function canonicalRecordCode(prefix:RecordPrefix,code:string):string{
 const n=readRecordNumber(prefix,code)
 return n===null?'':formatRecordCode(prefix,n)
}
export function firstDuplicateLotCode(lots:Lot[]):{field:string;error:string}|null{
 const seen=new Set<string>()
 for(const [i,lot] of lots.entries()){
  const code=canonicalRecordCode('LOT',lot.code)||lot.code.trim().toUpperCase()
  if(!code)continue
  if(seen.has(code))return {field:'codigo_lote_'+i,error:'El código '+code+' ya se usa en otro lote de esta evaluación.'}
  seen.add(code)
 }
 return null
}
export function RecordCodeField({prefix,label,value,field,error,onChange}:{prefix:RecordPrefix;label:string;value:string;field?:string;error?:string;onChange:(code:string)=>void}){
 const id=useId(),[raw,setRaw]=useState<string|null>(null),[editing,setEditing]=useState(false),[invalid,setInvalid]=useState('')
 const code=canonicalRecordCode(prefix,value),legacy=!!value&&code!==value, inputId=id+'-number'
 if(legacy&&!editing)return <div className="min-w-0">
  <Field label={label} val={value} disabled onChange={()=>{}} hint="Se conserva el código anterior."/>
  <button type="button" data-survey-field={field} className="text-action" onClick={()=>{setRaw(null);setEditing(true)}}>Actualizar al formato {prefix}-</button>
  {error&&<p className="text-sm font-semibold text-red-800">{error}</p>}
 </div>
 const number=raw??(legacy?'':code.slice(prefix.length+1)),hint=invalid||error
 return <label htmlFor={inputId} className="block min-w-0 font-medium"><span id={id+'-name'}>{label}</span>
  <span className="relative block"><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-bold text-emerald-900">{prefix}-</span>
  <input id={inputId} className="input" style={{paddingInlineStart:'3.75rem'}} type="text" inputMode="numeric" autoComplete="off" value={number} data-survey-field={field} aria-labelledby={id+'-name'} autoFocus={legacy&&editing} aria-invalid={hint?true:undefined} aria-describedby={id+'-hint'} onBlur={()=>setRaw(null)}
   onChange={ev=>{
    const n=readRecordNumber(prefix,ev.target.value)
    if(n===null){setInvalid('Escribe entre 1 y 6 dígitos, sin letras ni símbolos. El código no cambió.');return}
    setRaw(n);setInvalid(n&&Number(n)===0?'El número debe ser mayor que cero.':'')
    const formatted=formatRecordCode(prefix,n)
    if(formatted||!legacy)onChange(formatted)
   }}/></span>
  <small id={id+'-hint'} className={hint?'mt-1 block font-semibold text-red-800':'mt-1 block font-normal text-slate-600'}>{hint||(code&&!legacy?'Código: '+code:'Escribe el número después del prefijo.')}</small>
 </label>
}
export function Section({title,children}:{title:string;children:ReactNode}){return <fieldset className="glass-surface survey-step my-4 min-w-0 p-3 sm:p-4"><legend className="px-2 text-base font-bold">{title}</legend><div className="grid min-w-0 gap-4 sm:grid-cols-2">{children}</div></fieldset>}
export function Choices({label,val,options,onChange}:{label:string;val:string[];options:string[];onChange:(v:string[])=>void}){
 const choices=[...new Set([...options,...val])];return <fieldset className="min-w-0 sm:col-span-2"><legend className="font-semibold">{label}</legend><div className="mt-1 grid gap-1 sm:grid-cols-2">{choices.map(o=><label key={o} className="flex min-h-11 items-center gap-2 rounded-lg border border-emerald-900/10 bg-white/70 px-3 py-2"><input className="size-4 shrink-0 accent-emerald-800" type="checkbox" checked={val.includes(o)} onChange={e=>onChange(e.target.checked?[...val,o]:val.filter(v=>v!==o))}/>{o}</label>)}</div></fieldset>
}
export const boxes="min-w-0 rounded-xl border border-emerald-900/10 bg-white/75 p-3 sm:col-span-2"
const fresh=()=>crypto.randomUUID()
function Remove({label,onClick}:{label:string;onClick:()=>void}){return <button type="button" className="secondary min-h-11" onClick={()=>{if(window.confirm(label+'?'))onClick()}}>{label}</button>}
export function WeightFields({value,state,eq,onChange,withStatus=true,amountLabel='Cantidad en la unidad original'}:{value:Weight;state:StageState;eq:Equivalencia[];onChange:(v:Weight)=>void;withStatus?:boolean;amountLabel?:string}){
 const units=[...new Set(['Quintal','Lata','Libra','Kilogramo','Saco','Balde',...eq.filter(x=>x.tipo_cafe===state&&x.activo!==false).map(x=>x.unidad_nombre),value.unit])].filter(Boolean)
 const qty=normalizedQQ(value,state,eq)
 return <div className="grid gap-2 sm:grid-cols-2">
 {withStatus&&<Field label="Estado del dato" kind="select" val={value.status} opts={[[ 'medido','Peso informado'],['sin_dato','Sin dato'],['no_aplica','No aplica']]} onChange={v=>onChange({...value,status:(v||'sin_dato') as Weight['status'],amount:v==='medido'?value.amount:null})}/>}
 {(!withStatus||value.status==='medido')&&<><Field label={amountLabel} kind="number" val={value.amount} onChange={amount=>onChange({...value,amount:amount as number|null})}/>
 <Field label="Unidad original" kind="select" opts={units} val={value.unit} onChange={unit=>onChange({...value,unit:String(unit??''),factor:null})}/>
 {value.amount!==null&&<p className="sm:col-span-2 text-sm" aria-live="polite">{qty===null?'Sin equivalencia aprobada para este estado. Se conserva el peso original.':displayNumber(qty)+' qq'}</p>}</>}
 </div>
}
export function LotsEditor({v,eq,patch,budget,issue}:{v:SurveyV2;eq:Equivalencia[];patch:(v:Partial<SurveyV2>)=>void;budget:number|null;issue?:{field?:string;error:string}|null}){
 const update=(id:string,changes:Partial<Lot>)=>patch({lots:v.lots.map(l=>l.id===id?{...l,...changes}:l)})
 return <><Section title="2. Registra los pesos por lote: natural y despulpado">
 <p className="sm:col-span-2">El peso de entrada es la cereza fresca antes de procesar. Cada salida registra el peso real después de esa etapa y puede ser menor. La cosecha solo se cuadra con las entradas de cereza, no con las salidas.</p>
 {v.lots.map((l,i)=>{const available=availableCherryForLot(v,l.id,budget,eq);return <div key={l.id} className={boxes}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Lote {i+1}{l.code?' · '+l.code:''}</h3><Remove label="Quitar lote" onClick={()=>patch({lots:v.lots.filter(t=>t.id!==l.id),movements:v.movements.filter(t=>t.lotId!==l.id),costs:v.costs.filter(t=>t.lotId!==l.id)})}/></div>
 <div className="grid gap-3 sm:grid-cols-2"><RecordCodeField label="Código de lote o tanda" prefix="LOT" value={l.code} field={'codigo_lote_'+i} error={issue?.field==='codigo_lote_'+i?issue?.error:undefined} onChange={code=>update(l.id,{code})}/><Field label="Ruta de procesamiento" kind="select" val={l.route} opts={routes.map(x=>[x,routeLabel[x]])} onChange={route=>{
  if(route!=='natural'&&route!=='despulpado'||route===l.route)return
  if((Object.keys(l.weights).length||v.movements.some(m=>m.lotId===l.id)||v.costs.some(c=>c.lotId===l.id))&&!window.confirm('¿Cambiar de ruta y reiniciar los pesos, salidas y costos de este lote?'))return
  patch({lots:v.lots.map(x=>x.id===l.id?{...x,route,weights:{}}:x),movements:v.movements.filter(m=>m.lotId!==l.id),costs:v.costs.filter(c=>c.lotId!==l.id)})
 }}/></div>
 <div className="mt-3 grid items-start gap-2 lg:grid-cols-2">{applicableStages(l.route).map((s)=><details key={s} open={s==='entrada'?true:undefined} className="min-w-0 rounded-lg border border-emerald-900/10 p-2"><summary className="cursor-pointer px-1 py-2 font-semibold">{STAGE_LABEL[s]}<span className="block text-xs text-slate-600">{STATE_LABEL[stageState(l.route,s)]}{l.weights[s]?.amount!=null?' · '+l.weights[s]?.amount+' '+l.weights[s]?.unit:''}</span></summary>
 {s==='entrada'&&available!==null&&Math.abs((normalizedQQ(l.weights.entrada,'cereza',eq)??-1)-available)>0.01&&<div className="my-2">
  <button type="button" className="secondary" onClick={()=>update(l.id,{weights:{...l.weights,entrada:{...blankWeight(),amount:available}}})}>Usar {displayNumber(available)} qq disponibles en este lote</button>
  <small className="mt-1 block text-slate-600">Úsalo solo si toda esa cereza entró a este lote. Si se repartió, indica el peso real de cada uno.</small>
 </div>}
 <WeightFields value={l.weights[s]??(s==='entrada'?blankWeight():{...blankWeight(),status:'sin_dato'})} state={stageState(l.route,s)} eq={eq} onChange={weight=>update(l.id,{weights:{...l.weights,[s]:weight}})}/></details>)}</div>
 </div>})}
 <button type="button" className="secondary min-h-11" disabled={v.lots.length>=40} onClick={()=>patch({lots:[...v.lots,{id:fresh(),code:'',route:'natural',weights:{}}]})}>Añadir lote</button>
 </Section><Section title="Totales por etapa">
 <p className="sm:col-span-2">Cada fila es independiente: no se suman etapas entre sí. En secado se muestran las dos rutas por separado y el total de la operación.</p>
 {stages.map(s=><div className={boxes} key={s}><strong>{STAGE_LABEL[s]}</strong><div className="mt-2 grid grid-cols-3 gap-2 text-sm">{[...routes,undefined].map((r,i)=>{const t=stageTotal(v,r,s,eq);return <div key={i}><span className="block text-slate-700">{r?routeLabel[r]:'Total'}</span>{t.total===null?'—':displayNumber(t.total)+' qq'}{t.partial&&<small className="block text-amber-800">Incompleto</small>}</div>})}</div></div>)}
 </Section></>
}
export function CostsEditor({v,patch}:{v:SurveyV2;patch:(v:Partial<SurveyV2>)=>void}){
 const update=(id:string,x:Partial<Cost>)=>patch({costs:v.costs.map(r=>r.id===id?{...r,...x}:r)})
 const changeMode=(c:Cost,totalMode:boolean)=>{
  if(totalMode){update(c.id,{total:operationTotal(c),rate:null});return}
  const {total,...base}=c
  patch({costs:v.costs.map(r=>r.id===c.id?{...base,rate:total!=null&&c.qq!==null&&c.qq>0?total/c.qq:null}:r)})
 }
 return <Section title="Costos por operación y por ruta">
 <p className="sm:col-span-2">Registra secado, procesamiento, empaque y transporte final por separado. Si vendió antes de una operación, no agregues ese costo. El transporte de cosecha se captura en el paso anterior.</p>
 {v.costs.map((c,i)=>{const lot=v.lots.find(l=>l.id===c.lotId);return <div className={boxes} key={c.id}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><strong>Costo {i+1}</strong><Remove label="Quitar costo" onClick={()=>patch({costs:v.costs.filter(x=>x.id!==c.id)})}/></div><div className="grid gap-3 sm:grid-cols-2">
 <Field label="Lote y ruta" kind="select" val={c.lotId} opts={v.lots.map((l,j)=>[l.id,(l.code||'Lote '+(j+1))+' · '+routeLabel[l.route]])} onChange={lotId=>update(c.id,{lotId:String(lotId??''),operation:'Secado',state:'cereza'})}/>
 <Field label="Operación" kind="select" val={c.operation} opts={operations.filter(x=>x!=='Despulpado'||lot?.route==='despulpado')} onChange={operation=>{if(operation)update(c.id,{operation:operation as Operation})}}/>
 <Field label="Estado del café que se trabajó" kind="select" val={c.state} opts={Object.entries(STATE_LABEL) as [StageState,string][]} onChange={state=>{if(state)update(c.id,{state:state as StageState})}}/>
 <Field label={['Transporte final','Empaque'].includes(c.operation)?'Quintales transportados o empacados':'Quintales que entraron a esta operación'} kind="number" val={c.qq} onChange={qq=>update(c.id,{qq:qq as number|null})}/>
 <Field label="¿Cómo conoce el costo?" kind="select" val={'total' in c?'total':'qq'} opts={[[ 'total','Costo total de la operación'],['qq','Tarifa por quintal']]} onChange={q=>{if(q)changeMode(c,q==='total')}}/>
 {'total' in c?<Field label="Costo total de la operación (B/.)" kind="number" val={c.total??null} hint="Ejemplo: total pagado en jornales para este secado." onChange={total=>update(c.id,{total:total as number|null})}/>:
 <Field label="Tarifa por quintal (B/.)" kind="number" val={c.rate} onChange={rate=>update(c.id,{rate:rate as number|null})}/>}
 <output className="self-end rounded-lg bg-emerald-50 p-3 font-semibold">Costo total: {operationTotal(c)===null?'—':'B/. '+displayNumber(operationTotal(c))}{'total' in c&&c.total!=null&&c.qq!=null&&c.qq>0&&<span className="block text-sm font-normal">B/. {displayNumber(c.total/c.qq)} por qq</span>}</output>
 </div></div>})}
 <button type="button" className="secondary min-h-11" disabled={!v.lots.length||v.costs.length>=100} onClick={()=>patch({costs:[...v.costs,{id:fresh(),lotId:v.lots[0]!.id,operation:'Secado',state:v.lots[0]?.route==='despulpado'?'pergamino_humedo':'cereza',qq:null,rate:null,total:null}]})}>Añadir costo por operación</button>
 <p className="self-center">Costos por operación: <strong>B/. {displayNumber(sumKnown(v.costs.map(operationTotal)))}</strong></p>
 </Section>
}
export function SalesEditor({v,eq,patch,processedOnly=false}:{v:SurveyV2;eq:Equivalencia[];patch:(v:Partial<SurveyV2>)=>void;processedOnly?:boolean}){
 const update=(id:string,x:Partial<Movement>)=>patch({movements:v.movements.map(r=>r.id===id?{...r,...x}:r)})
 const visible=processedOnly?v.movements.filter(m=>m.lotId!=='directa'&&m.stage!=='entrada'&&m.outlet==='Venta'):v.movements
 const add=()=>{
  const lot=v.lots[0];if(processedOnly&&!lot)return
  patch({movements:[...v.movements,{id:fresh(),lotId:processedOnly?lot!.id:'directa',stage:processedOnly?lastProcessedStage(lot!):'entrada',outlet:'Venta',weight:blankWeight(),price:null,destination:''}]})
 }
 return <Section title={processedOnly?'3. Registra lo que vendiste después de procesar':'Ventas y otras salidas por lote'}>
 <p className="sm:col-span-2">{processedOnly?'Puedes registrar aquí la venta en la etapa en que ocurrió. La misma venta aparece en Comercialización; no la ingreses otra vez. Vender café procesado no cambia el cuadre de cereza fresca.':'Registra solo la parte que salió en ese estado. Se calcula el importe con el precio de la unidad que usó el productor.'}</p>
 {visible.map((m,i)=>{const l=v.lots.find(x=>x.id===m.lotId),direct=m.lotId==='directa',state=stageState(l?.route??'natural',m.stage);return <div className={boxes} key={m.id}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><strong>Salida {i+1}</strong><Remove label="Quitar salida" onClick={()=>patch({movements:v.movements.filter(x=>x.id!==m.id)})}/></div>
 <div className="grid gap-3 sm:grid-cols-2"><Field label="Origen de la salida" kind="select" val={m.lotId} opts={[...(processedOnly?[]:[['directa','Venta directa en cereza'] as const]),...v.lots.map((lot,j)=>[lot.id,(lot.code||'Lote '+(j+1))+' · '+routeLabel[lot.route]] as const)]} onChange={id=>{if(id)update(m.id,{lotId:String(id),stage:processedOnly&&v.lots.find(l=>l.id===id)?lastProcessedStage(v.lots.find(l=>l.id===id)!):'entrada',outlet:'Venta',price:null,weight:blankWeight()})}}/>
 {!direct&&<Field label="Estado en que salió el café" kind="select" val={m.stage} opts={applicableStages(l?.route??'natural').filter(s=>!processedOnly||s!=='entrada').map(s=>[s,STATE_LABEL[stageState(l?.route??'natural',s)]])} onChange={stage=>{if(stage)update(m.id,{stage:stage as Stage,price:null,weight:blankWeight()})}}/>}
 {!direct&&!processedOnly&&<Field label="Tipo de salida" kind="select" val={m.outlet} opts={[...outlets]} onChange={outlet=>{if(outlet)update(m.id,{outlet:outlet as Outlet,price:null})}}/>}
 <Field label={m.outlet==='Venta'?'Comprador o destino de venta':'Destino de la salida'} val={m.destination} onChange={destination=>update(m.id,{destination:String(destination??'')})}/>
 </div><div className="mt-3"><WeightFields value={m.weight} state={state} eq={eq} withStatus={false} amountLabel={m.outlet==='Venta'?'Cantidad vendida (unidad original)':'Cantidad de la salida (unidad original)'} onChange={weight=>update(m.id,{weight,price:weight.unit!==m.weight.unit?null:m.price})}/></div>
 {m.outlet==='Venta'&&<div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label={'Precio por '+(m.weight.unit||'unidad')+' (B/.)'} kind="number" val={m.price} onChange={price=>update(m.id,{price:price as number|null})}/><output className="self-end rounded-lg bg-emerald-50 p-3">Importe: <strong>B/. {displayNumber(money(m.weight.amount,m.price))}</strong></output></div>}
 </div>})}
 <button type="button" className="secondary min-h-11" disabled={v.movements.length>=100||(processedOnly&&!v.lots.length)} onClick={add}>{processedOnly?'Añadir venta de café procesado':'Añadir venta o salida'}</button>
 <p className="self-center">Ventas registradas: <strong>B/. {displayNumber(saleTotal({...v,movements:visible}))}</strong></p>
 {['directa',...routes].map(r=>{const rows=visible.filter(m=>m.outlet==='Venta'&&(r==='directa'?m.lotId===r:v.lots.find(l=>l.id===m.lotId)?.route===r));return rows.length>0&&<div key={r} className={boxes}><strong>{r==='directa'?'Venta directa en cereza':routeLabel[r as keyof typeof routeLabel]}</strong><ul className="mt-1 text-sm">{Object.entries(STATE_LABEL).map(([k,label])=>{const n=sumKnown(rows.filter(m=>stageState(v.lots.find(l=>l.id===m.lotId)?.route??'natural',m.stage)===k).map(m=>money(m.weight.amount,m.price)));return n===null?null:<li key={k}>{label}: B/. {displayNumber(n)}</li>})}</ul></div>})}
 </Section>
}
