import {useId,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {FileText,Printer,X} from 'lucide-react'
import {ESLABON_LABEL,type Eslabon,type Estado,type Evaluacion,type Parcela,type Productor} from '../types'

type Cut=Pick<Evaluacion,'tipo_evaluacion'|'estado_validacion'|'fecha_levantamiento'|'cosecha_cereza_qq'|'ingresos_ventas_total'|'costo_monetario_total'>
export type FarmReportProps={
 productor:Pick<Productor,'codigo_productor'|'nombre_completo'>
 parcela:Pick<Parcela,'codigo_parcela'|'nombre_finca'|'area_intervenida_ha'>
 inicial?:Cut|null
 final?:Cut|null
 eslabon:Eslabon|null
}
const STATUS:Record<Estado,string>={borrador:'Borrador',observado:'Observada',validado:'Validada'}
const number=new Intl.NumberFormat('es-PA',{maximumFractionDigits:2})
const signed=new Intl.NumberFormat('es-PA',{maximumFractionDigits:2,signDisplay:'exceptZero'})
const months=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'] as const
const nonnegative=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0
const date=(value:string|undefined)=>{
 if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return 'Sin fecha'
 const d=new Date(value+'T00:00:00Z')
 if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==value)return 'Sin fecha'
 return d.getUTCDate()+' '+months[d.getUTCMonth()]+' '+d.getUTCFullYear()
}
const round=(value:number)=>Math.round(value*100)/100

function cutValues(cut:Cut|null|undefined,kind:Cut['tipo_evaluacion'],ha:number){
 if(!cut||cut.tipo_evaluacion!==kind)
  return { status:'Sin evaluación', fecha:'', values:[null,null,null,null] as const }
 const {estado_validacion:estado,fecha_levantamiento:fecha,cosecha_cereza_qq:qq,costo_monetario_total:costos,ingresos_ventas_total:ventas}=cut
 if(estado!=='validado')
  return { status:STATUS[estado]??'Sin validar',fecha:date(fecha),values:[null,null,null,null] as const }
 const productividad=nonnegative(qq)&&nonnegative(ha)&&ha>0?qq/ha:null
 return {status:STATUS[estado],fecha:date(fecha),values:[productividad,nonnegative(costos)?costos:null,nonnegative(ventas)?ventas:null,
  nonnegative(ventas)&&nonnegative(costos)?round(ventas-costos):null] as const}
}

export function farmReportValues({inicial,final,parcela}:Pick<FarmReportProps,'inicial'|'final'|'parcela'>){
 const baseline=cutValues(inicial,'inicial',parcela.area_intervenida_ha)
 const endline=cutValues(final,'final',parcela.area_intervenida_ha)
 const rows=[
  ['Productividad','qq/ha'],
  ['Costos registrados','B/.'],
  ['Ventas registradas','B/.'],
  ['Margen operativo','B/.'],
 ].map(([label,unit],i)=>{
  const a=baseline.values[i]??null,b=endline.values[i]??null
  return {label:label!,unit:unit!,baseline:a,endline:b,delta:a!==null&&b!==null?round(b-a):null}
 })
 const a=baseline.values[0],b=endline.values[0]
 const yieldPct=a!==null&&a>0&&b!==null?round((b-a)/a*100):null
 return {baseline,endline,rows,yieldPct}
}

function display(n:number|null,signedValue=false){
 return n===null?'—':(signedValue?signed:number).format(n)
}

