import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import type {Session} from '@supabase/supabase-js'
import {ArrowRight,CloudOff,Globe2,LayoutGrid,ListChecks,ListTodo,LockKeyhole,LogOut,MoreHorizontal,RefreshCw,Settings2,Wifi} from 'lucide-react'
import {Dashboard,ExpedienteDrawer} from './components/Dashboard'
import {RecordsView} from './components/RecordsView'
import {WorkspaceQuickActions} from './components/WorkspaceQuickActions'
import {ProducerFollowup} from './components/ProducerFollowup'
import {PublicDashboard} from './components/PublicDashboard'
import {SurveyForm} from './components/SurveyForm'
import {Modal} from './components/ui'
import {canonicalRecordCode} from './components/SurveyControls'
import {BrandHeader} from './components/BrandHeader'
import {OriginHero} from './components/OriginHero'
import {ConflictDialog} from './components/ConflictDialog'
import {ESLABONES,ESLABON_LABEL,TIPOS_CAFE,VACIO,type DatosProyecto,type Eslabon,type Expediente,type Parcela,type ResumenPublico,type Rol,type TipoEvaluacion} from './types'
import {db,supabase} from './supabaseClient'
import {canReviewConflict,fetchData,fetchPublic,getCached,getCachedRole,getQueue,getRole,mergePending,queueEvidence,queueSurvey,removePending,saveSurveyWithHealth,sync,type ReservedHealth,type Task} from './syncService'
import {errorDeSuperficie,nuevo,type SurveyIssue} from './validation'
const message=(e:unknown)=>typeof e==='object'&&e&&'message'in e?String(e.message):'No se pudo completar la operación.'
type Pending=Awaited<ReturnType<typeof getQueue>>
function repairIssue(t:Pending[number]):SurveyIssue|null{
 if(t.data.kind!=='survey')return null
 if(t.issue)return t.issue
 const error=t.error??''
 if(error.includes('evaluaciones_parcela_registro_mida_check'))return {paso:6,field:'registro_mida',error:'Revisa tu respuesta de inscripción en el SIGAP del MIDA.'}
 return errorDeSuperficie(error,t.data.value.parcela)
}
const publicRoute=location.pathname.replace(/\/+$/,'')==='/publico'
function Shell({children,context}:{children:React.ReactNode;context?:string}){return <div className="brand-layout"><BrandHeader context={context}/><main className="shell py-5">{children}</main></div>}
function OpenDashboard({onLogout}:{onLogout?:()=>Promise<void>}={}){
 const [value,set]=useState<ResumenPublico|null>(null),[error,setError]=useState(''),[closing,setClosing]=useState(false),[logoutError,setLogoutError]=useState(false)
 const refresh=useCallback(()=>{void fetchPublic().then(v=>{set(v);setError('')}).catch(e=>setError(message(e)))},[])
 useEffect(()=>{refresh();const interval=window.setInterval(refresh,90000);return()=>clearInterval(interval)},[refresh])
 async function logout(){
  if(!onLogout)return
  setClosing(true);setLogoutError(false)
  try{await onLogout()}catch{setLogoutError(true)}finally{setClosing(false)}
 }
 return <>{onLogout&&<div className="shell flex flex-wrap items-center justify-between gap-3 py-3" aria-label="Acceso de consultoría"><span className="tag">Consulta de indicadores · Solo lectura</span><button type="button" className="secondary" disabled={closing} onClick={()=>void logout()}><LogOut size={16} aria-hidden="true"/> Cerrar sesión</button>{logoutError&&<p role="alert" className="error">No se pudo cerrar sesión. Vuelve a intentarlo.</p>}</div>}<PublicDashboard resumen={value} error={error||undefined}/></>
}
function Login(){
 const [email,setEmail]=useState(''),[password,setPass]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const sign=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{const r=await db().auth.signInWithPassword({email,password});if(r.error)throw r.error;}catch(e){setError(message(e))}finally{setBusy(false)}}
 return <Shell context="Acceso del equipo"><div className="login-layout">
  <OriginHero kicker="PROYECTO BIOROBUSTA · ACARO OBC" title="El café, desde su origen." description="Un espacio para levantar la línea base, seguir cada finca y documentar el avance del café robusta." stamp="ACCESO PRIVADO" variant="login"/>
  <section className="panel login-panel" aria-labelledby="login-heading">
   <span className="surface-icon" aria-hidden="true"><LockKeyhole size={21}/></span>
   <h2 id="login-heading">Acceso del equipo</h2><p>Entra con la cuenta habilitada por coordinación.</p>
   <form onSubmit={e=>void sign(e)} className="login-form">
    <label>Correo<input className="input" type="email" autoComplete="username" value={email} required onChange={e=>setEmail(e.target.value)}/></label>
    <label>Contraseña<input className="input" type="password" autoComplete="current-password" value={password} required onChange={e=>setPass(e.target.value)}/></label>
    {error&&<p role="alert" className="error">{error}</p>}
    <button className="button" disabled={busy}>{busy?'Entrando…':'Iniciar sesión'} <ArrowRight size={17} aria-hidden="true"/></button>
   </form>
   <a className="login-public" href="/publico"><Globe2 size={16} aria-hidden="true"/> Ver tablero público <ArrowRight size={15} aria-hidden="true"/></a>
  </section>
 </div></Shell>
}
function Advancement({parcela,start,onClose,onSave}:{parcela:Parcela;start:Eslabon;onClose:()=>void;onSave:(v:{parcelaId:string;eslabon:Eslabon;observacion:string;foto:Blob;extension:string})=>Promise<void>}){
 const [stage,setStage]=useState(start),[obs,setObs]=useState(''),[photo,setPhoto]=useState<File|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function save(e:FormEvent){
  e.preventDefault();setError('')
  if(!photo||!obs.trim()||stage===parcela.eslabon_actual){setError('Selecciona un eslabón distinto, agrega la observación y adjunta la foto.');return}
  setBusy(true)
  try{await onSave({parcelaId:parcela.id,eslabon:stage,observacion:obs.trim(),foto:photo,extension:photo.type==='image/png'?'png':photo.type==='image/webp'?'webp':'jpg'});onClose()}
  catch(e){setError(message(e))}
  finally{setBusy(false)}
 }
 return <Modal title="Registrar cambio de eslabón" onClose={onClose}><form onSubmit={e=>void save(e)} className="grid gap-3"><p>Parcela {parcela.codigo_parcela}. La foto es privada para el equipo autorizado.</p><label>Eslabón nuevo<select className="input" value={stage} onChange={e=>setStage(e.target.value as Eslabon)}>{ESLABONES.map(k=><option key={k} value={k} disabled={k===parcela.eslabon_actual}>{ESLABON_LABEL[k]}</option>)}</select></label><label>Observación<textarea className="input" rows={3} value={obs} required maxLength={2500} onChange={e=>setObs(e.target.value)}/></label><label>Foto de respaldo (hasta 5 MB)<input className="input" type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setPhoto(e.target.files?.[0]??null)}/></label>{error&&<p role="alert" className="error">{error}</p>}<button className="button" disabled={busy}>Guardar cambio</button></form></Modal>
}
function Catalogs({data,reload,onClose}:{data:DatosProyecto;reload:()=>Promise<void>;onClose:()=>void}){
 const [error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState<string>('')
 const eq=data.equivalencias.find(x=>x.id===selected)
 async function send(e:FormEvent<HTMLFormElement>,type:'territorio'|'equivalencia'){
  e.preventDefault();setError('');setStatus('');setBusy(true);const form=e.currentTarget,f=new FormData(form)
  try{
   const values=Object.fromEntries([...f.entries()].map(([k,v])=>[k,String(v).trim()]))
   const params:Record<string,string|number>=type==='equivalencia'?{...values,factor_a_quintales:Number(values.factor_a_quintales)}:values
   const table=db().from(type==='territorio'?'catalogos_territorio':'catalogos_equivalencias')
   const q=type==='equivalencia'&&eq?await table.update(params).eq('id',eq.id):await table.insert(params)
   if(q.error)throw q.error;await reload();if(!eq)form.reset();setStatus('Catálogo guardado.')
  }catch(e){setError(message(e))}finally{setBusy(false)}
 }
 return <Modal title="Catálogos de coordinación" onClose={onClose}><p className="mb-3">Agrega únicamente territorios y factores aprobados por el proyecto.</p>
 <form onSubmit={e=>void send(e,'territorio')} className="my-4 grid gap-2"><h3 className="font-bold">Agregar territorio</h3>{[['distrito','Distrito'],['corregimiento','Corregimiento'],['comunidad','Comunidad'],['lugar_poblado','Lugar poblado']].map(([k,v])=><label key={k}>{v}<input className="input" name={k} required maxLength={120}/></label>)}<button className="button" disabled={busy}>Guardar territorio</button></form>
 <label className="block border-t border-emerald-100 pt-4">Equivalencias existentes<select className="input" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Nueva equivalencia</option>{data.equivalencias.map(x=><option key={x.id} value={x.id}>{x.tipo_cafe} · {x.unidad_nombre} · {x.factor_a_quintales} qq</option>)}</select></label>
 <form key={selected} onSubmit={e=>void send(e,'equivalencia')} className="my-4 grid gap-2"><label>Unidad<input className="input" name="unidad_nombre" defaultValue={eq?.unidad_nombre} required maxLength={80}/></label><label>Estado del café<select className="input" name="tipo_cafe" defaultValue={eq?.tipo_cafe}>{TIPOS_CAFE.map(v=><option key={v}>{v}</option>)}</select></label><label>Factor en quintales<input className="input" name="factor_a_quintales" type="number" min={0.000000001} step="any" defaultValue={eq?.factor_a_quintales} required/></label><label>Fuente o medición<input className="input" name="fuente" defaultValue={eq?.fuente} required maxLength={600}/></label><button className="button" disabled={busy}>{eq?'Actualizar equivalencia':'Agregar equivalencia'}</button></form>{error&&<p className="error" role="alert">{error}</p>}{status&&<p role="status">{status}</p>}</Modal>
}
const OFFLINE_ACCOUNT='biorural-authorized-device-v1'
const lastAccount=()=>{try{return localStorage.getItem(OFFLINE_ACCOUNT)}catch{return null}}
const rememberAccount=(uid:string|null)=>{try{if(uid)localStorage.setItem(OFFLINE_ACCOUNT,uid);else localStorage.removeItem(OFFLINE_ACCOUNT)}catch{/* IndexedDB remains authoritative for data. */}}
function Team({uid,onLocalLogout}:{uid:string;onLocalLogout:()=>void}){
 const [workspace,setWorkspace]=useState<'matriz'|'registros'|'seguimiento'>('matriz')
 const [recordId,setRecordId]=useState<string|null>(null)
 const [pendingEntry,setPendingEntry]=useState<number|null>(null)
 const [syncing,setSyncing]=useState(false)
 const followupStart=useRef<HTMLDivElement>(null)
 const navigate=(next:typeof workspace,moveFocus=false)=>{
  setRecordId(null);setPendingEntry(null);setWorkspace(next)
  if(moveFocus)requestAnimationFrame(()=>followupStart.current?.focus())
 }
 const showQueue=()=>{setRecordId(null);setPendingEntry(previous=>(previous??0)+1);setWorkspace('registros')}
 const [data,setData]=useState(VACIO),[role,setRole]=useState<Rol|null|undefined>(undefined),[pending,setPending]=useState<Pending>([]),[online,setOnline]=useState(navigator.onLine),[error,setError]=useState(''),[notice,setNotice]=useState(''),[form,setForm]=useState<Expediente|null>(null),[promotion,setPromotion]=useState<{parcela:Parcela;stage:Eslabon}|null>(null),[catalogs,setCatalogs]=useState(false),[catalogReady,setCatalogReady]=useState(false),[formIssue,setFormIssue]=useState<SurveyIssue|null>(null),[reviewId,setReviewId]=useState<string|null>(null),[reviewedTask,setReviewedTask]=useState<Task|undefined>(undefined)
 const load=useCallback(async(known?:Rol|null)=>{
  setPending(await getQueue(uid))
  if(!navigator.onLine){const c=await getCached(uid);if(c){setData(c);setCatalogReady(true)}return}
  const r=known===undefined?await getRole(uid):known;setRole(r)
  if(!r){setData(VACIO);return}
  setData(await fetchData(uid));setCatalogReady(true);setError('')
 },[uid])
 const refresh=useCallback(async()=>{try{await load()}catch(e){setError(message(e))}},[load])
 useEffect(()=>{
  let active=true,channel:ReturnType<ReturnType<typeof db>['channel']>|undefined,timer:number|undefined
  const contact=async()=>{
   const c=await getCached(uid);if(active&&c){setData(c);setCatalogReady(true)}
   if(!navigator.onLine){const r=await getCachedRole(uid);if(active)setRole(r??null)}
   else try{const r=await getRole(uid);if(!active)return;setRole(r);if(r){rememberAccount(uid);await sync(uid);await load(r)}else rememberAccount(null)}catch(e){if(active){setRole(undefined);setError(message(e))}}
   if(active)setPending(await getQueue(uid))
  }
  const changed=()=>{setOnline(navigator.onLine);void contact().then(connect).catch(e=>setError(message(e)))}
  const synced=()=>{if(active)void load().catch(e=>setError(message(e)))}
  const update=()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>void refresh(),300)}
  window.addEventListener('online',changed);window.addEventListener('offline',changed);window.addEventListener('biorural-sync',synced)
  function connect(){if(active&&navigator.onLine&&!channel)channel=db().channel('biorural-equipo').on('postgres_changes',{event:'*',schema:'public',table:'evaluaciones_parcela'},update).on('postgres_changes',{event:'*',schema:'public',table:'bitacora_cadena_valor'},update).subscribe()}
  void contact().then(connect).catch(e=>setError(message(e)))
  return()=>{active=false;window.clearTimeout(timer);if(channel)void db().removeChannel(channel);window.removeEventListener('online',changed);window.removeEventListener('offline',changed);window.removeEventListener('biorural-sync',synced)}
 },[uid,load,refresh])
 const manualSync=()=>{
  if(!online||syncing)return
  setSyncing(true)
  void sync(uid).finally(refresh).catch(e=>setError(message(e))).finally(()=>setSyncing(false))
 }
 const openForm=(x:Expediente|null,issue:SurveyIssue|null=null,expected?:Task)=>{setForm(x);setFormIssue(issue);setReviewedTask(expected)}
 const save=async(x:Expediente,held?:SurveyIssue,health?:ReservedHealth)=>{
  if(health){
   if(held)throw Error('Corrige los datos pendientes antes de guardar las respuestas de salud.')
   try{await saveSurveyWithHealth(uid,x,health)}catch(e){throw Error(message(e))}
   openForm(null);setNotice('Registro guardado. Las respuestas de salud se conservaron por separado.');void refresh();return
  }
  await queueSurvey(uid,x,held,reviewedTask);openForm(null);setNotice(held?'Borrador guardado solo en este dispositivo. Corrige lo pendiente para enviarlo.':'Guardado en este dispositivo. La cola se enviará al recuperar conexión.');if(!held)void sync(uid).catch(e=>setError(message(e)))}
 const combined=mergePending(data,pending)
 const openPending=(task:Task)=>{
  if(task.data.kind==='survey'){
   if(canReviewConflict(task)&&online){setReviewId(task.id);return}
   if(canReviewConflict(task))setNotice('Estás viendo la copia de este dispositivo. Conéctate para comparar con la versión actual.')
   openForm(task.data.value,repairIssue(task),task)
   return
  }
  if(task.error){
   requestAnimationFrame(()=>document.getElementById('pending-'+task.id)?.focus())
   return
  }
  setNotice(online?'La evidencia sigue en la cola. Usa «Sincronizar» para enviarla.':'La evidencia se conserva en este dispositivo hasta que vuelva la conexión.')
 }
 const editRecord=(n:Parcela,t:TipoEvaluacion)=>{
  setRecordId(null)
  const local=pending.find(q=>q.data.kind==='survey'&&q.data.value.parcela.id===n.id&&q.data.value.evaluacion.tipo_evaluacion===t)
  if(local?.data.kind==='survey'){openPending(local);return}
  const p=combined.productores.find(p=>p.id===n.productor_id),s=combined.evaluaciones.find(x=>x.parcela_id===n.id&&x.tipo_evaluacion===t)
  if(p)openForm(nuevo(p,n,t,s))
 }
 const promote=(parcela:Parcela,stage:Eslabon)=>{setRecordId(null);setPromotion({parcela,stage})}
 const codeTaken=(scope:'productor'|'parcela',id:string,value:string)=>{
  const prefix=scope==='productor'?'PRO':'PAR'
  const key=(code:string)=>canonicalRecordCode(prefix,code)||code.trim().toUpperCase()
  const wanted=key(value),matches=(row:{id:string},code:string)=>row.id!==id&&key(code)===wanted
  if(scope==='productor'&&data.productores.some(row=>matches(row,row.codigo_productor)))return true
  if(scope==='parcela'&&data.parcelas.some(row=>matches(row,row.codigo_parcela)))return true
  return pending.some(t=>t.data.kind==='survey'&&(scope==='productor'?
   matches(t.data.value.productor,t.data.value.productor.codigo_productor):
   matches(t.data.value.parcela,t.data.value.parcela.codigo_parcela)))
 }
 const quickActions=Boolean(role)&&!form
 return <Shell><div className="workspace-toolbar">
  <div className="workspace-toolbar__status" role="status" aria-label="Estado del dispositivo">
   <span className={'tag connection '+(online?'':'offline')}>{online?<Wifi size={15} aria-hidden="true"/>:<CloudOff size={15} aria-hidden="true"/>}{online?'En línea':'Sin conexión'}</span>
   {quickActions&&pending.length===0&&<span className="workspace-toolbar__idle">Sin cambios pendientes</span>}
  </div>
  <div className="workspace-toolbar__actions">
   {quickActions&&<button type="button" className="secondary" disabled={!online||syncing} onClick={manualSync}><RefreshCw size={16} aria-hidden="true"/> {syncing?'Sincronizando…':'Sincronizar'}</button>}
   <details className="workspace-menu">
    <summary className="secondary" aria-label="Más opciones"><MoreHorizontal size={20} aria-hidden="true"/><span>Más</span></summary>
    <div className="workspace-menu__body">
     {role==='coordinador'&&<button type="button" onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setCatalogs(true)}}><Settings2 size={16} aria-hidden="true"/> Catálogos</button>}
     <a href="/publico"><Globe2 size={16} aria-hidden="true"/> Vista pública</a>
     <button type="button" onClick={()=>{if(!pending.length||window.confirm('Quedan cambios sin sincronizar en este dispositivo. ¿Cerrar sesión?'))void db().auth.signOut({scope:'local'}).then(r=>{if(r.error&&online)setError(message(r.error));else{rememberAccount(null);onLocalLogout()}})}}><LogOut size={16} aria-hidden="true"/> Salir</button>
    </div>
   </details>
  </div>
  {quickActions&&<WorkspaceQuickActions pending={pending.length} onNew={()=>openForm(nuevo())} onOpenQueue={showQueue}/>}
 </div>
 {error&&<p className="error mb-3" role="alert">{error}</p>}{notice&&<p className="tag mb-3" role="status">{notice}</p>}
 {role===undefined?<p className="panel">Comprobando permisos…</p>:role===null?<p className="panel">{online?'La cuenta no está habilitada para el proyecto.': 'Inicia sesión con conexión en este dispositivo antes de usarlo en campo.'}</p>:
 <>
 {!form&&<nav className="workspace-switch mb-4" aria-label="Área de trabajo">
  <button type="button" className="secondary" aria-pressed={workspace==='matriz'} onClick={()=>navigate('matriz')}><LayoutGrid size={17} aria-hidden="true"/> Matriz</button>
  <button type="button" className="secondary" aria-pressed={workspace==='registros'} onClick={()=>navigate('registros')}><ListChecks size={17} aria-hidden="true"/> Registros</button>
  <button type="button" className="secondary" aria-pressed={workspace==='seguimiento'} onClick={()=>navigate('seguimiento')}><ListTodo size={17} aria-hidden="true"/> Seguimiento</button>
 </nav>}
 {!form&&pending.some(t=>t.error)&&<section className="panel queue-panel mb-4"><h2 className="font-bold">Cambios aún no enviados</h2>{pending.filter(t=>t.error).map(t=>{const fix=repairIssue(t),conflict=canReviewConflict(t);return <div key={t.id} id={'pending-'+t.id} tabIndex={-1} className="mt-2 grid min-w-0 gap-1 border-t pt-2"><div className="[overflow-wrap:anywhere]">{t.data.kind==='survey'?t.data.value.productor.codigo_productor||'Borrador sin código':'Evidencia de eslabón'} · {fix?.error??t.error}</div><div className="flex flex-wrap gap-2">{conflict&&<button className="button" type="button" disabled={!online} onClick={()=>setReviewId(t.id)}>Revisar diferencias</button>}{conflict&&!online&&<p className="self-center text-sm">Conéctate para revisar la versión actual.</p>}{t.data.kind==='survey'&&<button className="secondary" onClick={()=>{if(t.data.kind!=='survey')return;const x=t.data.value
  if(conflict)setNotice('Estás viendo la copia de este dispositivo. Vuelve al tablero y usa Revisar diferencias para compararla sin perderla.')
  openForm(x,fix,t)
 }}>{fix?'Ir a corregir':'Abrir copia local'}</button>}<button className="secondary" onClick={()=>{if(window.confirm('¿Descartar el cambio pendiente de este dispositivo?'))void removePending(uid,t.id)}}>Descartar</button></div></div>})}</section>}
 {form&&<SurveyForm key={form.evaluacion.id} initial={form} initialIssue={formIssue} territorios={combined.territorios.filter(t=>t.activo!==false||t.id===form.productor.territorio_id)} equivalencias={combined.equivalencias} role={role} online={online} catalogReady={catalogReady} codeTaken={codeTaken} onRefreshTerritory={refresh} onOpenCatalogs={role==='coordinador'?()=>setCatalogs(true):undefined} onClose={()=>openForm(null)} onSave={save}/>}
 {
 workspace==='registros'?<div hidden={!!form}><RecordsView key={pendingEntry===null?'regular':pendingEntry} data={data} pending={pending} online={online} onOpenRecord={setRecordId} onOpenPending={openPending} startInQueue={pendingEntry!==null}/></div>
 :workspace==='seguimiento'?<div ref={followupStart} tabIndex={-1} hidden={!!form} aria-label="Seguimiento de productores">
   {catalogReady?<>{!online&&<p className="tag mb-3">Mostrando el último registro sincronizado en este dispositivo</p>}<ProducerFollowup data={data} onOpenRecord={setRecordId}/></>:<p className="panel">{error||'Cargando registros de seguimiento…'}</p>}
 </div>:!form&&
 <Dashboard datos={combined} onEdit={editRecord} onPromote={promote} onFollowup={()=>navigate('seguimiento',true)}/>}
 {!form&&workspace!=='matriz'&&recordId&&<ExpedienteDrawer datos={data} parcelaId={recordId} onClose={()=>setRecordId(null)} onEdit={editRecord} onPromote={promote}/>}
 {promotion&&<Advancement parcela={promotion.parcela} start={promotion.stage} onClose={()=>setPromotion(null)} onSave={async v=>{await queueEvidence(uid,v);setNotice('Evidencia guardada en el dispositivo. Se sincronizará al conectar.');void sync(uid).catch(e=>setError(message(e)))}}/>}
 {reviewId&&<ConflictDialog key={reviewId} id={reviewId} uid={uid} territorios={combined.territorios} onClose={()=>setReviewId(null)} onPrepare={(x,expected)=>{setReviewId(null);openForm(x,null,expected);setNotice('Abriste el formulario revisado. No se ha enviado nada. Confirma los datos y guarda cuando estén listos.')}}/>}
 {catalogs&&role==='coordinador'&&<Catalogs data={data} onClose={()=>setCatalogs(false)} reload={refresh}/>}</>}
 </Shell>
}
export function App(){
 const [session,set]=useState<Session|null|undefined>(undefined),[offlineUid,setOfflineUid]=useState<string|null>(()=>navigator.onLine?null:lastAccount())
 useEffect(()=>{const update=()=>setOfflineUid(navigator.onLine?null:lastAccount());window.addEventListener('offline',update);window.addEventListener('online',update);return()=>{window.removeEventListener('offline',update);window.removeEventListener('online',update)}},[])
 useEffect(()=>{if(!supabase||publicRoute)return;void supabase.auth.getSession().then(x=>set(x.data.session));const r=supabase.auth.onAuthStateChange((_event,s)=>set(s));return()=>r.data.subscription.unsubscribe()},[])
 if(publicRoute)return <OpenDashboard/>
 if(!supabase)return <Shell><section className="panel"><h2 className="text-xl font-bold">Conecta el proyecto Supabase</h2><p className="mt-3">Configura la URL y la clave publicable en el archivo de entorno y aplica la migración del proyecto. No se necesita la clave privada en este sitio.</p></section></Shell>
 if(session?.user.app_metadata?.biorural_acceso==='indicadores')return <OpenDashboard key={session.user.id} onLogout={async()=>{const {error}=await db().auth.signOut();if(error)throw error;rememberAccount(null);set(null);setOfflineUid(null)}}/>
 const uid=session?.user.id??(!navigator.onLine?offlineUid:null)
 if(uid)return <Team key={uid} uid={uid} onLocalLogout={()=>{set(null);setOfflineUid(null)}}/>
 if(session===undefined)return <Shell><p className="panel">Cargando sesión…</p></Shell>
 return <Login/>
}
