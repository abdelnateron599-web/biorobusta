import {campoMoney,harvestLabor,harvestTransport} from '../fieldCosts'
import {displayNumber,money,type Answer} from '../surveyV2'
import type {Evaluacion} from '../types'
import {Field} from './SurveyControls'

type Props={
 evaluation:Evaluacion
 answers:Record<string,Answer>
 check:(key:string)=>{field:string;error?:string}
 setAnswers:(patch:Record<string,Answer>)=>void
 setCost:(key:string, n:number|null)=>void
}
const labelMoney=(n:number|null)=>n===null?'Pendiente de calcular':'B/. '+displayNumber(n)

export function FieldCostCapture({evaluation:e,answers:a,check,setAnswers,setCost}:Props){
 const numeric=(k:string,label:string,integer=false,hint?:string)=><Field {...check(k)} label={label} kind="number" integer={integer} min={0} max={999999999} hint={hint} val={a[k]??null} onChange={val=>setAnswers({[k]:val})}/>
 const regular=campoMoney(e.mo_normal_contratada,a.jornales_regular_dias_persona,a.jornales_regular_tarifa)
 const labor=harvestLabor(a,e.mo_cosecha_contratada),transport=harvestTransport(a),mode=a.jornales_cosecha_modalidad
 const directCost=(key:string,label:string,total:number|null)=><div className="self-end space-y-2">
  <Field {...check(key)} label={label} kind="number" min={0} val={e.costos_desglose?.[key]??null} onChange={n=>setCost(key,n as number|null)}/>
  {total!==null&&total!==(e.costos_desglose?.[key]??null)&&<button type="button" className="secondary" onClick={()=>setCost(key,total)}>Usar {labelMoney(total)} como total del rubro</button>}
 </div>
 return <>
  <p className="sm:col-span-2 text-sm text-slate-700">Usa el mismo período de esta evaluación. Registra los pagos una sola vez en el desglose de costos.</p>
  {numeric('jornales_regular_dias_persona','Días trabajados por jornalero en labores regulares',false,'Si trabajaron cantidades distintas de días, anota el promedio por persona.')}
  {numeric('jornales_regular_tarifa','Pago por jornalero por día en labores regulares (B/.)')}
  <p className="self-end text-sm">Total calculado de jornales regulares: <strong>{labelMoney(regular)}</strong></p>
  {directCost('mo_pagada','Total de mano de obra pagada fuera de cosecha (B/.)',regular)}
  <Field {...check('jornales_cosecha_modalidad')} label="¿Cómo paga a los jornaleros de cosecha?" kind="select" val={mode??null} opts={[[ 'dia','Por día'],['lata','Por lata recolectada'],['mixto','Por día y por lata']]} onChange={q=>setAnswers({jornales_cosecha_modalidad:q,...(q!=='mixto'?{jornales_cosecha_personas_dia:null}:{}),...(q!=='dia'&&q!=='mixto'?{jornales_cosecha_dias_persona:null,jornales_cosecha_tarifa_dia:null}:{}),...(q!=='lata'&&q!=='mixto'?{jornales_cosecha_latas:null,jornales_cosecha_tarifa_lata:null}:{})})}/>
  {mode==='mixto'&&numeric('jornales_cosecha_personas_dia','Jornaleros de cosecha que reciben pago por día',true)}
  {(mode==='dia'||mode==='mixto')&&<>
    {numeric('jornales_cosecha_dias_persona','Días trabajados por jornalero de cosecha',false,'Si trabajaron cantidades distintas de días, anota el promedio por persona.')}
    {numeric('jornales_cosecha_tarifa_dia','Pago por jornalero por día en cosecha (B/.)')}
  </>}
  {(mode==='lata'||mode==='mixto')&&<>
    {numeric('jornales_cosecha_latas','Total de latas recolectadas que se pagaron por lata')}
    {numeric('jornales_cosecha_tarifa_lata','Pago por lata recolectada (B/.)')}
  </>}
  {mode==='mixto'&&<p className="sm:col-span-2 text-sm">Por día: <strong>{labelMoney(labor.day)}</strong> · Por lata: <strong>{labelMoney(labor.lata)}</strong>. Registra pagos distintos, no el mismo pago dos veces.</p>}
  {mode&&<p className="self-end text-sm">Total calculado de jornales de cosecha: <strong>{labelMoney(labor.total)}</strong></p>}
  {directCost('cosecha','Costo total de cosecha (B/.; incluye sus jornales)',labor.total)}
  <h4 className="sm:col-span-2 mt-2 font-semibold">Transporte de la cosecha</h4>
  {numeric('transporte_cosecha_km','Distancia total recorrida para transportar la cosecha (km)',false,'Si hubo varios viajes, suma los kilómetros de los traslados que cubre el monto de abajo.')}
  {numeric('transporte_cosecha_costo','Costo total de esos traslados (B/.)',false,'Si hizo el traslado sin costo, escribe 0. Si no hubo traslado, deja ambos campos vacíos.')}
  <p className="sm:col-span-2 text-sm" aria-live="polite">Costo por kilómetro: <strong>{transport.rate===null?'Sin dato':'B/. '+displayNumber(Math.round(transport.rate*100)/100)+'/km'}</strong></p>
  {(a.qq_transporte!=null||a.tarifa_transporte!=null)&&<p className="sm:col-span-2 text-xs text-slate-600">Se conserva el registro anterior por quintal{typeof a.qq_transporte==='number'&&typeof a.tarifa_transporte==='number'?' (B/. '+displayNumber(money(a.qq_transporte,a.tarifa_transporte))+')':''}. Si completas la distancia y el costo, el nuevo detalle reemplaza el cálculo por quintal sin sumarlo. Confirma el cambio en Conciliación de costos si corresponde.</p>}
 </>
}
