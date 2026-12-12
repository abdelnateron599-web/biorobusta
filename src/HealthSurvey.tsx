import {useEffect,useState} from 'react'
import {db} from '../supabaseClient'
import {Choices,Field,Section} from './SurveyControls'

const illnesses=['Hipertensión','Diabetes','Cáncer','Ninguna','Prefiere no responder']
/** This subform is independent: never passed to Expediente, IndexedDB or dashboard. */
export function HealthSurvey({evaluationId,eligible}:{evaluationId:string;eligible:boolean}){
 const [ready,setReady]=useState(false),[opened,open]=useState(false),[consent,setConsent]=useState(false)
 const [last,setLast]=useState<string|null>(null),[health,setHealth]=useState<string[]>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{
  let active=true
  if(eligible&&navigator.onLine)void db().rpc('encuesta_salud_habilitada').then(r=>{if(active)setReady(!r.error&&r.data===true)})
  const offline=()=>{setReady(false);open(false);setConsent(false);setLast(null);setHealth([])}
  window.addEventListener('offline',offline)
  return ()=>{active=false;window.removeEventListener('offline',offline)}
 },[eligible])
 if(!ready)return <p className="text-sm text-slate-600">Las preguntas de salud son voluntarias, requieren autorización del proyecto y no se guardan en modo sin conexión.</p>
 async function save(remove=false){
  if(!navigator.onLine||busy||(!remove&&!consent))return
  setBusy(true);setNotice('')
  try{
   const r=await db().rpc('guardar_salud_encuesta',{p_evaluacion:evaluationId,p_ultima_atencion:remove?null:last,p_diagnosticos:remove?[]:health,p_consentimiento:!remove})
   if(r.error)throw Error(r.error.message)
   setNotice(remove?'Respuestas retiradas.':'Se guardó en el registro reservado.');setConsent(false);setLast(null);setHealth([]);open(false)
  }catch{setNotice('No se guardó el registro reservado. Revisa la conexión y los permisos antes de intentar de nuevo.')}finally{setBusy(false)}
 }
 return <Section title="Salud voluntaria · registro reservado">
  {!opened?<button type="button" className="secondary" onClick={()=>open(true)}>Registrar respuestas voluntarias</button>:<>
  <label className="sm:col-span-2 flex items-start gap-3"><input type="checkbox" className="mt-1 size-4" checked={consent} onChange={evt=>{setConsent(evt.target.checked);if(!evt.target.checked){setLast(null);setHealth([])}}}/> Confirmo que la persona autorizó expresamente estas respuestas luego de recibir el aviso de privacidad de ACARO. Puede omitirlas o solicitar su retiro.</label>
  {consent&&<><Field label="¿Se realizó un examen o chequeo médico en los últimos 12 meses?" val={last} kind="select" opts={[['si_12m','Sí, se realizó un chequeo en el último año'],['no_12m','No se ha realizado un chequeo en el último año']]} onChange={q=>setLast(q as string|null)}/>
  <Choices label="¿Sufre de alguna enfermedad?" options={illnesses} val={health} onChange={q=>{const recent=q.at(-1);setHealth(recent==='Ninguna'||recent==='Prefiere no responder'?[recent]:q.filter(x=>x!=='Ninguna'&&x!=='Prefiere no responder'))}}/>
  <button type="button" className="secondary" disabled={busy||(!last&&!health.length)} onClick={()=>void save()}>Guardar solo respuestas de salud</button></>}
  <button type="button" className="secondary" disabled={busy} onClick={()=>{if(window.confirm('¿Retirar las respuestas de salud guardadas en este corte?'))void save(true)}}>Retirar respuestas de salud</button></>}
  {notice&&<p className="sm:col-span-2" role="status">{notice}</p>}
 </Section>
}
