import {limpiarTerritorioManual,LONGITUD_TERRITORIO,resolverTerritorio,claveTerritorio} from '../territorioManual'
import {AnalysisAttachment} from './AnalysisAttachment'
import type {AnalysisSlot} from '../analysisEvidence'
import {MAX_PLANTAS_POR_RANGO,RANGOS_SIEMBRA,conteoPlantas,resumenSiembras} from '../siembras'
import {useLayoutEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,Check,ChevronDown,LocateFixed,Save} from 'lucide-react'
import {SEXO_PRODUCTOR_LABEL,type Equivalencia,type Estado,type Evaluacion,type NivelEstudios,type Expediente,type Territorio,type TerritorioManual,type Rol} from '../types'
import {cerezaDisponible,cuadre,destinos,librasAQuintales,quintalesALibras,destinosSinProceso,mensajeCuadre,validar,validarSuperficies,type SurveyIssue} from '../validation'
import {Choices,RecordCodeField,CostsEditor,Field,firstDuplicateLotCode,LotsEditor,SalesEditor,Section,type Option,type Value} from './SurveyControls'
import {ActivityChoices,ConnectionChoices,LegalDocumentChoices,SalesChoices} from './SurveyFieldChoices'
import {HealthSurvey,emptyHealth,reportableHealth,useHealthNotice} from './HealthSurvey'
import type {ReservedHealth} from '../syncService'
import {InputApplication} from './InputApplication'
import {FieldCostCapture} from './FieldCostCapture'
import {reusesHoneyWater,validateFieldCosts} from '../fieldCosts'
import {cherryForProcessing,displayNumber,emptyV2,factorFor,FINANCIAL_FIELDS,normalizedQQ,reconcileFinancial,saveFactors,summarize,TOTAL_COST_CHOICE,validateV2,type Answer,type FinancialItem,type SurveyV2,type Technology} from '../surveyV2'
import {db} from '../supabaseClient'
const pasoNames=['Productor','Finca','Insumos','Manejo agronómico','Cosecha','Postcosecha y beneficio','Comercialización','Cierre']
const fmt=(x:number)=>displayNumber(x)
const u=(xs:string[])=>[...new Set(xs)].sort((a,b)=>a.localeCompare(b,'es'))
const lblDest=['Venta directa de cereza','Cereza enviada a procesamiento','Consumo del hogar','Semilla y otros','Pérdidas de cereza antes de procesar']
const skills=['Sí','No','Con ayuda']
const registry:Option[]=[['si','Sí'],['no','No'],['en_tramite','En trámite'],['no_aplica','No aplica']]
const estudios:[NivelEstudios,string][]=[['sin_estudios','Sin estudios'],['primaria','Primaria'],['premedia','Premedia'],['secundaria','Secundaria'],['universitario','Universitario'],['maestria','Maestría'],['doctorado','Doctorado']]
const qs:Record<string,string>={
 edad:'Edad (años)',anios_cultivando_robusta:'Años cultivando robusta',dependientes_economicos:'Personas que dependen del café',superficie_total_finca_ha:'Superficie total de la finca (ha)',superficie_total_cafe_ha:'Superficie total de café (ha)',distancia_hileras_m:'Distancia entre hileras (m)',distancia_plantas_m:'Distancia entre plantas (m)',
 mo_normal_familiar:'Personas de la familia en labores regulares',mo_normal_contratada:'Jornaleros contratados en labores regulares',mo_cosecha_familiar:'Personas de la familia en cosecha',mo_cosecha_contratada:'Jornaleros contratados en cosecha',jornales_familiares_sin_pago:'Jornales familiares sin pago',
 usa_epp:'¿Utiliza EPP?',capacitado_agroquimicos:'¿Capacitado para aplicar agroquímicos?',tiene_botiquin:'¿Tiene botiquín?',agua_potable_jornada:'¿Tiene agua potable durante la jornada?',accidentes_12m:'¿Hubo accidentes en los últimos 12 meses?',acceso_centro_salud:'¿Tiene acceso a centro de salud?',
}
export function SurveyForm({initial,territorios,equivalencias,role,initialIssue,online=false,codeTaken,onSave,onClose}:{initial:Expediente;territorios:Territorio[];equivalencias:Equivalencia[];role?:Rol;initialIssue?:SurveyIssue|null;online?:boolean;catalogReady?:boolean;onRefreshTerritory?:()=>Promise<void>;onOpenCatalogs?:()=>void;codeTaken?:(scope:'productor'|'parcela',id:string,code:string)=>boolean;onSave:(x:Expediente,held?:SurveyIssue,health?:ReservedHealth)=>Promise<void>;onClose:()=>void}){
 const [x,set]=useState<Expediente>(structuredClone(initial)),[step,go]=useState(initialIssue?.paso??0),[error,setError]=useState(''),[issue,setIssue]=useState<SurveyIssue|null>(initialIssue??null),[gps,setGps]=useState(''),[saving,setSaving]=useState(false),[changed,setChanged]=useState(false),[refreshing,setRefreshing]=useState(false)
 const [stepsOpen,setStepsOpen]=useState(false),[health,setHealth]=useState(emptyHealth)
 const healthNotice=useHealthNotice(role==='coordinador'||role==='tecnico',online)
 const title=useRef<HTMLHeadingElement>(null),shell=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{
  if(!issue)return
  const target=(issue.field?shell.current?.querySelector<HTMLElement>('[data-survey-field="'+issue.field+'"]'):null)
  const focus=target&&!target.matches(':disabled')?target:shell.current?.querySelector<HTMLElement>('[data-survey-message]')
  const el=focus??title.current
  el?.focus({preventScroll:true});el?.scrollIntoView({block:'center'})
 },[issue,step])
 const move=(i:number)=>{setStepsOpen(false);go(i);setIssue(null);setError('');requestAnimationFrame(()=>title.current?.focus())}
 const show=(p:SurveyIssue)=>{setStepsOpen(false);go(p.paso);setError('');setIssue({...p})}
 const dismiss=(key:string)=>{if(issue?.field===key||(issue?.field?.startsWith('superficie_total_')&&key.startsWith('superficie_total_')))setIssue(null)}
 const {productor:p,parcela:h,evaluacion:e}=x
 const current=territorios.find(t=>t.id===p.territorio_id)
 const blankTerritory:TerritorioManual={distrito:'',corregimiento:'',comunidad:'',lugar_poblado:null}
 const location=p.territorio_manual??(current?{distrito:current.distrito,corregimiento:current.corregimiento,comunidad:current.comunidad,lugar_poblado:current.lugar_poblado}:blankTerritory)
 const fieldsOfTerritory=[
  ['distrito','Distrito','distrito'],
  ['corregimiento','Corregimiento','corregimiento'],
  ['comunidad','Comunidad','comunidad_manual'],
  ['lugar_poblado','Lugar poblado (opcional)','lugar_poblado_manual'],
 ] as const
 const territoryIssue:SurveyIssue={paso:0,field:'distrito',error:'Escribe el distrito.'}
 const sameDistrict=territorios.filter(t=>claveTerritorio(t.distrito)===claveTerritorio(location.distrito))
 const sameCorreg=sameDistrict.filter(t=>claveTerritorio(t.corregimiento)===claveTerritorio(location.corregimiento))
 const suggestions=[territorios,sameDistrict,sameCorreg,sameCorreg.filter(t=>claveTerritorio(t.comunidad)===claveTerritorio(location.comunidad))]
 const areaIssue=validarSuperficies(h)
 const checks=(key:string)=>({field:key,error:(areaIssue?.field===key?areaIssue.error:issue?.field===key?issue.error:undefined)})
 const master=(scope:'productor'|'parcela',key:string,val:unknown)=>{dismiss(key);setChanged(true);set(old=>({...old,actualizarMaestro:true,[scope]:{...old[scope],[key]:val}}))}
 const evalPatch=(patch:Partial<Evaluacion>)=>{if(issue?.field&&(Object.prototype.hasOwnProperty.call(patch,issue.field)||issue.field==='destinos'))setIssue(null);setChanged(true);set(old=>({...old,evaluacion:{...old.evaluacion,...patch}}))}
 const ev=(key:keyof Evaluacion,label?:string,kind?:Parameters<typeof Field>[0]['kind'],opts?:Option[],disabled?:boolean)=><Field key={key} {...checks(key)} label={label??qs[key]??key} val={(e[key]??null) as Value} kind={kind} opts={opts} disabled={disabled} onChange={v=>evalPatch({[key]:v})}/>
 const m=(scope:'productor'|'parcela',key:string,label?:string,kind?:Parameters<typeof Field>[0]['kind'],int?:boolean)=><Field key={key} {...checks(key)} label={label??qs[key]??key} val={(x[scope] as unknown as Record<string,Value>)[key]??null} kind={kind} integer={int} min={key.startsWith('superficie_total_')?1:undefined} max={key==='superficie_total_cafe_ha'?(h.superficie_total_finca_ha!==null&&h.superficie_total_finca_ha>=1?Math.min(h.superficie_total_finca_ha,99999.999):99999.999):key==='superficie_total_finca_ha'?99999.999:undefined} step={key.startsWith('superficie_total_')?0.001:undefined} hint={key.startsWith('superficie_total_')?'En hectáreas. El mínimo del proyecto es 1 ha.':undefined} onChange={v=>master(scope,key,(['codigo_productor','nombre_completo','codigo_parcela','nombre_finca'].includes(key)&&v===null)?'':v)}/>
 const setTerrManual=(field:keyof TerritorioManual,value:string)=>{
  setIssue(null);setChanged(true)
  set(old=>({...old,actualizarMaestro:true,productor:{...old.productor,territorio_id:null,territorio_manual:{...location,[field]:value}}}))
 }
 const v=e.encuesta_v2??emptyV2(),technology=p.tecnologia_v2??{}
 const [preserveLegacyProcessing,setPreserveLegacyProcessing]=useState(true)
 const priorProcessing=preserveLegacyProcessing?e.destino_procesamiento_qq:null
 const processing=cherryForProcessing(v,priorProcessing,equivalencias)
 const balance=cuadre({...e,destino_procesamiento_qq:processing})
 const processingBudget=cerezaDisponible(e)
 const hasNatural=!v.lots.length||v.lots.some(l=>l.route==='natural')
 const hasDepulped=!v.lots.length||v.lots.some(l=>l.route==='despulpado')
 const farmInputs=Array.isArray(v.answers.otros_insumos_finca)?v.answers.otros_insumos_finca:[]
 const [photoMessage,setPhotoMessage]=useState('')
 const vPatch=(patch:Partial<SurveyV2>)=>{if(patch.lots){setPreserveLegacyProcessing(false);if(issue?.field==='lotes'||issue?.field==='destinos'||issue?.field?.startsWith('codigo_lote_'))setIssue(null)}setChanged(true);set(old=>({...old,evaluacion:{...old.evaluacion,encuesta_v2:{...(old.evaluacion.encuesta_v2??emptyV2()),...patch}}}))}
 const updateAnswers=(patch:Record<string,Answer>)=>{if(issue?.field&&issue.field in patch)setIssue(null);setChanged(true);set(old=>{const survey=old.evaluacion.encuesta_v2??emptyV2();return {...old,evaluacion:{...old.evaluacion,encuesta_v2:{...survey,answers:{...survey.answers,...patch}}}}})}
 const answer=(key:string,value:Answer)=>updateAnswers({[key]:value})
 const extra=(key:string,label:string,kind?:Parameters<typeof Field>[0]['kind'],opts?:Option[],max?:number)=><Field key={key} {...checks(key)} label={label} kind={kind} opts={opts} max={max} val={v.answers[key]??null} onChange={q=>answer(key,q)}/>
 const tech=(key:keyof Technology, q:Answer)=>master('productor','tecnologia_v2',{...technology,[key]:q})
 const deviceList=Array.isArray(technology.dispositivos)?technology.dispositivos:[]
 const setCost=(key:string,n:number|null)=>evalPatch({costos_desglose:{...e.costos_desglose,[key]:n}})
 const cost=(key:string,label:string)=><Field key={key} label={label} kind="number" val={e.costos_desglose?.[key]??null} onChange={n=>setCost(key,n as number|null)}/>
 const density=h.distancia_hileras_m&&h.distancia_plantas_m?10000/(h.distancia_hileras_m*h.distancia_plantas_m):null
 const plants=resumenSiembras(h)
 const wholeUnit=String(v.answers.cereza_unidad??e.unidad_original??'Quintal')
 const wholeAmount=typeof v.answers.cereza_cantidad==='number'?v.answers.cereza_cantidad:null
 const captureWhole=(amount:number|null,unit:string)=>{
  dismiss('cosecha_cereza_qq');const w=normalizedQQ({status:'medido',amount,unit},'cereza',equivalencias)
  setChanged(true);set(old=>({...old,evaluacion:{...old.evaluacion,encuesta_v2:{...(old.evaluacion.encuesta_v2??emptyV2()),answers:{...(old.evaluacion.encuesta_v2?.answers??{}),cereza_cantidad:amount,cereza_unidad:unit}},cosecha_cereza_qq:w,unidad_original:null,cantidad_original:null,tipo_cafe_original:null,factor_a_quintales:null}}))
 }
 const fieldMapped=(k:'latitud'|'longitud',min:number,max:number)=><Field {...checks(k)} label={k==='latitud'?'Latitud':'Longitud'} val={h[k]} kind="number" min={min} max={max} onChange={v=>master('parcela',k,v)}/>
 function captureGPS(){
  if(!navigator.geolocation){setGps('GPS no disponible en este dispositivo.');return}
  setGps('Buscando ubicación…')
  navigator.geolocation.getCurrentPosition(pos=>{
   const {latitude,longitude,accuracy,altitude}=pos.coords
   setChanged(true);set(old=>({...old,actualizarMaestro:true,parcela:{...old.parcela,latitud:Number(latitude.toFixed(6)),longitud:Number(longitude.toFixed(6)),...(altitude!==null?{altitud_m:Math.round(altitude)}:{})}}));setGps('Ubicación capturada. Precisión estimada: '+Math.round(accuracy)+' m.')
  },()=>setGps('No se pudo captar la ubicación. Revisa el permiso de GPS o escribe las coordenadas.'),{enableHighAccuracy:true,timeout:12000,maximumAge:0})
 }
 const financial=reconcileFinancial(e,v,equivalencias,initial.evaluacion)
 const financialAmount=(value:number|null)=>value===null?'Sin dato':'B/. '+fmt(value)
 const reconciliation=(fields:FinancialItem[])=><>
  {fields.map(field=>{
   const {key,label}=FINANCIAL_FIELDS[field],item=financial.items[field]
   if(item.prior===null&&!item.rows&&v.answers[key]==null)return null
   const zeroAllowed=(field!=='ventas'||(e.destino_venta_cereza_qq??0)<=0)&&(!item.rows||item.complete&&item.total===0)
   const opts:Option[]=[['conservar','Conservar el monto registrado'],['detalle','Confirmar que el detalle cubre todo el rubro'],['cero','Confirmar que este rubro es cero']]
   const usableOpts=opts.filter(o=>o[0]===item.requested||o[0]==='conservar'||o[0]==='detalle'&&item.complete||o[0]==='cero'&&zeroAllowed)
   return <div key={key} className="min-w-0 rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-3">
    <h3 className="font-semibold">{label}</h3>
    {item.prior!==null&&<p className="mt-1 text-sm">Monto registrado: <strong>{financialAmount(item.prior)}</strong></p>}
    <p className="text-sm">Detalle capturado{item.complete?'':' (incompleto)'}: <strong>{financialAmount(item.total)}</strong></p>
    <p className="mb-2 text-sm">Monto que se guardará: <strong>{financialAmount(item.totalOfficial)}</strong>{item.used==='conservar'&&item.prior!==null?' (se conserva el anterior)':''}</p>
    <Field label={'Cómo tratar '+label.toLocaleLowerCase('es')} kind="select" val={item.requested} opts={usableOpts} onChange={q=>answer(key,q??'conservar')}/>
    {field==='transporte'&&<p className="mt-1 text-sm">Confirma el detalle solo si incluye tanto el traslado de cosecha como el traslado final, cuando correspondan.</p>}
    {field==='ventas'&&<p className="mt-1 text-sm">Incluye las ventas directas en cereza y las de los lotes procesados. El detalle no se suma al ingreso previo.</p>}
    {item.used!==item.requested&&<p className="mt-1 text-sm text-amber-900">Completa el detalle o confirma que no hubo monto. Lo incompleto no sustituye el valor registrado.</p>}
   </div>
  })}
 </>
 function prepare(state:Estado){
  const answers={...v.answers}
  for(const key of ['reuso_aguas_mieles','credito_detalle'])if(typeof answers[key]==='string')answers[key]=answers[key].trim()||null
  const prepared=saveFactors({...v,answers},equivalencias)
  const candidate:Expediente={...x,productor:{...p,codigo_productor:p.codigo_productor.trim().toUpperCase(),...(p.territorio_manual?resolverTerritorio(limpiarTerritorioManual(p.territorio_manual),territorios):{})},parcela:{...h,codigo_parcela:h.codigo_parcela.trim().toUpperCase()},evaluacion:{...summarize({...e,destino_procesamiento_qq:priorProcessing},prepared,equivalencias,initial.evaluacion),estado_validacion:state}}
  return {prepared,candidate}
 }
 function firstIssue(state:Estado,onlyStep?:number):SurveyIssue|null{
  const {prepared,candidate}=prepare(state)
  let main=validar(candidate,equivalencias,onlyStep)
  for(const [pos,scope,key,code,before] of [
   [0,'productor','codigo_productor',candidate.productor.codigo_productor,initial.productor.codigo_productor],
   [1,'parcela','codigo_parcela',candidate.parcela.codigo_parcela,initial.parcela.codigo_parcela]
  ] as const){
   if(code&&(onlyStep===undefined||onlyStep===pos)&&(!main||main.paso>pos)&&
    (!initial[scope].updated_at||code!==before)&&codeTaken?.(scope,candidate[scope].id,code))
    main={paso:pos,field:key,error:'El código '+code+' ya se usa en otro expediente. Escribe otro número.'}
  }
  if((onlyStep===undefined||onlyStep===4)&&(!main||main.paso>4||main.paso===4&&['destinos','destino_procesamiento_qq'].includes(main.field??''))){
   const empty=state==='validado'?prepared.lots.findIndex(l=>!l.code.trim()||l.code.trim().toUpperCase()==='LOT-'):-1
   if(empty>=0)return {paso:4,field:'codigo_lote_'+empty,error:'Indica el número del lote '+(empty+1)+'.'}
   const codeIssue=firstDuplicateLotCode(prepared.lots)
   if(codeIssue)return {paso:4,...codeIssue}
  }
  const fieldIssue=validateFieldCosts(prepared.answers,candidate.evaluacion,initial.evaluacion,state==='validado'||onlyStep===5||onlyStep===6,onlyStep)
  if(fieldIssue&&(!main||fieldIssue.paso<main.paso))return fieldIssue
  if(main?.field==='territorio'&&!candidate.productor.territorio_id&&!candidate.productor.territorio_manual)return territoryIssue
  const lot=validateV2(prepared,state==='validado',candidate.evaluacion.destino_procesamiento_qq,candidate.evaluacion.destino_venta_cereza_qq,equivalencias)
  return lot&&(onlyStep===undefined||onlyStep===lot.step)&&(!main||lot.step<main.paso||(lot.step===4&&main.paso===4&&['destinos','destino_procesamiento_qq'].includes(main.field??'')))?{paso:lot.step,error:lot.error,field:{4:'lotes',5:'costos',6:'ventas'}[lot.step]}:main
 }
 function next(){
  const relevant=firstIssue(step===0||step===4?'validado':'borrador',step)
  if(relevant){show(relevant);return}
  move(step+1)
 }
 async function save(state:Estado){
  const {candidate}=prepare(state)
  const found=firstIssue(state)
  if(found&&state!=='borrador'){show(found);return}
  const held=found??(!p.territorio_id&&!p.territorio_manual?territoryIssue:undefined)
  const conditions=reportableHealth(health),hasHealth=!!health.last||conditions.length>0
  if(hasHealth&&(!online||!healthNotice||health.consentNotice!==healthNotice)){
   show({paso:0,error:'Para guardar las respuestas de salud, conéctate y confirma el aviso vigente. También puedes omitirlas y guardar el resto del registro.'});return
  }
  if(hasHealth&&state==='borrador'&&held){show(held);return}
  setSaving(true);setError('')
  try{await onSave(candidate,state==='borrador'?held:undefined,hasHealth&&healthNotice?{last:health.last,conditions,privacyNotice:healthNotice}:undefined)}catch(err){setError(err instanceof Error?err.message:'No se pudo guardar en el dispositivo.')}
  finally{setSaving(false)}
 }
 const attachment=(slot:AnalysisSlot)=><AnalysisAttachment slot={slot} pending={x.adjuntosAnalisis?.[slot]} saved={e[slot]} online={online} onChange={file=>{
  setChanged(true);set(old=>({...old,adjuntosAnalisis:{...old.adjuntosAnalisis,[slot]:file}}))
 }}/>
 const section=[
  <><Section title="Identificación"><RecordCodeField prefix="PRO" label="Código del productor" value={p.codigo_productor} {...checks('codigo_productor')} onChange={q=>master('productor','codigo_productor',q)}/><Field {...checks('tipo_beneficiario')} label="Tipo de beneficiario" kind="select" opts={[['directo','Beneficiario directo'],['indirecto','Beneficiario indirecto']]} val={p.tipo_beneficiario??null} onChange={q=>master('productor','tipo_beneficiario',q)}/>{m('productor','nombre_completo','Nombre completo')}{m('productor','telefono','Teléfono')}{m('productor','correo','Correo electrónico')}{m('productor','edad',undefined,'number',true)}<Field {...checks('sexo')} label="Sexo (opcional)" kind="select" opts={Object.entries(SEXO_PRODUCTOR_LABEL)} val={p.sexo==='intersexual'?null:p.sexo??null} hint={p.sexo==='intersexual'?'Hay una respuesta anterior guardada. Se conserva si no seleccionas otra.':'Registra solo lo que indique la persona. Puedes dejarlo en blanco.'} onChange={q=>{dismiss('sexo');dismiss('sexo_otro');setChanged(true);set(old=>({...old,actualizarMaestro:true,productor:{...old.productor,sexo:q as typeof p.sexo,sexo_otro:q==='otra_respuesta'?old.productor.sexo_otro??null:null}}))}}/>{p.sexo==='otra_respuesta'&&<Field {...checks('sexo_otro')} label="Especifica otra respuesta (opcional)" val={p.sexo_otro??null} onChange={q=>master('productor','sexo_otro',q)}/>}<Field label="Nivel más alto de estudios alcanzado" kind="select" opts={estudios} val={p.nivel_estudios??null} onChange={q=>master('productor','nivel_estudios',q)}/>{m('productor','anios_cultivando_robusta',undefined,'number',true)}{m('productor','pertenece_organizacion','¿Pertenece a una organización?','bool')}{p.pertenece_organizacion&&m('productor','organizacion_nombre','Nombre de la organización')}{m('productor','dependientes_economicos',undefined,'number',true)}{ev('fecha_levantamiento','Fecha de levantamiento','date')}</Section>
   <HealthSurvey evaluationId={initial.evaluacion.id} revision={initial.evaluacion.revision} privacyNotice={healthNotice} canWithdraw={role==='coordinador'} value={health} onChange={v=>{setHealth(v);setChanged(true)}} disabled={saving}/>
   <Section title="Territorio">
    <p className="sm:col-span-2 text-sm text-slate-700">Escribe la ubicación directamente. Si aparece una sugerencia del catálogo, puedes usarla; no es obligatorio.</p>
    {fieldsOfTerritory.map(([key,label,field],i)=>{
     const {error}=checks(field),id='territorio-'+key
     return <div key={key} className="min-w-0">
      <label htmlFor={id} className="block"><span>{label}</span></label>
      <input className="input" id={id} data-survey-field={field} list={id+'-sugerencias'} type="text" value={location[key]??''} maxLength={LONGITUD_TERRITORIO} aria-invalid={error?true:undefined} aria-describedby={error?id+'-error':undefined} onChange={event=>setTerrManual(key,event.target.value)} />
      <datalist id={id+'-sugerencias'}>{u((suggestions[i]??[]).map(t=>t[key]).filter(v=>v&&claveTerritorio(v)!=='sin especificar')).map(v=><option key={v} value={v}/>)}</datalist>
      {error&&<p id={id+'-error'} className="text-sm text-red-800">{error}</p>}
     </div>
    })}
   </Section>
   <Section title="Acceso y uso de tecnología"><Choices label="Dispositivos disponibles" val={deviceList} options={['Celular inteligente','Tableta','Computadora','Ninguno']} onChange={q=>tech('dispositivos',q.at(-1)==='Ninguno'?['Ninguno']:q.filter(y=>y!=='Ninguno'))}/>
   <Field label="¿Tiene conexión a internet?" kind="select" opts={['Sí','No','Intermitente']} val={technology.conexion??null} onChange={q=>master('productor','tecnologia_v2',{...technology,conexion:q,...(q==='No'?{horario:null,horas:null,horario_tipo:null,horas_rango:null}:{})})}/>
   {(technology.conexion==='Sí'||technology.conexion==='Intermitente')&&<ConnectionChoices value={technology} error={checks('horas').error} scheduleError={checks('horario').error} onChange={q=>{dismiss('horario');dismiss('horas');master('productor','tecnologia_v2',q)}}/>}
   <Field label="¿Sabe unirse a reuniones virtuales?" kind="select" opts={skills} val={technology.reuniones??null} onChange={q=>master('productor','tecnologia_v2',{...technology,reuniones:q,...(q==='No'||q===null?{plataformas:[]}:{})})}/>
   {(technology.reuniones==='Sí'||technology.reuniones==='Con ayuda')&&<Choices label="Plataformas que utiliza" options={['Zoom','Google Meet','Microsoft Teams','WhatsApp','Otra']} val={Array.isArray(technology.plataformas)?technology.plataformas:[]} onChange={q=>tech('plataformas',q)}/>}
   {([['encuestas','¿Sabe llenar encuestas digitales?'],['qr','¿Sabe escanear códigos QR?'],['mensajes','WhatsApp: enviar mensajes'],['llamadas','WhatsApp: hacer llamadas de voz'],['videollamadas','WhatsApp: hacer videollamadas']] as const).map(([key,label])=><Field key={key} label={label} val={technology[key]??null} kind="select" opts={skills} onChange={q=>tech(key,q)}/>)}</Section></>,
  <><Section title="Finca y hectárea testigo"><RecordCodeField prefix="PAR" label="Código de parcela" value={h.codigo_parcela} {...checks('codigo_parcela')} onChange={q=>master('parcela','codigo_parcela',q)}/>{m('parcela','nombre_finca','Nombre de finca')}{m('parcela','superficie_total_finca_ha',undefined,'number')}{m('parcela','superficie_total_cafe_ha',undefined,'number')}<p className="sm:col-span-2 rounded-xl bg-emerald-50 p-3">Área intervenida: <strong>1.00 ha</strong>, separada de la superficie total.</p>{fieldMapped('latitud',-90,90)}{fieldMapped('longitud',-180,180)}<Field {...checks('altitud_m')} label="Altitud (metros sobre el nivel del mar)" kind="number" val={h.altitud_m??null} min={-500} max={9000} onChange={q=>master('parcela','altitud_m',q)}/><div className="sm:col-span-2"><button className="secondary" type="button" onClick={captureGPS}><LocateFixed size={16}/> Capturar ubicación actual</button> <span aria-live="polite">{gps}</span></div></Section>
   <Section title="Siembra y servicios">{m('parcela','distancia_hileras_m',undefined,'number')}{m('parcela','distancia_plantas_m',undefined,'number')}<div className="sm:col-span-2 min-w-0 space-y-3">
    <div>
     <h3 className="font-semibold">Plantas por rango de años</h3>
     <p className="text-sm text-slate-700">Sin renovar: años desde la siembra. <strong>R = Renovadas:</strong> años desde la última renovación. Cuenta cada planta en una sola columna.</p>
     <p className="mt-1 text-sm text-slate-700">Si una planta ya estaba contada en la siembra, réstala de ese rango antes de sumarla en R.</p>
    </div>
    <div className="grid min-w-0 gap-2">
     {RANGOS_SIEMBRA.map(([s,r,label])=><fieldset key={s} className="min-w-0 rounded-xl border border-emerald-900/15 bg-white/60 px-3 pb-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <div className="grid min-w-0 grid-cols-2 gap-2">
       <Field {...checks(s)} label="Sin renovar" val={h[s]??null} kind="number" integer max={MAX_PLANTAS_POR_RANGO} onChange={v=>master('parcela',s,v??0)}/>
       <Field {...checks(r)} label="Renovadas (R)" val={h[r]??null} kind="number" integer max={MAX_PLANTAS_POR_RANGO} onChange={v=>master('parcela',r,v)}/>
      </div>
      <p className="mt-2 text-right text-sm tabular-nums">Subtotal: <strong>{fmt(conteoPlantas(h[s])+conteoPlantas(h[r]))}</strong></p>
     </fieldset>)}
    </div>
    <p className="rounded-xl bg-emerald-50 p-3 tabular-nums" aria-live="polite">Total declarado: <strong>{fmt(plants.declaradas)} plantas</strong> · R: <strong>{plants.renovadas===null?'sin dato':fmt(plants.renovadas)}</strong><br/>Densidad teórica: <strong>{density?fmt(density)+' plantas/ha':'sin distancias'}</strong>.</p>
   </div>{[['energia_electrica','Energía eléctrica'],['camino_transitable','Camino transitable']].map(([k,l])=>k&&l&&<Field key={k} label={l} val={h.servicios_basicos[k]??null} kind="bool" onChange={v=>master('parcela','servicios_basicos',{...h.servicios_basicos,[k]:v})}/>)}</Section>
   <Section title="Agua en la finca">
    <Choices label="Fuentes de agua" val={Array.isArray(v.answers.fuentes_agua)?v.answers.fuentes_agua:[]} options={['Ríos','Quebradas','Ojos de agua','Pozos perforados','Acueductos']} onChange={q=>vPatch({answers:{...v.answers,fuentes_agua:q}})}/>
    <Field label="Disponibilidad de agua" kind="select" opts={[[ 'todo_el_anio','Tiene agua todo el año'],['falta_en_algun_momento','Hace falta en algún momento']]} val={v.answers.disponibilidad_agua??null} onChange={q=>vPatch({answers:{...v.answers,disponibilidad_agua:q}})}/>
    {((Array.isArray(v.answers.fuentes_agua)&&v.answers.fuentes_agua.length>0)||v.answers.proteccion_agua!=null)&&extra('proteccion_agua','¿Cómo protege cada fuente de agua?','memo')}
   </Section></>,
  <Section title="Insumos y costos">
   <InputApplication evaluation={e} onChange={evalPatch}/>
   <Choices label="¿Qué otros insumos usó en la finca?" val={farmInputs} options={['Semillas o plantones','Sustrato o bolsas de vivero','Materiales de siembra y mantenimiento','Otros','Ninguno']} onChange={q=>{const clean=q.at(-1)==='Ninguno'?['Ninguno']:q.filter(y=>y!=='Ninguno');vPatch({answers:{...v.answers,otros_insumos_finca:clean,...(clean.includes('Otros')?{}:{otros_insumos_detalle:null})}})}}/>
   {farmInputs.includes('Otros')&&extra('otros_insumos_detalle','Especifica qué otros insumos usó')}
   <p className="sm:col-span-2 text-sm text-slate-700">No vuelvas a poner abonos, fertilizantes ni productos de control de plagas en «Otros insumos».</p>
   {cost('insumos','Otros insumos de finca (B/.)')}{cost('fertilizantes','Abonos y fertilizantes (B/.)')}{cost('control_plagas','Control de plagas y enfermedades (B/.)')}
  </Section>,
  <><Section title="Manejo agronómico y ambiental">
   <div className="min-w-0 space-y-2"><Field {...checks('analisis_suelo_12m')} label="¿Realizó un análisis de suelo en los últimos 12 meses?" kind="select"
    opts={[[ 'si','Sí, en los últimos 12 meses'],['no','No en los últimos 12 meses'],['nunca','Nunca ha hecho análisis de suelo']]}
    val={e.analisis_suelo_12m===true?'si':e.analisis_suelo_12m===false&&e.analisis_suelo_nunca===true?'nunca':e.analisis_suelo_12m===false?'no':null}
    onChange={q=>evalPatch({analisis_suelo_12m:q===null?null:q==='si',analisis_suelo_nunca:q==='nunca'?true:null})}/>
   {attachment('adjunto_analisis_suelo')}</div>
   <div className="min-w-0 space-y-2">{ev('tiene_evaluacion_residuos','¿Tiene evaluación de residuos?','bool')}
   {attachment('adjunto_evaluacion_residuos')}</div>
   <Field {...checks('grados_brix')} label="Evaluación de grados Brix (°Bx)" kind="number" min={0} max={100} val={e.grados_brix??null}
    hint="De 0 a 100 °Bx. Admite decimales. Déjalo en blanco si no se midió." onChange={q=>evalPatch({grados_brix:q as number|null})}/>
   {ev('rango_sombra','Rango de sombra','select',['0%','1-25%','26-50%','51-75%','76-100%',['no_sabe','No sabe']])}
   {ev('especies_sombra','Especies de sombra','list')}{ev('plagas_principales','Principales plagas','list')}{ev('enfermedades_principales','Principales enfermedades','list')}
   <Choices label="Prácticas de conservación de la finca" val={e.conservacion_finca??[]} options={['Barreras vivas','Barreras muertas','Curvas de nivel','Coberturas','Terrazas']} onChange={q=>evalPatch({conservacion_finca:q})}/>
   {extra('clima_ultimo_anio','¿Qué cambios en el clima notó en el último año?','memo')}
  </Section>
  <Section title="Seguridad durante el trabajo">{ev('usa_epp','¿Usa equipos de protección personal?','bool')}{e.usa_epp&&ev('elementos_epp','Elementos de protección usados','list')}{ev('tiene_botiquin','¿Tiene un botiquín en la finca?','bool')}{ev('acceso_centro_salud','¿Tiene acceso a un centro de salud?','bool')}</Section>
  </>,
  <><Section title="Total de cereza de la hectárea testigo">
   <Field {...checks('cosecha_cereza_qq')} label="Cantidad de cosecha propia en cereza (unidad original)" kind="number" val={wholeAmount??(!('cereza_cantidad' in v.answers)?(e.tipo_cafe_original==='cereza'?e.cantidad_original:e.cosecha_cereza_qq):null)} onChange={q=>captureWhole(q as number|null,wholeUnit)}/>
   <Field label="Unidad de la cereza" kind="select" val={wholeUnit} opts={u(['Quintal','Lata','Libra','Kilogramo','Saco','Balde',wholeUnit,...equivalencias.filter(x=>x.activo!==false&&x.tipo_cafe==='cereza').map(x=>x.unidad_nombre)])} onChange={q=>{if(q)captureWhole(wholeAmount??(!('cereza_cantidad' in v.answers)?e.cantidad_original??e.cosecha_cereza_qq:null),String(q))}}/>
   {wholeAmount!==null&&factorFor(wholeUnit,'cereza',equivalencias)===null&&<p className="sm:col-span-2 rounded-lg bg-amber-50 p-3">No hay equivalencia aprobada para esta unidad en cereza. Puedes guardar la cantidad original como borrador.</p>}
  </Section>
  <div data-survey-field="destinos" tabIndex={-1}><Section title="1. Distribuye la cereza fresca">
   <p className="sm:col-span-2 text-sm text-slate-700">Anota únicamente lo que se vendió, se usó o se perdió mientras aún era cereza fresca. El café que consumiste o vendiste después de secar, pilar o tostar se registra como salida del lote, no aquí.</p>
   {destinos.map((k,i)=>k==='destino_procesamiento_qq'?null:k==='destino_consumo_hogar_qq'?<Field key={k} {...checks(k)} label="Consumo del hogar (libras)" kind="number" val={quintalesALibras(e[k])} hint="Solo cereza fresca. Registra el consumo posterior al procesamiento como salida del lote." onChange={q=>{dismiss(k);evalPatch({[k]:librasAQuintales(q as number|null)})}}/>:ev(k,lblDest[i]+' (qq)','number'))}
   <button type="button" className="secondary self-end" onClick={()=>evalPatch(Object.fromEntries(destinosSinProceso.filter(k=>e[k]===null).map(k=>[k,0])))}>Confirmar los destinos vacíos como cero</button>
   <div className="sm:col-span-2 rounded-xl bg-emerald-50 p-3">
    <span className="font-semibold">Cereza disponible para repartir en lotes</span>
    <output className="mt-1 block text-xl font-bold">{processingBudget===null?'Completa la cosecha y los destinos de cereza':processingBudget<0?'Los destinos exceden la cosecha por '+fmt(-processingBudget)+' qq':fmt(processingBudget)+' qq'}</output>
    <p className="text-sm">{processingBudget!==null&&processingBudget>=0?'Lo cosechado menos la cereza vendida, consumida, destinada a semilla o perdida antes de procesar. Si se procesó, reparte este saldo entre los lotes.':'Escribe 0 cuando confirmes que un destino no se usó.'}</p>
    {!v.lots.length&&(priorProcessing??0)>0&&<button type="button" className="secondary mt-2" onClick={()=>{setPreserveLegacyProcessing(false);setChanged(true);setIssue(null)}}>Confirmar que no se procesó cereza</button>}
   </div>
  </Section></div>
  <div data-survey-field="lotes" tabIndex={-1}><LotsEditor v={v} eq={equivalencias} patch={vPatch} budget={processingBudget} issue={issue}/></div>
  <div className="rounded-xl bg-emerald-50 p-3">
   <span id="cereza-proceso-label" className="font-semibold">Cereza enviada a procesamiento</span>
   <output aria-labelledby="cereza-proceso-label" className="mt-1 block text-xl font-bold">{processing===null?'Pendiente de calcular':fmt(processing)+' qq'}</output>
   <p className="mt-1 text-sm">{processing===null?'Completa la entrada en cereza de todos los lotes en quintales o con una equivalencia aprobada.':!v.lots.length&&(priorProcessing??0)>0?'Este es el valor del registro anterior. Agrega los lotes para confirmarlo.':'Es la suma de la cereza que entró a los lotes, no el peso vendido ni el resultado del tostado.'}</p>
   {processingBudget!==null&&processing!==null&&Math.abs(processing-processingBudget)>0.01&&<p className="mt-1 font-semibold text-amber-950">{mensajeCuadre(Math.round((processing-processingBudget)*1000000)/1000000)}</p>}
  </div>
  {v.lots.length>0&&<SalesEditor v={v} eq={equivalencias} patch={vPatch} processedOnly/>}
  <Section title="Mano de obra y transporte de cosecha">
   {(['mo_normal_familiar','mo_normal_contratada','mo_cosecha_familiar','mo_cosecha_contratada','jornales_familiares_sin_pago'] as const).map(k=><Field key={k} {...checks(k)} label={qs[k]??k} val={e[k]} kind="number" integer onChange={q=>evalPatch({[k]:q})}/>)}
   <FieldCostCapture evaluation={e} answers={v.answers} check={checks} setAnswers={updateAnswers} setCost={setCost}/>
  </Section></>,
  <><Section title="Infraestructura y secado">
   <Choices label="Infraestructura disponible" val={e.infraestructura_finca??[]} options={['Secador','Espacio de almacenaje','Planta de procesamiento']} onChange={q=>evalPatch({infraestructura_finca:q})}/>
   {ev('destino_pulpa','¿Qué hace con la pulpa?','select',['Compost','Aplicación en finca','Retiro','Otro','No aplica'])}
   <Field {...checks('destino_aguas_mieles')} label="¿Cómo maneja las aguas mieles?" kind="select" val={e.destino_aguas_mieles} opts={['Tratamiento','Reutilización','Tratamiento y reutilización','Descarga sin tratamiento','Otro','No aplica']} onChange={q=>{evalPatch({destino_aguas_mieles:q as string|null});if(!reusesHoneyWater(q as string|null))answer('reuso_aguas_mieles',null)}}/>
   {reusesHoneyWater(e.destino_aguas_mieles)&&<Field {...checks('reuso_aguas_mieles')} label="¿Cómo reutiliza las aguas mieles?" val={v.answers.reuso_aguas_mieles??null} onChange={q=>answer('reuso_aguas_mieles',q)}/>}
   {extra('metodo_secado','Método de secado','select',['Cama africana','Secador solar','Piso de cemento','Lona en tierra','No aplica'])}
   {v.answers.metodo_secado&&v.answers.metodo_secado!=='No aplica'&&<>
    {hasNatural&&extra('dias_secado_natural','Días de secado de la ruta natural','number')}
    {hasDepulped&&extra('dias_secado_despulpado','Días de secado de la ruta despulpada','number')}
    {extra('capacidad_secado_qq','Capacidad del secador o área de secado (qq por tanda)','number')}
    {extra('capacidad_estado','¿En qué estado entra el café al secado?','select',[['Cereza','Cereza entera (ruta natural)'],['Pergamino','Café despulpado: pergamino húmedo (código anterior)'],['Pergamino húmedo','Café despulpado: pergamino húmedo']].filter(o=>o[0]!=='Pergamino'||v.answers.capacidad_estado==='Pergamino').map(o=>[o[0]!,o[1]!] as const))}
    <p className="sm:col-span-2 text-sm text-slate-700">La capacidad se mide al cargar el secador, antes de que el café pierda humedad.</p>
   </>}
  </Section><div data-survey-field="costos" tabIndex={-1}><CostsEditor v={v} patch={vPatch}/></div>
  {(financial.hasIndependentTotal||(['procesamiento_secado','empaque','transporte'] as const).some(key=>financial.items[key].prior!==null||financial.items[key].rows>0||v.answers[FINANCIAL_FIELDS[key].key]!=null))&&
   <Section title="Conciliación de costos">
    {reconciliation(['procesamiento_secado','empaque','transporte'])}
    {financial.hasIndependentTotal&&<div className="min-w-0 rounded-xl border border-emerald-900/10 bg-emerald-50/60 p-3 sm:col-span-2">
     <p className="font-semibold">Total anterior sin desglose conciliado: {financialAmount(financial.oldCostTotal)}</p>
     <p className="text-sm">Suma de rubros: {financialAmount(financial.calculatedCostTotal)}. Solo reemplaza el total anterior si esta suma cubre todos los costos de la evaluación.</p>
     <Field label="Cómo tratar el total anterior" kind="select" val={financial.requestedTotal} opts={financial.calculatedCostTotal===null?[['conservar','Conservar el total anterior']]:[['conservar','Conservar el total anterior'],['detalle','Confirmar que los rubros cubren todos los costos']]} onChange={q=>answer(TOTAL_COST_CHOICE,q??'conservar')}/>
    </div>}
   </Section>}
  </>,
  <><Section title="Canal y mercado">
   <SalesChoices evaluation={e} onChange={evalPatch}/>
   {ev('cafe_comprado_terceros_qq','Café comprado a terceros (qq; no se suma a la cosecha propia)','number')}
   <p className="sm:col-span-2 text-sm text-slate-700">El autoconsumo ya se anota como peso en Cosecha o en las salidas del lote. No se registra como ingreso.</p>
   {ev('lleva_registros','¿Lleva registros de ingresos y gastos?','bool')}
   <Field {...checks('acceso_credito')} label="¿Tiene acceso a crédito?" kind="bool" val={e.acceso_credito} onChange={q=>{evalPatch({acceso_credito:q as boolean|null});if(q!==true)answer('credito_detalle',null)}}/>
   {e.acceso_credito===true&&<Field {...checks('credito_detalle')} label="¿A qué créditos tiene acceso?" val={v.answers.credito_detalle??null} hint="Indica el tipo o la entidad, sin número de cuenta." onChange={q=>answer('credito_detalle',q)}/>}
  </Section><div data-survey-field="ventas" tabIndex={-1}><SalesEditor v={v} eq={equivalencias} patch={vPatch}/></div>{(financial.items.ventas.prior!==null||financial.items.ventas.rows>0||v.answers.conciliacion_ventas!=null)&&<Section title="Conciliación de ventas">{reconciliation(['ventas'])}</Section>}<Section title="Marca y registros">
   {ev('nombre_marca','Nombre del café')}{ev('registro_mida','¿Está inscrito como productor en el SIGAP del MIDA?','select',registry.slice(0,3))}
   {extra('registro_agroindustrias','¿Cuenta con registro ante Agroindustrias del MIDA?','select',registry)}
   {extra('registro_marca','¿Cuenta con registro de marca?','select',registry)}<LegalDocumentChoices evaluation={e} onChange={evalPatch}/>
  </Section><Section title="Carnés para la actividad">
   {extra('carne_blanco','¿Tiene carné de buena salud (blanco)?','bool')}
   {extra('carne_verde','¿Tiene carné de manipulador de alimentos (verde)?','bool')}
  </Section></>,
  <><Section title="Seguimiento y beneficios de BioRural">
   <ActivityChoices evaluation={e} error={checks('eslabon_actual').error} onChange={evalPatch}/>
   {ev('traba_subir_eslabon','Principal limitante para avanzar de eslabón','select',['Financiamiento','Infraestructura','Transporte','Capacitación','Formalización','Acceso a compradores','Ninguna','Otra'])}
   {ev('asistencia_tecnica_12m','¿Recibió asistencia en los últimos 12 meses?','bool')}{e.asistencia_tecnica_12m&&ev('instituciones_asistencia','Instituciones que dieron apoyo','list')}
   {ev('capacitaciones_requeridas','Capacitaciones que necesita','list')}
   <Choices label="Beneficios recibidos del proyecto" val={Array.isArray(v.answers.beneficios)?v.answers.beneficios:[]} options={['Vivero/cultivo','Beneficiado/secado','Capacitación','Otro']} onChange={q=>vPatch({answers:{...v.answers,beneficios:q,...(!q.includes('Otro')?{beneficios_otro:null}:{})}})}/>
   {Array.isArray(v.answers.beneficios)&&v.answers.beneficios.includes('Otro')&&extra('beneficios_otro','¿Qué otro beneficio recibió?')}
   {extra('objetivo_fondos','¿Qué cambio busca con los fondos del proyecto?','select',['Ampliar superficie de café robusta','Mejorar rendimiento del cafetal existente','Ambas acciones','Solo calidad, secado o acceso al mercado','Permisología y tramitología'])}
  </Section><Section title="Observaciones y foto del registro">
   {extra('observaciones','Observaciones del registro','memo')}
   <label className="min-w-0 font-medium">Adjuntar foto privada (JPG, PNG o WebP; hasta 5 MB)<input className="input mt-1 w-full" type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>{
    const blob=event.target.files?.[0];if(!blob)return
    if(!['image/jpeg','image/png','image/webp'].includes(blob.type)||!blob.size||blob.size>5*1024*1024){setPhotoMessage('Selecciona una foto JPG, PNG o WebP de hasta 5 MB.');event.target.value='';return}
    setChanged(true);setPhotoMessage('Foto lista para guardar con el expediente.');set(old=>({...old,fotoRegistro:{blob,id:crypto.randomUUID()}}))
   }}/></label>
   {photoMessage&&<p aria-live="polite">{photoMessage}</p>}
   {x.fotoRegistro&&<button type="button" className="secondary" onClick={()=>{set(old=>({...old,fotoRegistro:null}));setPhotoMessage('Foto pendiente retirada.')}}>Quitar foto pendiente</button>}
   {e.foto_registro&&<button type="button" className="secondary" onClick={async()=>{const res=await db().storage.from('biorural-registros').createSignedUrl(e.foto_registro!,90);if(res.error){setPhotoMessage('No se pudo abrir la foto. Revisa conexión y permisos.');return}const a=document.createElement('a');a.href=res.data.signedUrl;a.target='_blank';a.rel='noopener noreferrer';a.click()}}>Abrir foto del expediente</button>}
  </Section></>

 ]
 return <section className="survey-shell" ref={shell}>
  <div className="survey-masthead">
   <div><p className="eyebrow">Captura de campo · {e.tipo_evaluacion==='inicial'?'Evaluación inicial (línea base)':'Evaluación final'}</p><h1 tabIndex={-1} ref={title}>{pasoNames[step]}</h1></div>
   <button type="button" className="secondary survey-exit" onClick={()=>{if(!changed||window.confirm('¿Cerrar sin guardar estos cambios?'))onClose()}}><ArrowLeft size={16} aria-hidden="true"/> Volver al tablero</button>
  </div>
  <div className="survey-journey">
   <div className="survey-progress"><span>Paso <strong>{step+1}</strong> de {pasoNames.length}</span>
    <progress aria-label="Posición en la encuesta" max={pasoNames.length} value={step+1}/>
    <button type="button" className="secondary survey-step-toggle" aria-expanded={stepsOpen} aria-controls="survey-navigation" onClick={()=>setStepsOpen(v=>!v)}>Ver pasos <ChevronDown size={16} aria-hidden="true"/></button>
   </div>
   <nav id="survey-navigation" aria-label="Pasos de evaluación" className={'survey-navigation'+(stepsOpen?' survey-navigation--open':'')}>{pasoNames.map((s,i)=><button type="button" className="survey-nav-item" key={s} aria-current={step===i?'step':undefined} onClick={()=>move(i)}><span aria-hidden="true">{String(i+1).padStart(2,'0')}</span>{s}</button>)}</nav>
  </div>
  {issue&&<p role="alert" tabIndex={-1} data-survey-message className="rounded-lg bg-red-50 p-3 font-semibold text-red-900">{issue.error}</p>}
  {section[step]}{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 font-semibold text-red-900">{error}</p>}
  {step===4&&<div aria-live="polite" className={'dark-glass harvest-validation sticky z-10 my-3 rounded-2xl p-3 '+(balance.balance&&balance.completo?'harvest-valid':'harvest-observed')}><strong>{balance.balance&&balance.completo?'Cereza cuadrada':'Cuadre de cereza pendiente'}</strong> · Distribuida {fmt(balance.n)} / {balance.total===null?'sin total':fmt(balance.total)} qq {balance.completo&&balance.diferencia!==null&&!balance.balance&&' · '+(balance.diferencia>0?'Sobran ':'Faltan ')+fmt(Math.abs(balance.diferencia))+' qq'}<progress aria-label="Porcentaje distribuido" className="block w-full" max={100} value={balance.total&&balance.total>0?Math.max(0,Math.min(100,100*balance.n/balance.total)):balance.balance?100:0}/></div>}
  <div className="survey-actions">
   <div className="survey-actions__navigation">
    <button type="button" className="secondary" disabled={step===0} onClick={()=>move(step-1)}><ArrowLeft size={16} aria-hidden="true"/> Anterior</button>
    {step<pasoNames.length-1&&<button type="button" className="button" onClick={next}>Siguiente <ArrowRight size={16} aria-hidden="true"/></button>}
   </div>
   <div className="survey-actions__save">
    <button type="button" className="secondary" disabled={saving} onClick={()=>void save('borrador')}><Save size={16} aria-hidden="true"/> Guardar borrador</button>
    <button type="button" className={step===pasoNames.length-1?'button':'secondary'} disabled={saving} onClick={()=>void save('validado')}><Check size={17} aria-hidden="true"/> Validar y guardar</button>
   </div>
  </div>
 </section>
}
