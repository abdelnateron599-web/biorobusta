import {ANALYSIS_FILES} from '../analysisEvidence'
import {RANGOS_SIEMBRA} from '../siembras'
import {useEffect,useState} from 'react'
import {ESLABON_LABEL,SEXO_PRODUCTOR_LABEL,type Expediente,type Territorio,type TerritorioManual} from '../types'
import {prepareReviewedSurvey,readConflictReview,type ConflictReview,type Task} from '../syncService'
import type {ReviewChoice,ReviewField,ReviewScope} from '../conflictReview'
import {Modal} from './ui'

const sectionNames:Record<ReviewScope,string>={productor:'Productor',parcela:'Finca',evaluacion:'Evaluación'}
const fields:Record<string,string>={
 ...Object.fromEntries(RANGOS_SIEMBRA.flatMap(([s,r,label])=>[[s,label+' · Sin renovar'],[r,label+' · Renovadas (R)']])),
 ...Object.fromEntries(Object.entries(ANALYSIS_FILES).map(([key,label])=>[key,'Adjunto: '+label])),grados_brix:'Grados Brix (°Bx)',
 analisis_suelo:'Análisis de suelo',tiene_evaluacion_residuos:'Evaluación de residuos',sexo_declarado:'Sexo y detalle opcional',tipo_beneficiario:'Tipo de beneficiario',nivel_estudios:'Nivel de estudios',codigo_productor:'Código del productor',nombre_completo:'Nombre completo',telefono:'Teléfono',correo:'Correo',
 ubicacion_territorial:'Ubicación del territorio',tecnologia_v2:'Conectividad y tecnología',codigo_parcela:'Código de parcela',
 nombre_finca:'Nombre de finca',altitud_m:'Altitud',latitud:'Latitud',longitud:'Longitud',servicios_basicos:'Servicios básicos',
 encuesta_v2:'Respuestas detalladas: lotes, pesos, costos, ventas y otros datos',foto_registro:'Foto del expediente',
 fecha_levantamiento:'Fecha de levantamiento',nota_auditoria:'Nota de revisión',eslabon_actual:'Eslabón de la evaluación',
 destino_procesamiento_qq:'Cereza enviada a procesamiento (qq)',cosecha_cereza_qq:'Cosecha de cereza (qq)',
 cantidad_original:'Cantidad en la unidad original',costo_monetario_total:'Costo total',ingresos_ventas_total:'Ingresos por ventas',
}
const labelFor=(key:string)=>key==='conciliacion_financiera'?'Cuestionario y montos financieros (se conservan juntos)':fields[key]??key.replaceAll('_',' ').replace(/^./,letter=>letter.toUpperCase())
const msg=(e:unknown)=>typeof e==='object'&&e&&'message' in e?String(e.message):'No se pudo consultar el expediente.'
function show(f:ReviewField,value:unknown,territorios:Territorio[]){
 if(value===null||value===undefined||value==='')return 'Sin dato'
 if(Object.hasOwn(ANALYSIS_FILES,f.key))return value==='Nuevo adjunto pendiente'?String(value):'Adjunto guardado'
 if(f.key==='foto_registro')return value==='Nueva foto pendiente'?String(value):'Foto registrada'
 if(f.key==='eslabon_actual'&&typeof value==='string'&&value in ESLABON_LABEL)return ESLABON_LABEL[value as keyof typeof ESLABON_LABEL]
 if(f.key==='tipo_beneficiario')return value==='directo'?'Beneficiario directo':value==='indirecto'?'Beneficiario indirecto':'Sin dato'
 if(f.key==='sexo_declarado'&&value&&typeof value==='object'){
  const {sexo,detalle}=value as {sexo?:string;detalle?:string}
  const label=sexo==='intersexual'?'Respuesta anterior':sexo&&Object.hasOwn(SEXO_PRODUCTOR_LABEL,sexo)?SEXO_PRODUCTOR_LABEL[sexo as keyof typeof SEXO_PRODUCTOR_LABEL]:'Sin dato'
  return detalle?label+': '+detalle:label
 }
 if(f.key==='ubicacion_territorial'){
  const a=value as {territorio_id:string|null;territorio_manual:TerritorioManual|null}
  const territory=a.territorio_manual??territorios.find(t=>t.id===a.territorio_id)
  return territory?[territory.distrito,territory.corregimiento,territory.comunidad,territory.lugar_poblado].filter(Boolean).join(' / '):a.territorio_id?'Ubicación registrada sin nombre disponible en el catálogo':'Sin dato'
 }
 if(typeof value==='boolean')return value?'Sí':'No'
 if(typeof value!=='object')return String(value)
 if(Array.isArray(value)&&value.every(x=>typeof x==='string'))return value.length?value.join(', '):'Sin dato'
 return JSON.stringify(value,null,2)
}
export function ConflictDialog({uid,id,onClose,onPrepare,territorios}:{uid:string;id:string;onClose:()=>void;onPrepare:(entry:Expediente,expected:Task)=>void;territorios:Territorio[]}){
 const [data,setData]=useState<ConflictReview|null>(null),[error,setError]=useState(''),[choices,setChoices]=useState<Record<string,ReviewChoice>>({}),[busy,setBusy]=useState(false)
 useEffect(()=>{
  let active=true
  void readConflictReview(uid,id).then(result=>{if(active)setData(result)}).catch(e=>{if(active)setError(msg(e))})
  return()=>{active=false}
 },[uid,id])
 async function prepare(){
  if(!data||busy)return
  setBusy(true);setError('')
  try{const entry=await prepareReviewedSurvey(uid,data,choices);onPrepare(entry,data.task)}
  catch(e){setError(msg(e))}
  finally{setBusy(false)}
 }
 return <Modal title="Comparar el expediente pendiente" onClose={()=>{if(!busy)onClose()}}>
  <p className="mb-3">La copia del dispositivo sigue guardada. Elige qué conservar en cada diferencia. Abrir la versión revisada no envía ni sobrescribe nada.</p>
  {!data&&!error&&<p role="status">Cargando la versión actual…</p>}
  {data&&<>
   {data.remote.evaluacion?.estado_validacion==='validado'&&<p className="my-3 rounded-lg bg-amber-50 p-3">La versión actual ya está validada. Usa «Validar y guardar» solo después de revisar el formulario.</p>}
   {!data.fields.length&&<p className="my-3 rounded-lg bg-emerald-50 p-3">No hay datos distintos en las partes que cambiaron de versión. Puedes abrir el formulario revisado y comprobarlo antes de guardar.</p>}
   {(Object.keys(sectionNames) as ReviewScope[]).map(scope=>{
    const rows=data.fields.filter(f=>f.scope===scope)
    return rows.length>0&&<section className="my-4 space-y-3" key={scope}>
     <h3 className="font-bold">{sectionNames[scope]}</h3>
     {rows.map(f=><fieldset className="min-w-0 rounded-xl border border-emerald-900/20 p-3" key={f.id}>
      <legend className="px-2 font-semibold">{labelFor(f.key)}</legend>
      <div className="grid gap-2 sm:grid-cols-2">{(['local','actual'] as const).map(option=><div className="min-w-0 rounded-lg bg-white/75 p-2" key={option}>
       <label className="flex items-center gap-2 font-semibold"><input type="radio" name={f.id} checked={choices[f.id]===option} onChange={()=>setChoices(prev=>({...prev,[f.id]:option}))}/>{option==='local'?'Conservar de este dispositivo':'Conservar versión actual'}</label>
       <pre tabIndex={0} className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words font-sans text-sm">{show(f,f[option],territorios)}</pre>
      </div>)}</div>
     </fieldset>)}
    </section>
   })}
   <button className="button" type="button" disabled={busy||data.fields.some(f=>!choices[f.id])} onClick={()=>void prepare()}>{busy?'Comprobando versiones…':'Abrir formulario revisado'}</button>
  </>}
  {error&&<p role="alert" className="error mt-3">{error}</p>}
 </Modal>
}
