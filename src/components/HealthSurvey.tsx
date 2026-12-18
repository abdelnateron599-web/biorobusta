import {useEffect,useState} from 'react'
import {db} from '../supabaseClient'
import {Choices,Section} from './SurveyControls'

const refusal='Prefiero no contestar'
const illnesses=['Hipertensión','Diabetes','Cáncer','Otra','Ninguna',refusal]
const checkups=[['si_12m','Sí, en el último año'],['no_12m','No, en el último año']] as const
const exclusive=(s:string)=>s==='Ninguna'||s===refusal

/** The questions are always visible. Answers never enter Expediente, IndexedDB or dashboards. */
export function HealthSurvey({evaluationId,eligible}:{evaluationId:string;eligible:boolean}){
 const [ready,setReady]=useState(false),[consent,setConsent]=useState(false)
 const [last,setLast]=useState<string|null>(null),[health,setHealth]=useState<string[]>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{
  let active=true
  const clear=()=>{setReady(false);setConsent(false);setLast(null);setHealth([])}
  const check=()=>{
   if(eligible&&navigator.onLine)void db().rpc('encuesta_salud_habilitada').then(r=>{if(active&&navigator.onLine)setReady(!r.error&&r.data===true)},()=>{if(active)setReady(false)})
  }
  clear();setNotice('');check()
  window.addEventListener('offline',clear)
  window.addEventListener('online',check)
  return ()=>{active=false;window.removeEventListener('offline',clear);window.removeEventListener('online',check)}
 },[eligible,evaluationId])
 const conditions=health.filter(x=>x!==refusal).map(x=>x==='Otra'?'Otros':x)
 async function save(remove=false){
  if(!eligible||!ready||!navigator.onLine||busy||(!remove&&(!consent||(!last&&!conditions.length))))return
  setBusy(true);setNotice('')
  try{
   const r=await db().rpc('guardar_salud_encuesta',{p_evaluacion:evaluationId,p_ultima_atencion:remove?null:last,p_diagnosticos:remove?[]:conditions,p_consentimiento:!remove})
   if(r.error)throw Error(r.error.message)
   setNotice(remove?'Respuestas retiradas.':'Se guardó en el registro reservado.');setConsent(false);setLast(null);setHealth([])
  }catch{setNotice('No se guardó el registro reservado. Revisa la conexión y los permisos antes de intentar de nuevo.')}finally{setBusy(false)}
 }
 return <Section title="Salud (opcional)">
  {!ready&&<p className="sm:col-span-2 text-sm text-slate-700">Puedes consultar las preguntas. Para registrar respuestas, la captura debe estar autorizada por ACARO y la evaluación debe estar sincronizada. Solo Coordinación puede guardar estas respuestas en línea.</p>}
  {ready&&<label className="sm:col-span-2 flex items-start gap-3"><input type="checkbox" className="mt-1 size-4" checked={consent} disabled={busy} onChange={evt=>{setConsent(evt.target.checked);if(!evt.target.checked){setLast(null);setHealth([])}}}/> Confirmo que la persona autorizó expresamente estas respuestas luego de recibir el aviso de privacidad de ACARO. Puede omitirlas o solicitar su retiro.</label>}
  <fieldset disabled={!eligible||!ready||!consent||busy} className="sm:col-span-2 grid min-w-0 gap-4 sm:grid-cols-2">
   <fieldset className="min-w-0 sm:col-span-2">
    <legend className="font-semibold">¿Se realizó un chequeo médico en los últimos 12 meses?</legend>
    <div className="mt-1 grid gap-1 sm:grid-cols-2">{checkups.map(([value,label])=><label key={value} className="flex min-h-11 items-center gap-2 rounded-lg border border-emerald-900/10 bg-white/70 px-3 py-2">
     <input type="radio" name={'chequeo-'+evaluationId} className="size-4 shrink-0 accent-emerald-800" checked={last===value} onChange={()=>setLast(value)}/>{label}
    </label>)}</div>
    {last&&<button type="button" className="text-action mt-2" onClick={()=>setLast(null)}>Quitar selección del chequeo</button>}
   </fieldset>
   <Choices label="¿Tiene alguna de las siguientes condiciones de salud?" options={illnesses} val={health} onChange={q=>{const added=q.find(x=>!health.includes(x));setHealth(added&&exclusive(added)?[added]:added?q.filter(x=>!exclusive(x)):q)}}/>
  </fieldset>
  {ready&&<>
   <button type="button" className="secondary" disabled={busy||!consent||(!last&&!conditions.length)} onClick={()=>void save()}>Guardar solo respuestas de salud</button>
   <button type="button" className="secondary" disabled={busy} onClick={()=>{if(window.confirm('¿Retirar las respuestas de salud guardadas en este corte?'))void save(true)}}>Retirar respuestas de salud</button>
  </>}
  {notice&&<p className="sm:col-span-2" role="status">{notice}</p>}
 </Section>
}