export function FarmReportSheet(props:FarmReportProps){
 const {productor,parcela,eslabon}=props
 const {baseline,endline,rows,yieldPct}=farmReportValues(props)
 const finca=parcela.nombre_finca||'Finca sin nombre registrado'
 return <article className="report-sheet min-w-0 break-words text-slate-900" aria-label="Informe imprimible de finca">
  <header className="report-header border-b border-emerald-900/15 pb-3">
   <p className="report-eyebrow text-xs font-bold uppercase tracking-widest text-emerald-800">BioRobusta · ACARO OBC</p>
   <h2 className="report-title mt-1 text-2xl font-bold">Informe de finca</h2>
   <p className="report-subtitle mt-1 text-sm text-slate-600">Línea base y evaluación final</p>
  </header>
  <dl className="report-meta my-4 grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
   <div><dt className="report-label text-xs font-semibold text-slate-600">Finca</dt><dd className="font-semibold">{finca} · {parcela.codigo_parcela}</dd></div>
   <div><dt className="report-label text-xs font-semibold text-slate-600">Productor</dt><dd className="font-semibold">{productor.nombre_completo} · {productor.codigo_productor}</dd></div>
   <div><dt className="report-label text-xs font-semibold text-slate-600">Área intervenida</dt><dd>{nonnegative(parcela.area_intervenida_ha)&&parcela.area_intervenida_ha>0?number.format(parcela.area_intervenida_ha)+' ha':'Sin dato'}</dd></div>
   <div><dt className="report-label text-xs font-semibold text-slate-600">Eslabón actual</dt><dd>{eslabon?ESLABON_LABEL[eslabon]:'Sin clasificar'}</dd></div>
  </dl>
  <table className="report-table w-full table-fixed border-collapse text-sm tabular-nums">
   <caption className="text-left font-bold">Indicadores por corte</caption>
   <colgroup><col className="report-metric-width w-[31%]"/><col/><col/><col/></colgroup>
   <thead><tr className="border-b border-emerald-900/20 text-left align-top">
    <th scope="col" className="py-2 pe-1">Indicador</th>
    <th scope="col" className="p-1">Inicial<span className="report-cut block text-xs font-normal">{baseline.status}{baseline.fecha?<><br/>{baseline.fecha}</>:null}</span></th>
    <th scope="col" className="p-1">Final<span className="report-cut block text-xs font-normal">{endline.status}{endline.fecha?<><br/>{endline.fecha}</>:null}</span></th>
    <th scope="col" className="p-1">Variación<span className="report-cut block text-xs font-normal">Final − inicial</span></th>
   </tr></thead>
   <tbody>{rows.map(row=><tr className="border-b border-emerald-900/10" key={row.label}>
    <th className="py-2 pe-1 text-left font-semibold" scope="row">{row.label}<span className="report-unit block text-xs font-normal text-slate-600">{row.unit}</span></th>
    <td className="p-1">{display(row.baseline)}</td><td className="p-1">{display(row.endline)}</td>
    <td className="p-1">{display(row.delta,true)}</td>
   </tr>)}</tbody>
  </table>
  {yieldPct!==null&&<p className="report-yield my-3 rounded-lg bg-emerald-50 p-2 text-sm">Variación de productividad: <strong>{display(yieldPct,true)} %</strong></p>}
  <footer className="report-notes mt-4 text-xs text-slate-600">
   <p>— indica un dato faltante o un corte sin validar; 0 es un valor registrado. Solo se comparan indicadores disponibles en ambos cortes validados.</p>
   <p className="mt-1">Productividad: cosecha propia en cereza por hectárea intervenida. Margen operativo: ventas registradas menos costos registrados.</p>
  </footer>
 </article>
}

// Print the same React-rendered sheet in a blank, same-origin frame; none of the
// surrounding authenticated UI or stylesheets is copied. No HTML string contains record data.
const printCss=`
 @page{size:A4 portrait;margin:14mm}
 html{color:#173329;font:11pt/1.35 system-ui,sans-serif}
 body{margin:0}
 *{box-sizing:border-box}
 .report-sheet{overflow-wrap:anywhere;break-inside:avoid}
 .report-header{border-bottom:1px solid #80998a;padding-bottom:3mm}
 .report-eyebrow{font-size:9pt;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:#245542;margin:0}
 .report-title{font-size:23pt;line-height:1.12;margin:1.5mm 0}
 .report-subtitle{margin:0;color:#364e42}
 .report-meta{display:grid;grid-template-columns:1fr 1fr;gap:2.5mm 8mm;margin:4mm 0 5mm}
 .report-meta>*{min-width:0}
 .report-label,.report-cut,.report-unit{font-size:9pt;color:#364e42}
 .report-meta dd{font-weight:600;margin:0}
 .report-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:10.5pt;font-variant-numeric:tabular-nums}
 .report-metric-width{width:31%}
 .report-table caption{text-align:left;font-weight:700;font-size:13pt;margin-bottom:1.25mm}
 .report-table th,.report-table td{text-align:left;padding:2.3mm 1.5mm;vertical-align:top;border-bottom:1px solid #aabbb0}
 .report-table th:first-child{padding-left:0}
 .report-table thead th{border-bottom-color:#657f70}
 .report-table .report-cut,.report-table .report-unit{display:block;font-weight:400}
 .report-yield{margin:4mm 0 0;padding:2.5mm;border:1px solid #a4b8ac;border-radius:2mm}
 .report-notes{font-size:9pt;color:#364e42;margin-top:3.5mm}
 .report-notes p{margin:1mm 0 0}
`

