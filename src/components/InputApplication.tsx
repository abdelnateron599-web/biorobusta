import type {Evaluacion} from '../types'
import {emptyV2,type Answer} from '../surveyV2'
import {Field,type Value,type Option} from './SurveyControls'

export const FRECUENCIAS_INSUMOS=['Según monitoreo','Semanal','Quincenal','Mensual','Trimestral','Cuatrimestral','Otra','No aplica'] as const
const opcionesFrecuencia:Option[]=FRECUENCIAS_INSUMOS.map(f=>f==='Trimestral'?[f,'Trimestral (cada 3 meses)']:f==='Cuatrimestral'?[f,'Cuatrimestral (cada 4 meses)']:f)
type Frequency=typeof FRECUENCIAS_INSUMOS[number]
type AnswerKey='insumos_frecuencia_organico'|'insumos_frecuencia_quimico'|'insumos_aplica_plagas'|'insumos_productos_plagas'|'insumos_frecuencia_plagas'|'insumos_aplica_enfermedades'|'insumos_productos_enfermedades'|'insumos_frecuencia_enfermedades'
type AnswerPatch=Partial<Record<AnswerKey,Answer>>
const categories=[{name:'plagas',title:'Control de plagas',applies:'insumos_aplica_plagas',products:'insumos_productos_plagas',frequency:'insumos_frecuencia_plagas'},
 {name:'enfermedades',title:'Control de enfermedades',applies:'insumos_aplica_enfermedades',products:'insumos_productos_enfermedades',frequency:'insumos_frecuencia_enfermedades'}] as const

function frequency(value:Value):Frequency|null{
 return typeof value==='string'&&FRECUENCIAS_INSUMOS.includes(value as Frequency)?value as Frequency:null
}
function products(value:Value):string[]{
 return Array.isArray(value)?value:[]
}
export function patchInputAnswers(e:Evaluacion,patch:AnswerPatch):Partial<Evaluacion>{
 const v=e.encuesta_v2??emptyV2()
 return {encuesta_v2:{...v,answers:{...v.answers,...patch}}}
}
export function patchControlStatus(e:Evaluacion,kind:typeof categories[number]['name'],status:boolean|null):Partial<Evaluacion>{
 const {applies,products,frequency}=categories.find(x=>x.name===kind)!
 return patchInputAnswers(e,{[applies]:status,...(status!==true?{[products]:null,[frequency]:null}:{})})
}

export function InputApplication({evaluation:e,onChange}:{evaluation:Evaluacion;onChange:(patch:Partial<Evaluacion>)=>void}){
 const a=e.encuesta_v2?.answers??{}
 const patch=(change:AnswerPatch)=>onChange(patchInputAnswers(e,change))
 const fertilizer=(kind:'organico'|'quimico')=>{
  const organic=kind==='organico',key=organic?'organicos':'quimicos',period=organic?'insumos_frecuencia_organico':'insumos_frecuencia_quimico'
  return <div className="sm:col-span-2 grid min-w-0 gap-4 sm:grid-cols-2">
   <Field label={organic?'Abonos orgánicos usados':'Fórmulas químicas aplicadas'} val={e.detalle_abonos?.[key]??null}
    onChange={q=>onChange({detalle_abonos:{...e.detalle_abonos,[key]:String(q??'')}})}/>
   <Field label={organic?'Frecuencia de aplicación de abono orgánico':'Frecuencia de aplicación de abono químico'}
    kind="select" opts={opcionesFrecuencia} val={frequency(a[period]??null)} onChange={q=>patch({[period]:frequency(q)})}/>
  </div>
 }
 return <>
  <Field label="Tipo de abono" kind="select" opts={[[ 'ninguno','Ninguno'],['organico','Orgánico'],['quimico','Químico'],['ambos','Ambos']]}
   val={e.tipo_abono} onChange={q=>{
    const change:AnswerPatch={}
    if(q!=='organico'&&q!=='ambos'&&'insumos_frecuencia_organico' in a)change.insumos_frecuencia_organico=null
    if(q!=='quimico'&&q!=='ambos'&&'insumos_frecuencia_quimico' in a)change.insumos_frecuencia_quimico=null
    onChange({tipo_abono:typeof q==='string'?q:null,...(Object.keys(change).length?patchInputAnswers(e,change):{})})
   }}/>
  {(e.tipo_abono==='organico'||e.tipo_abono==='ambos')&&fertilizer('organico')}
  {(e.tipo_abono==='quimico'||e.tipo_abono==='ambos')&&fertilizer('quimico')}
  {categories.map(({name,title,applies,products:productKey,frequency:frequencyKey})=><fieldset key={name} className="sm:col-span-2 min-w-0 rounded-xl border border-emerald-900/15 bg-white/60 p-3">
   <legend className="px-1 text-sm font-semibold">{title}</legend>
   <div className="grid min-w-0 gap-3 sm:grid-cols-2">
    <Field label={'¿Aplica productos para controlar '+name+'?'} kind="bool" val={typeof a[applies]==='boolean'?a[applies]:null}
     onChange={q=>onChange(patchControlStatus(e,name,typeof q==='boolean'?q:null))}/>
    {a[applies]===true&&<>
     <Field label={'Productos usados para controlar '+name} kind="list" val={products(a[productKey]??null)} onChange={q=>patch({[productKey]:products(q)})}/>
     <Field label={'Frecuencia de aplicación para '+name} kind="select" opts={opcionesFrecuencia} val={frequency(a[frequencyKey]??null)}
      onChange={q=>patch({[frequencyKey]:frequency(q)})}/>
    </>}
   </div>
  </fieldset>)}
  {((e.productos_control??[]).length>0||e.frecuencia_aplicacion)&&<details className="sm:col-span-2 rounded-xl bg-emerald-50 p-3 text-sm">
   <summary className="cursor-pointer font-semibold">Datos anteriores sin separar</summary>
   <p className="mt-2">Los datos originales se conservan. No se asignan automáticamente a una categoría.</p>
   {(e.productos_control??[]).length>0&&<p><strong>Productos registrados:</strong> {e.productos_control.join(', ')}</p>}
   {e.frecuencia_aplicacion&&<p><strong>Frecuencia general registrada:</strong> {e.frecuencia_aplicacion}</p>}
  </details>}
 </>
}
