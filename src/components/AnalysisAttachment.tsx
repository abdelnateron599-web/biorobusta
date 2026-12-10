import {useId,useState} from 'react'
import {ANALYSIS_BUCKET,ANALYSIS_FILES,analysisAccept,analysisExtension,analysisFileHint,type AnalysisSlot,type AnalysisUpload} from '../analysisEvidence'
import {db} from '../supabaseClient'

export function AnalysisAttachment({slot,pending,saved,online,onChange}:{slot:AnalysisSlot;pending?:AnalysisUpload|null;saved?:string|null;online:boolean;onChange:(file:AnalysisUpload|null)=>void}){
 const id=useId(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 return <div className="min-w-0 space-y-2 rounded-xl border border-emerald-900/10 bg-white/60 p-3">
  <label className="block font-semibold" htmlFor={id}>Adjuntar foto o archivo: {ANALYSIS_FILES[slot]}</label>
  <input className="input block w-full min-w-0" id={id} type="file" accept={analysisAccept} aria-describedby={id+'-hint'} onChange={event=>{
   const file=event.currentTarget.files?.[0];event.currentTarget.value=''
   if(!file)return
   if(!analysisExtension(file)){setMessage('Archivo no admitido. Usa '+analysisFileHint);return}
   onChange({id:crypto.randomUUID(),blob:file,name:file.name})
   setMessage(saved?'Reemplazo listo para guardar. El archivo anterior se conserva hasta sincronizar.':'Archivo listo para guardar. Se subirá al recuperar conexión.')
  }}/>
  <p id={id+'-hint'} className="text-sm text-slate-700">{analysisFileHint} Opcional y privado.</p>
  {pending&&<div className="flex flex-wrap items-center gap-2"><span className="break-all text-sm">Pendiente: {pending.name}</span><button className="secondary" type="button" onClick={()=>{onChange(null);setMessage('Adjunto pendiente retirado.')}}>Quitar pendiente</button></div>}
  {saved&&<button className="secondary" type="button" disabled={!online||busy} onClick={async()=>{
   setBusy(true);setMessage('')
   try{
    const res=await db().storage.from(ANALYSIS_BUCKET).createSignedUrl(saved,90,{download:true})
    if(res.error)throw res.error
    const a=document.createElement('a');a.href=res.data.signedUrl;a.rel='noopener noreferrer';a.click()
   }catch{setMessage('No se pudo descargar el adjunto. Revisa la conexión y los permisos.')}
   finally{setBusy(false)}
  }}>{busy?'Preparando descarga…':'Descargar adjunto guardado'}</button>}
  {saved&&!online&&<p className="text-sm text-slate-700">Conéctate para descargar el archivo guardado.</p>}
  {message&&<p aria-live="polite" className="text-sm">{message}</p>}
 </div>
}