function ReportDialog({props,onClose}:{props:FarmReportProps;onClose:()=>void}){
 const id=useId(),modal=useRef<HTMLDialogElement>(null),sheet=useRef<HTMLDivElement>(null),frame=useRef<HTMLIFrameElement|null>(null)
 const [error,setError]=useState('')
 useLayoutEffect(()=>{
  const dialog=modal.current
  if(dialog&&!dialog.open)dialog.showModal()
  return ()=>{frame.current?.remove();frame.current=null}
 },[])
 function print(trigger:HTMLButtonElement){
  setError('')
  frame.current?.remove()
  const target=document.createElement('iframe')
  target.title='Impresión del informe de finca'
  target.dataset.farmReportPrint='true'
  target.setAttribute('aria-hidden','true')
  target.tabIndex=-1
  Object.assign(target.style,{position:'fixed',width:'210mm',height:'297mm',border:'0',left:'-10000px',top:'0',pointerEvents:'none'})
  modal.current?.append(target)
  frame.current=target
  try{
   const doc=target.contentDocument,win=target.contentWindow,report=sheet.current?.firstElementChild
   if(!doc||!win||!report)throw Error('No hay una vista de impresión.')
   doc.documentElement.lang='es-PA'
   const style=doc.createElement('style')
   style.textContent=printCss
   doc.head.replaceChildren(style)
   doc.title='BioRobusta · Informe de finca '+props.parcela.codigo_parcela
   doc.body.replaceChildren(doc.importNode(report,true))
   win.addEventListener('afterprint',()=>trigger.focus(),{once:true})
   win.focus()
   win.print()
  }catch{
   target.remove();frame.current=null
   setError('No se pudo abrir la impresión. Revisa si tu navegador la permite y vuelve a intentar.')
  }finally{trigger.focus()}
 }
 return createPortal(<dialog ref={modal} aria-labelledby={id} onClose={event=>{event.stopPropagation();onClose()}}
  onCancel={event=>event.stopPropagation()}
  className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] w-[min(46rem,calc(100%-1rem))] max-w-none overflow-auto rounded-2xl border border-emerald-900/20 bg-white p-4 text-slate-900 shadow-2xl backdrop:bg-slate-950/55 sm:p-6">
  <header className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
   <div><h2 id={id} className="text-xl font-bold">Vista previa del informe</h2><p className="text-sm text-slate-600">Selecciona «Guardar como PDF» en el diálogo de impresión.</p></div>
   <button autoFocus type="button" className="secondary" aria-label="Cerrar vista previa del informe" onClick={()=>modal.current?.close()}><X size={18} aria-hidden="true"/></button>
  </header>
  <div ref={sheet}><FarmReportSheet {...props}/></div>
  {error&&<p className="mt-3 text-sm font-semibold text-red-800" role="alert">{error}</p>}
  <div className="mt-4 border-t border-slate-200 pt-3">
   <button type="button" className="button" onClick={event=>print(event.currentTarget)}><Printer size={17} aria-hidden="true"/> Imprimir / guardar PDF</button>
  </div>
 </dialog>,document.body)
}

export function FarmReportButton(props:FarmReportProps){
 const [open,setOpen]=useState(false)
 return <>
  <button type="button" className="secondary" onClick={()=>setOpen(true)}><FileText size={17} aria-hidden="true"/> Ver informe de finca</button>
  {open&&<ReportDialog props={props} onClose={()=>setOpen(false)}/>}
 </>
}
