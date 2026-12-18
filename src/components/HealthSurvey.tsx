import {useEffect,useState} from 'react'
import {db} from '../supabaseClient'
import type {ReservedHealth} from '../syncService'
import {Choices,Section} from './SurveyControls'

const refusal='Prefiero no contestar'
const illnesses=['Hipertensión','Diabetes','Cáncer','Otra','Ninguna',refusal]
const checkups=[['si_12m','Sí, en el último año'],['no_12m','No, en el último año']] as const
const exclusive=(s:string)=>s==='Ninguna'||s===refusal
export type HealthDraft={last:ReservedHealth['last'];conditions:string[];consentNotice:string|null}
export const emptyHealth=():HealthDraft=>({last:null,conditions:[],consentNotice:null})
export const reportableHealth=(v:HealthDraft)=>v.conditions.filter(x=>x!==refusal).map(x=>x==='Otra'?'Otros':x)

export function useHealthNotice(eligible:boolean,online:boolean){
 const [notice,setNotice]=useState<string|null>(null)
 useEffect(()=>{
  let canceled=false
  setNotice(null)
  if(eligible&&online)void db().rpc('aviso_salud_registro').then(r=>{
   if(!canceled&&!r.error&&typeof r.data==='string')setNotice(r.data)
  },()=>{})
  return ()=>{canceled=true}
 },[eligible,online])
 return eligible&&online?notice:null
}

/** Answers remain in the open form, outside Expediente, IndexedDB, and dashboards. */
export function HealthSurvey({evaluationId,revision,privacyNotice,canWithdraw,value,onChange,disabled}:{evaluationId:string;revision:number;privacyNotice:string|null;canWithdraw:boolean;value:HealthDraft;onChange:(v:HealthDraft)=>void;disabled:boolean}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('')
 const canEnter=!!privacyNotice&&value.consentNotice===privacyNotice&&!disabled&&!busy
 async function remove(){
  if(!canWithdraw||!privacyNotice||disabled||busy||!window.confirm('¿Retirar las respuestas de salud guardadas para esta evaluación?'))return
  setBusy(true);setStatus('')
  try{
   const r=await db().rpc('retirar_salud_registro',{p_evaluacion:evaluationId})
   if(r.error)throw r.error
   onChange(emptyHealth());setStatus('Respuestas de salud retiradas.')
  }catch{setStatus('No se retiraron las respuestas. Revisa la conexión y los permisos.')}finally{setBusy(false)}
 }
 return <Section title="Salud (opcional)">
  {!privacyNotice&&<p className="sm:col-span-2 text-sm text-slate-700">Estas preguntas se pueden consultar. Para responderlas necesitas conexión y permiso de ACARO para registrar datos de salud.</p>}
  {privacyNotice&&<label className="sm:col-span-2 flex items-start gap-3"><input type="checkbox" className="mt-1 size-4" checked={value.consentNotice===privacyNotice} disabled={busy||disabled} onChange={e=>onChange(e.target.checked?{...emptyHealth(),consentNotice:privacyNotice}:emptyHealth())}/> <span>Confirmo que la persona autorizó registrar sus respuestas según el acuerdo indicado. Responder es opcional. <span className="block text-sm">Documento: {privacyNotice}</span></span></label>}
  <fieldset disabled={!canEnter} className="sm:col-span-2 grid min-w-0 gap-4 sm:grid-cols-2">
   <fieldset className="min-w-0 sm:col-span-2">
    <legend className="font-semibold">¿Se realizó un chequeo médico en los últimos 12 meses?</legend>
    <div className="mt-1 grid gap-1 sm:grid-cols-2">{checkups.map(([v,label])=><label key={v} className="flex min-h-11 items-center gap-2 rounded-lg border border-emerald-900/10 bg-white/70 px-3 py-2">
     <input type="radio" name={'chequeo-'+evaluationId} className="size-4 shrink-0 accent-emerald-800" checked={value.last===v} onChange={()=>onChange({...value,last:v})}/>{label}
    </label>)}</div>
    {value.last&&<button type="button" className="text-action mt-2" onClick={()=>onChange({...value,last:null})}>Quitar selección del chequeo</button>}
   </fieldset>
   <Choices label="¿Tiene alguna de las siguientes condiciones de salud?" options={illnesses} val={value.conditions} onChange={q=>{const added=q.find(x=>!value.conditions.includes(x));onChange({...value,conditions:added&&exclusive(added)?[added]:added?q.filter(x=>!exclusive(x)):q})}}/>
  </fieldset>
  {(value.last||value.conditions.length>0)&&<button type="button" className="secondary" disabled={disabled||busy} onClick={()=>onChange(emptyHealth())}>Omitir las respuestas de salud de este formulario</button>}
  {privacyNotice&&canWithdraw&&revision>0&&<button type="button" className="secondary" disabled={disabled||busy} onClick={()=>void remove()}>Retirar respuestas de salud ya guardadas</button>}
  {status&&<p className="sm:col-span-2" role="status">{status}</p>}
 </Section>
}
