import {ubicacionDeProductor} from '../territorioManual'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, ClipboardList, Coffee, Droplets, Handshake, Leaf, ListTodo, Plus, Search, ShieldCheck, SlidersHorizontal, Sprout, TrendingUp, Truck, Wallet, Wheat, X } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db } from '../supabaseClient'
import {FarmReportButton} from './FarmReport'
import { routes,routeLabel,stageTotal } from '../surveyV2'
import {quintalesALibras} from '../validation'
import type { DatosProyecto, Equivalencia, Eslabon, Evaluacion, Parcela, TipoEvaluacion } from '../types'
import './dashboard-flow.css'

type Vista = TipoEvaluacion | 'comparativo'
type Estado = 'borrador' | 'observado' | 'validado'
type Props = {
  datos: DatosProyecto
  onEdit: (parcela: Parcela, tipo: TipoEvaluacion) => void
  onPromote: (parcela: Parcela, eslabon: Eslabon) => void
  onNew?: () => void
  onFollowup?: () => void
}

const ESCALONES: { id: Eslabon; nombre: string; detalle: string; tone: string }[] = [
  { id: '1_produccion_primaria', nombre: 'Producción primaria', detalle: 'Café cereza', tone: 'verde' },
  { id: '2_postcosecha_beneficio', nombre: 'Postcosecha y beneficio', detalle: 'Café pergamino', tone: 'azul' },
  { id: '3_transformacion_tostado', nombre: 'Transformación', detalle: 'Trillado y tostado', tone: 'oro' },
  { id: '4_comercializacion_agregacion', nombre: 'Comercialización', detalle: 'Venta directa y marca', tone: 'ciruela' },
]
const ESTADOS: Record<Estado, string> = { borrador: 'Borrador', observado: 'Observado', validado: 'Validado' }
const number = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat('es-PA', { dateStyle: 'medium', timeZone: 'UTC' })
const show = (n: number | null | undefined, unit = '') => typeof n === 'number' && Number.isFinite(n) ? number.format(n) + unit : '—'
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const avg = (values: (number | null | undefined)[]) => {
  const list = values.filter(finite)
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null
}
const knownSum = (values: (number | null | undefined)[]) => {
  const list = values.filter(finite)
  return list.length ? list.reduce((a, b) => a + b, 0) : null
}
type TransportInput = Pick<Evaluacion, 'encuesta_v2'>
function transportEntry(e?: TransportInput) {
  const answers = e?.encuesta_v2?.answers
  const km = answers?.transporte_cosecha_km
  const cost = answers?.transporte_cosecha_costo
  return finite(km) && km > 0 && finite(cost) && cost >= 0 ? { km, cost } : null
}
export function harvestTransportMetric(records: TransportInput[]) {
  const { km, cost, eligible } = records.reduce((acc, record) => {
    const entry = transportEntry(record)
    return entry ? { km: acc.km + entry.km, cost: acc.cost + entry.cost, eligible: acc.eligible + 1 } : acc
  }, { km: 0, cost: 0, eligible: 0 })
  const rate = km > 0 ? cost / km : null
  return { rate: finite(rate) ? rate : null, eligible, total: records.length }
}
const ratio = (values: (boolean | null | undefined)[]) => {
  const known = values.filter((value): value is boolean => typeof value === 'boolean')
  return known.length ? known.filter(Boolean).length / known.length * 100 : null
}
export function operationalCoverage(records:Pick<Evaluacion,'encuesta_v2'|'acceso_credito'|'asistencia_tecnica_12m'>[]){
  const count=(values:(boolean|null|undefined)[])=>{
    const known=values.filter((value):value is boolean=>typeof value==='boolean')
    return {yes:known.filter(Boolean).length,answered:known.length,total:values.length}
  }
  return {
    water:count(records.map(e=>{
      const value=e.encuesta_v2?.answers.disponibilidad_agua
      return value==='falta_en_algun_momento'?true:value==='todo_el_anio'?false:null
    })),
    credit:count(records.map(e=>e.acceso_credito)),
    assistance:count(records.map(e=>e.asistencia_tecnica_12m)),
  }
}
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim()
const units = (coffee: number | null | undefined, area: number | null | undefined) => finite(coffee) && finite(area) && area > 0 ? coffee / area : null
const margin = (e?: Evaluacion) => finite(e?.ingresos_ventas_total) && finite(e?.costo_monetario_total) ? e.ingresos_ventas_total - e.costo_monetario_total : null
const csvDate = (iso?: string | null) => iso && Number.isFinite(Date.parse(iso)) ? date.format(new Date(iso)) : 'Sin fecha'
const nameOf = (id?: Eslabon | null) => ESCALONES.find(row => row.id === id)?.nombre ?? 'Sin clasificar'
const handoff = (e?: Evaluacion) => e?.traba_subir_eslabon || e?.estado_intervencion || ''
const districtKey = (district: string, community: string) => JSON.stringify([district, community])

function useRows(datos: DatosProyecto) {
  return useMemo(() => {
    const territorios = new Map(datos.territorios.map(t => [t.id, t]))
    const productores = new Map(datos.productores.map(p => [p.id, p]))
    const evals = new Map(datos.evaluaciones.map(e => [e.parcela_id + ':' + e.tipo_evaluacion, e]))
    const bitacora = new Map<string, typeof datos.bitacora>()
    for (const change of datos.bitacora) {
      const changes = bitacora.get(change.parcela_id)
      if (changes) changes.push(change)
      else bitacora.set(change.parcela_id, [change])
    }
    for (const changes of bitacora.values()) changes.sort((a, b) => b.fecha_cambio.localeCompare(a.fecha_cambio) || b.id.localeCompare(a.id))
    return datos.parcelas.flatMap(parcela => {
      const productor = productores.get(parcela.productor_id)
      if (!productor) return []
      const territorio = ubicacionDeProductor(productor,territorios)
      const inicial = evals.get(parcela.id + ':inicial')
      const final = evals.get(parcela.id + ':final')
      const history = bitacora.get(parcela.id) ?? []
      const last = history[0]
      const lastValidated = [inicial, final].filter((e): e is Evaluacion => e?.estado_validacion === 'validado' && Boolean(e.eslabon_actual))
        .sort((a, b) => (b.fecha_levantamiento ?? '').localeCompare(a.fecha_levantamiento ?? ''))[0]
      const eslabon = last?.eslabon_nuevo ?? parcela.eslabon_actual ?? lastValidated?.eslabon_actual ?? null
      return [{ parcela, productor, territorio, inicial, final, eslabon, history }]
    }).sort((a, b) => a.productor.nombre_completo.localeCompare(b.productor.nombre_completo, 'es-PA'))
  }, [datos])
}
type Row = ReturnType<typeof useRows>[number]

function stats(rows: Row[], mode: Vista) {
  const forMode = (r: Row) => mode === 'inicial' ? r.inicial : r.final
  const valid = (e?: Evaluacion): e is Evaluacion => e?.estado_validacion === 'validado'
  const pairs = rows.filter(row => valid(row.inicial) && valid(row.final))
  const selected = (mode === 'comparativo' ? pairs : rows).flatMap(row => {
    const e = forMode(row)
    return valid(e) ? [{ e, area: row.parcela.area_intervenida_ha }] : []
  })
  const pairYields = pairs.flatMap(row => {
    const start = units(row.inicial?.cosecha_cereza_qq, row.parcela.area_intervenida_ha)
    const end = units(row.final?.cosecha_cereza_qq, row.parcela.area_intervenida_ha)
    return finite(start) && finite(end) ? [{ start, end }] : []
  })
  const initialAverage = avg(pairYields.map(p => p.start))
  const finalAverage = avg(pairYields.map(p => p.end))
  const delta = finite(initialAverage) && initialAverage > 0 && finite(finalAverage)
    ? (finalAverage - initialAverage) / initialAverage * 100 : null
  const initialFormal = (e: Evaluacion) => {
    const statuses=[e.registro_mida,e.encuesta_v2?.answers.registro_agroindustrias,e.encuesta_v2?.answers.registro_marca]
    return statuses.includes('si') ? true : statuses.some(x=>x==='no'||x==='en_tramite') ? false : undefined
  }
  return {
    area: selected.reduce((sum, row) => sum + (row.area ?? 0), 0),
    productivity: mode === 'comparativo' ? finalAverage : avg(selected.map(r => units(r.e.cosecha_cereza_qq, r.area))),
    initialAverage, delta, pairedCount: pairYields.length,
    margin: avg(selected.map(r => units(margin(r.e), r.area))),
    transport: harvestTransportMetric(selected.map(r => r.e)),
    epp: ratio(selected.map(r => r.e.usa_epp)), formal: ratio(selected.map(r => initialFormal(r.e))),
    paired: pairs.length, selected: selected.length, records: selected.map(row => row.e),
  }
}

const DESTINOS = [
  { key: 'venta', name: 'Venta en cereza', color: '#426f50', field: 'destino_venta_cereza_qq' },
  { key: 'proceso', name: 'Procesamiento', color: '#4f8078', field: 'destino_procesamiento_qq' },
  { key: 'hogar', name: 'Autoconsumo', color: '#b98035', field: 'destino_consumo_hogar_qq' },
  { key: 'otros', name: 'Semilla y otros', color: '#8e79a9', field: 'destino_semilla_otros_qq' },
  { key: 'perdidas', name: 'Pérdidas', color: '#a95747', field: 'destino_perdidas_qq' },
] as const
const rank = (values: (string | null | undefined)[]) => {
  const count = new Map<string, { label: string; total: number }>()
  for (const value of values) {
    const label = value?.trim()
    if (!label) continue
    const key = normalize(label)
    const match = count.get(key)
    count.set(key, { label: match?.label ?? label, total: (match?.total ?? 0) + 1 })
  }
  return [...count.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'es')).slice(0, 6)
}

function ChartPanel({ rows, mode }: { rows: Row[]; mode: Vista }) {
  const metrics = stats(rows, mode)
  const sets: Array<{ name: string } & Partial<Record<(typeof DESTINOS)[number]['key'], number | null>>> = (mode === 'comparativo'
    ? [{ name: 'Inicial', data: rows.filter(r => r.final?.estado_validacion === 'validado' && r.inicial?.estado_validacion === 'validado').map(r => r.inicial!).filter(Boolean) },
      { name: 'Final', data: metrics.records }]
    : [{ name: mode === 'inicial' ? 'Inicial' : 'Final', data: metrics.records }])
    .map(s => ({
      name: s.name,
      ...Object.fromEntries(DESTINOS.map(item => [item.key, knownSum(s.data.map(e => e[item.field]))])),
    }))
  const distribution = sets.some(row => DESTINOS.some(item => finite(row[item.key])))
  const needs = rank(metrics.records.flatMap(r => {
    const list = r.capacitaciones_requeridas ?? []
    return [...new Map(list.map(label => [normalize(label), label])).values()]
  }))
  const barriers = rank(metrics.records.map(r => r.traba_subir_eslabon))
  return <div className="matrix-flow__surface matrix-flow__analysis">
    <section className="matrix-flow__distribution">
      <h3>Distribución de cosecha</h3><p className="matrix-flow__muted">Cosecha propia en cereza (qq)</p>
      {!distribution ? <p className="mt-4 text-sm text-slate-600">No hay volúmenes distribuidos en este corte.</p> :
        <>
          <div className="matrix-flow__chart" aria-hidden="true"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={sets} layout="vertical" margin={{ left: 6, right: 9 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" width={42} dataKey="name" tick={{ fontSize: 11 }} />
              <Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
              {DESTINOS.map(item => <Bar key={item.key} dataKey={item.key} name={item.name} fill={item.color} stackId="destinos" />)}
            </BarChart>
          </ResponsiveContainer></div>
          <details className="matrix-flow__exact"><summary>Ver valores exactos</summary>
            {sets.map(row => <p key={String(row.name)}>{String(row.name)}: {DESTINOS.map(item => item.name + ' ' + show(row[item.key], ' qq')).join(' · ')}</p>)}
          </details>
        </>}
    </section>
    <div className="matrix-flow__rankings">
      <Ranking title="Principales trabas" data={barriers} />
      <Ranking title="Capacitaciones solicitadas" data={needs} />
    </div>
  </div>
}

function Ranking({ title, data }: { title: string; data: { label: string; total: number }[] }) {
  return <section className="matrix-flow__ranking">
    <h3>{title}</h3>
    {!data.length ? <p className="mt-4 text-sm text-slate-600">No hay respuestas validadas para este corte.</p> :
      <ol className="matrix-flow__ranking-list">{data.map(row => <li key={row.label}>
        <div className="flex items-start justify-between gap-2 text-sm"><span>{row.label}</span><strong>{number.format(row.total)}</strong></div>
        <progress className="h-1.5 w-full accent-emerald-800" aria-label={row.label} value={row.total} max={data[0]?.total || 1} />
      </li>)}</ol>}
  </section>
}

function Status({ estado }: { estado?: Estado }) {
  const tone = estado === 'validado' ? 'status-pill--valid' : estado === 'observado' ? 'status-pill--observed' : 'status-pill--neutral'
  return <span className={`status-pill inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{estado ? ESTADOS[estado] : 'Sin evaluación'}</span>
}

function FieldRow({ row, evaluation, onClick }: { row: Row; evaluation?: Evaluacion; onClick: () => void }) {
  const identity=[row.productor.codigo_productor,row.territorio?.comunidad||'Comunidad sin asignar'].filter(Boolean).join(' · ')
  return <li className="matrix-flow__person">
    <button type="button" onClick={onClick} className="matrix-flow__person-link" aria-label={'Abrir expediente de '+row.productor.nombre_completo+' · '+row.parcela.codigo_parcela}>
      <span className="matrix-flow__person-main">
        <strong>{row.productor.nombre_completo}</strong>
        <small>{identity}</small>
        {handoff(evaluation)&&<small className="matrix-flow__person-note">{handoff(evaluation)}</small>}
      </span>
      <span className="matrix-flow__person-numbers">
        <Status estado={evaluation?.estado_validacion}/>
        <small>{show(units(evaluation?.cosecha_cereza_qq,row.parcela.area_intervenida_ha),' qq/ha')}</small>
      </span>
      <ChevronRight size={17} className="matrix-flow__person-chevron" aria-hidden="true"/>
    </button>
  </li>
}

function MetricRow({icon,label,detail,value,tone='verde'}:{icon:ReactNode;label:string;detail:string;value:ReactNode;tone?:string}){
 return <div className="matrix-flow__metric-row" data-tone={tone}>
  <dt><span className="matrix-flow__glyph" aria-hidden="true">{icon}</span><span><strong>{label}</strong><small>{detail}</small></span></dt>
  <dd>{value}</dd>
 </div>
}

function EvidenceButton({path,bucket='biorural-evidencias'}:{path:string;bucket?:string}){
 const [url,setUrl]=useState(''),[err,setErr]=useState('')
 const [loading,setLoading]=useState(false)
 async function load(){
  setLoading(true);setErr('')
  try{const res=await db().storage.from(bucket).createSignedUrl(path,90);if(res.error)throw res.error;setUrl(res.data.signedUrl)}
  catch{setErr('No se pudo abrir la evidencia sin conexión o sin permiso.')}
  finally{setLoading(false)}
 }
 return <div className="mt-2">{!url?<button type="button" disabled={loading} className="secondary" onClick={()=>void load()}>Ver foto privada</button>:<img src={url} alt="Fotografía privada del registro" referrerPolicy="no-referrer" className="max-h-56 rounded-lg" onError={()=>{setUrl('');setErr('El enlace caducó. Vuelve a abrir la foto.')}}/>}{err&&<p role="alert" className="text-red-800">{err}</p>}</div>
}
function AuditHistory({evaluacion}:{evaluacion:string}){
 const [events,setEvents]=useState<{revision:number;estado_validacion:Estado;registrado_en:string;actualizado_por:string}[]|null>(null)
 const [error,setError]=useState('')
 async function load(){
  setError('')
  try{const r=await db().from('auditoria_evaluaciones').select('revision,estado_validacion,registrado_en,actualizado_por').eq('evaluacion_id',evaluacion).order('revision',{ascending:false}).limit(25);if(r.error)throw r.error;setEvents(r.data)}
  catch{setError('No se pudo consultar la auditoría.')}
 }
 return <div className="mt-2">{events===null?<button type="button" className="secondary" onClick={()=>void load()}>Consultar auditoría</button>:<ol className="text-xs text-slate-600">{events.map(event=><li className="break-all" key={event.revision}>Rev. {event.revision} · {ESTADOS[event.estado_validacion]} · {csvDate(event.registrado_en)} · {event.actualizado_por}</li>)}</ol>}{error&&<p role="alert" className="text-red-800">{error}</p>}</div>
}
function Detail({ row, equivalencias, onClose, onEdit, onPromote }: { row: Row; equivalencias:Equivalencia[]; onClose: () => void; onEdit: Props['onEdit']; onPromote: Props['onPromote'] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [next, setNext] = useState<Eslabon | ''>('')
  const current = ESCALONES.findIndex(stage => row.eslabon === stage.id)
  useEffect(() => { dialog.current?.showModal() }, [])
  const panel = (tipo: TipoEvaluacion) => {
    const e = row[tipo]
    const rows: [string, string][] = [
      ['Fecha', csvDate(e?.fecha_levantamiento)],
      ['Productividad', show(units(e?.cosecha_cereza_qq, row.parcela.area_intervenida_ha), ' qq/ha')],
      ['Ingreso', finite(e?.ingresos_ventas_total) ? 'B/. ' + show(e.ingresos_ventas_total) : '—'],
      ['Costos', finite(e?.costo_monetario_total) ? 'B/. ' + show(e.costo_monetario_total) : '—'],
      ['Margen', margin(e) !== null ? 'B/. ' + show(margin(e)) : '—'],
      ['Consumo del hogar (cereza)', show(quintalesALibras(e?.destino_consumo_hogar_qq ?? null), ' lb')],
      ['Uso de EPP', e?.usa_epp === true ? 'Sí' : e?.usa_epp === false ? 'No' : '—'],
      ['SIGAP / MIDA', e?.registro_mida === 'si' ? 'Sí' : e?.registro_mida === 'no' ? 'No' : e?.registro_mida === 'en_tramite' ? 'En trámite' : '—'],
      ['Eslabón en la visita', nameOf(e?.eslabon_actual)],
    ]
    const transport = transportEntry(e)
    if (transport) rows.splice(6, 0, ['Transporte de cosecha', show(transport.km, ' km') + ' · B/. ' + show(transport.cost)])
    const label = tipo === 'inicial' ? 'Evaluación inicial' : 'Evaluación final'
    return <article className="matrix-flow-drawer__cut">
      <h4 className="mb-2 font-semibold">{label}</h4><Status estado={e?.estado_validacion} />
      {e ? <dl className="my-3 space-y-1">{rows.map(([key, value]) => <div key={key} className="flex justify-between gap-3 text-sm"><dt className="text-slate-600">{key}</dt><dd className="text-right font-medium">{value}</dd></div>)}</dl> : <p className="my-4 text-sm text-slate-600">Todavía no se ha levantado.</p>}
       {e?.encuesta_v2?.lots.length ? <div className="mb-3 grid gap-2 text-sm">
       {routes.map(route=>{const detail=e.encuesta_v2!;const count=detail.lots.filter(l=>l.route===route).length;if(!count)return null;const dry=stageTotal(detail,route,'secado',equivalencias);const gold=stageTotal(detail,route,'pilado',equivalencias);const roasted=stageTotal(detail,route,'tostado',equivalencias);return <p key={route}><strong>{routeLabel[route]} ({count})</strong><br/>Secado: {show(dry.total,' qq')}{dry.partial?' (parcial)':''} · Oro: {show(gold.total,' qq')}{gold.partial?' (parcial)':''} · Tostado: {show(roasted.total,' qq')}{roasted.partial?' (parcial)':''}</p>})}
       </div>:null}
      {typeof e?.encuesta_v2?.answers.observaciones==='string'&&e.encuesta_v2.answers.observaciones&&<p className="my-2 text-sm"><strong>Observaciones:</strong> {e.encuesta_v2.answers.observaciones}</p>}
      {e?.foto_registro&&<EvidenceButton path={e.foto_registro} bucket="biorural-registros"/>}
      {e?.nota_auditoria && <p className="matrix-flow-drawer__note text-sm"><strong>Nota de auditoría:</strong> {e.nota_auditoria}</p>}
      <button type="button" className="secondary" onClick={() => { onClose(); onEdit(row.parcela, tipo) }}>{e ? 'Editar' : 'Levantar'} {label.toLocaleLowerCase('es')}</button>
    </article>
  }
  return <dialog ref={dialog} onClose={onClose} aria-labelledby="expediente-title" className="dark-glass producer-drawer matrix-flow-drawer m-0 ml-auto h-dvh max-h-none w-full max-w-3xl rounded-none p-0 shadow-2xl">
    <div className="p-5 sm:p-8">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div><p className="text-xs font-bold tracking-widest text-emerald-800">{row.productor.codigo_productor} · {row.parcela.codigo_parcela}</p>
          <h3 id="expediente-title" className="mt-1 text-2xl font-bold">{row.productor.nombre_completo}</h3>
          <p className="text-sm text-slate-600">{[row.parcela.nombre_finca, row.territorio?.distrito, row.territorio?.comunidad].filter(Boolean).join(' · ')}</p>
        </div>
        <button type="button" aria-label="Cerrar expediente" className="secondary" onClick={() => dialog.current?.close()}><X size={19} /></button>
      </header>
      <div className="mb-4"><FarmReportButton productor={row.productor} parcela={row.parcela} inicial={row.inicial} final={row.final} eslabon={row.eslabon}/></div>
      <div className="matrix-flow-drawer__cuts">{panel('inicial')}{panel('final')}</div><div className="my-3 grid gap-3 sm:grid-cols-2">{row.inicial&&<AuditHistory evaluacion={row.inicial.id}/>} {row.final&&<AuditHistory evaluacion={row.final.id}/>}</div>
      <section className="matrix-flow-drawer__history">
        <h4 className="font-semibold">Seguimiento continuo</h4>
        <p className="mt-1 text-sm">Eslabón actual: <strong>{nameOf(row.eslabon)}</strong></p>
        {row.history.length > 0 && <details className="mt-3 text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold">Historial de cambios ({row.history.length})</summary>
          <ol className="mt-2 grid gap-2">
            {row.history.map(change => <li key={change.id} className="matrix-flow-drawer__event">
              <p className="font-medium">{nameOf(change.eslabon_anterior)} → {nameOf(change.eslabon_nuevo)}</p>
              <p className="text-xs text-slate-600">{csvDate(change.fecha_cambio)}{change.evidencia_url ? ' · Evidencia adjunta' : ''}</p>
              {change.observacion && <p className="mt-1">{change.observacion}</p>}{change.evidencia_url&&<EvidenceButton path={change.evidencia_url}/>}
            </li>)}
          </ol>
        </details>}
        {current < ESCALONES.length - 1 && <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="grid flex-1 gap-1 text-sm font-semibold">Nuevo eslabón
            <select className="input" value={next} onChange={event => setNext(event.target.value as Eslabon | '')}>
              <option value="">Selecciona un eslabón</option>
              {ESCALONES.slice(current + 1).map(stage => <option value={stage.id} key={stage.id}>{stage.nombre}</option>)}
            </select>
          </label>
          <button type="button" className="button" disabled={!next} onClick={() => { if (next) { onClose(); onPromote(row.parcela, next) } }}>Registrar avance <ArrowRight size={15} /></button>
        </div>}
      </section>
    </div>
  </dialog>
}

export function ExpedienteDrawer({datos,parcelaId,onClose,onEdit,onPromote}:Pick<Props,'datos'|'onEdit'|'onPromote'>&{parcelaId:string;onClose:()=>void}){
 const rows=useRows(datos)
 const row=rows.find(x=>x.parcela.id===parcelaId)
 if(!row)return null
 return <Detail key={row.parcela.id} row={row} equivalencias={datos.equivalencias} onClose={onClose} onEdit={onEdit} onPromote={onPromote}/>
}

export function Dashboard({ datos, onEdit, onPromote, onNew, onFollowup }: Props) {
  const [mode, setMode] = useState<Vista>('inicial')
  const [query, setQuery] = useState('')
  const [district, setDistrict] = useState('')
  const [community, setCommunity] = useState('')
  const [stage, setStage] = useState('')
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const master = useRows(datos)
  const districts = [...new Set(master.map(r => r.territorio?.distrito ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  const communities = [...new Map(master.filter(r => !district || r.territorio?.distrito === district).flatMap(r => r.territorio?.comunidad
    ? [[districtKey(r.territorio.distrito, r.territorio.comunidad), { district: r.territorio.distrito, label: r.territorio.comunidad }] as const] : [])).entries()]
    .sort((a, b) => a[1].label.localeCompare(b[1].label, 'es'))
  const search = normalize(query)
  const filtered = master.filter(row => (!search || normalize([row.productor.codigo_productor, row.productor.nombre_completo].join(' ')).includes(search))
    && (!district || row.territorio?.distrito === district)
    && (!community || (row.territorio && districtKey(row.territorio.distrito, row.territorio.comunidad) === community))
    && (!stage || row.eslabon === stage || (stage === 'sin' && !row.eslabon)))
  const choice = (row: Row) => mode === 'inicial' ? row.inicial : row.final
  const shown = filtered.filter(row => !status || (mode === 'comparativo'
    ? [row.inicial, row.final].some(e => e?.estado_validacion === status)
    : choice(row)?.estado_validacion === status))
  const metrics = stats(shown, mode)
  const hasScope = Boolean(search || district || community || stage)
  const goal = hasScope || !finite(datos.meta) || datos.meta < 1
    ? filtered.reduce((sum, row) => sum + (row.parcela.area_intervenida_ha ?? 0), 0) : datos.meta
  const active = master.find(row => row.parcela.id === open)
  const unclassified = shown.filter(row => !row.eslabon)
  const filtersActive=Boolean(query||district||community||stage||status)
  const visibleCount=(n:number)=>n===1?'1 finca':number.format(n)+' fincas'
  const producerCount=new Set(shown.map(row=>row.productor.id)).size
  const resources=operationalCoverage(metrics.records)
  return <div className="matrix-flow">
    <header className="matrix-flow__masthead">
      <div>
        <p className="eyebrow">PROYECTO BIOROBUSTA · ACARO OBC</p>
        <h1>Matriz de seguimiento</h1>
        <p>Línea base y avance del proyecto BioRobusta.</p>
      </div>
      {onNew&&<button className="button" type="button" onClick={onNew}><Plus size={18} aria-hidden="true"/> Nuevo productor</button>}
    </header>
    <div className="matrix-flow__controls">
      <div className="matrix-flow__controls-top">
        <div className="matrix-flow__segments" role="group" aria-label="Periodo del tablero">
          {([['inicial','Evaluación inicial'],['final','Evaluación final'],['comparativo','Comparativo']] as const).map(([id,label])=>
           <button key={id} type="button" aria-pressed={id===mode} onClick={()=>setMode(id)}>{label}</button>)}
        </div>
        <span className="matrix-flow__count" aria-live="polite">{visibleCount(shown.length)} · {number.format(producerCount)} {producerCount===1?'productor':'productores'}{filtersActive?' en este filtro':''}</span>
      </div>
      <div className="matrix-flow__tools">
        <label className="matrix-flow__search"><Search size={17} aria-hidden="true"/><span className="sr-only">Buscar productor</span><input className="input" type="search" placeholder="Nombre o código de productor" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        {filtersActive&&<button className="matrix-flow__plain-action" type="button" onClick={()=>{setQuery('');setDistrict('');setCommunity('');setStage('');setStatus('')}}>Limpiar filtros</button>}
      </div>
      <details className="matrix-flow__filters">
        <summary><SlidersHorizontal size={16} aria-hidden="true"/> Más filtros <ChevronDown size={16} aria-hidden="true" className="matrix-flow__disclosure"/></summary>
        <div className="matrix-flow__filter-options">
          <label>Distrito<select className="input" value={district} onChange={e=>{setDistrict(e.target.value);setCommunity('')}}><option value="">Todos</option>{districts.map(d=><option key={d}>{d}</option>)}</select></label>
          <label>Comunidad<select className="input" value={community} onChange={e=>setCommunity(e.target.value)}><option value="">Todas</option>{communities.map(([key,item])=><option key={key} value={key}>{item.label}{!district?' · '+item.district:''}</option>)}</select></label>
          <label>Eslabón<select className="input" value={stage} onChange={e=>setStage(e.target.value)}><option value="">Todos</option><option value="sin">Sin clasificar</option>{ESCALONES.map(item=><option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
          <label>Validación<select className="input" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos</option>{Object.entries(ESTADOS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        </div>
      </details>
    </div>
    <section aria-labelledby="overview-heading">
      <div className="matrix-flow__section-top">
        <div className="matrix-flow__heading"><p className="eyebrow">RESUMEN DEL CORTE</p><h2 id="overview-heading">Indicadores del proyecto</h2></div>
        {onFollowup&&<button type="button" className="matrix-flow__plain-action" onClick={onFollowup}><ListTodo size={17} aria-hidden="true"/> Ver eslabones y alertas <ArrowRight size={15} aria-hidden="true"/></button>}
      </div>
      <p className="matrix-flow__muted">Ejecución: 18 meses · Horizonte de seguimiento: 24 meses</p>
      <p className="matrix-flow__pointnote">{mode==='comparativo'?'Comparación sobre parcelas con ambos cortes validados. Margen, transporte, EPP y registro corresponden al corte final de ese mismo grupo.':'Indicadores calculados únicamente con evaluaciones validadas del corte seleccionado.'}</p>
      <div className="matrix-flow__surface">
        <dl className="matrix-flow__metrics">
          <div className="matrix-flow__coverage">
            <dt><span className="matrix-flow__glyph" aria-hidden="true"><Leaf size={19}/></span><span><strong>Cobertura evaluada</strong><small>{hasScope?'Sobre las hectáreas inscritas en este filtro':datos.meta>0?'Sobre la meta del proyecto':'Sobre hectáreas inscritas'}</small></span></dt>
            <dd>{show(metrics.area)} / {show(goal,' ha')}</dd>
            <dd className="matrix-flow__coverage-meter"><progress aria-label="Cobertura de hectáreas" value={Math.min(metrics.area,goal)} max={goal||1}/></dd>
          </div>
          <MetricRow icon={<TrendingUp size={17}/>} label="Productividad promedio" detail={mode==='comparativo'? `Inicial: ${show(metrics.initialAverage,' qq/ha')} · Δ ${show(metrics.delta,' %')} · ${metrics.pairedCount} pares con datos`:'Café cereza propio; excluye compras a terceros'} value={show(metrics.productivity,' qq/ha')}/>
          <MetricRow icon={<Wallet size={17}/>} label="Margen operativo promedio" detail="Ventas registradas menos costos registrados" value={finite(metrics.margin)?'B/. '+show(metrics.margin,'/ha'):'—'} tone="oro"/>
          <MetricRow icon={<ShieldCheck size={17}/>} label="EPP y formalización" detail="Usa EPP / SIGAP, Agroindustrias o marca" value={show(metrics.epp,' %')+' / '+show(metrics.formal,' %')} tone="azul"/>
          <MetricRow icon={<Truck size={17}/>} label="Costo de transporte de cosecha por km" detail={`Costo total ÷ kilómetros totales · ${metrics.transport.eligible} de ${metrics.transport.total} evaluaciones validadas con ambos datos${mode==='comparativo'?' (corte final)':''}`} value={finite(metrics.transport.rate)?'B/. '+show(metrics.transport.rate,'/km'):'Sin datos'} tone="oro"/>
        </dl>
        <details className="matrix-flow__resources">
          <summary>Agua, crédito y asistencia técnica <ChevronDown size={16} className="matrix-flow__disclosure" aria-hidden="true"/></summary>
          <p className="matrix-flow__muted">Datos declarados en el corte {mode==='comparativo'?'final de las fincas con ambos cortes validados':'seleccionado'}. Una respuesta vacía no cuenta como «No».</p>
          <dl className="matrix-flow__metrics matrix-flow__metrics--nested">
            {([
              [Droplets,'Falta agua en algún momento',resources.water,'azul'],
              [Wallet,'Tiene acceso a crédito',resources.credit,'oro'],
              [Handshake,'Recibió asistencia técnica en los últimos 12 meses',resources.assistance,'ciruela'],
            ] as const).map(([Icon,label,value,tone])=><MetricRow key={label} icon={<Icon size={17}/>} tone={tone} label={label}
              detail={number.format(value.total-value.answered)+' sin respuesta de '+number.format(value.total)+' fincas del corte'}
              value={value.answered?number.format(value.yes)+' de '+number.format(value.answered):'Sin datos'}/>)}
          </dl>
        </details>
      </div>
    </section>
    <section aria-labelledby="pipeline-heading">
      <div className="matrix-flow__heading"><p className="eyebrow">DEL CAFETAL AL MERCADO</p><h2 id="pipeline-heading">Cadena de valor</h2></div>
      <p className="matrix-flow__pointnote">Eslabón actual según bitácora. Los indicadores de cada finca corresponden al corte seleccionado{mode==='comparativo'?' (final)':''}.</p>
      <div className="matrix-flow__surface matrix-flow__chain">
        {ESCALONES.map((item,i)=>{
          const rows=shown.filter(row=>row.eslabon===item.id)
          const Icon=[Sprout,Wheat,Coffee,Wallet][i]!
          return <details key={item.id} className="matrix-flow__stage" data-tone={item.tone} open={rows.length>0}>
            <summary className="matrix-flow__stage-heading">
              <span className="matrix-flow__glyph" aria-hidden="true"><Icon size={18}/></span>
              <span className="matrix-flow__stage-label"><strong>{item.nombre}</strong><small>Eslabón {i+1} · {item.detalle}</small></span>
              <span className="matrix-flow__stage-count">{visibleCount(rows.length)}</span>
              <ChevronDown size={16} className="matrix-flow__disclosure" aria-hidden="true"/>
            </summary>
            {rows.length>0?<ul className="matrix-flow__people" aria-label={'Fincas: '+item.nombre}>{rows.map(row=><FieldRow row={row} key={row.parcela.id} evaluation={choice(row)} onClick={()=>setOpen(row.parcela.id)}/>)}</ul>:<p className="matrix-flow__empty">Sin productores en este filtro.</p>}
          </details>
        })}
        {unclassified.length>0&&<details className="matrix-flow__stage" data-tone="gris" open>
          <summary className="matrix-flow__stage-heading">
            <span className="matrix-flow__glyph" aria-hidden="true"><ClipboardList size={18}/></span>
            <span className="matrix-flow__stage-label"><strong>Por clasificar</strong><small>Aún sin eslabón registrado</small></span>
            <span className="matrix-flow__stage-count">{visibleCount(unclassified.length)}</span>
            <ChevronDown size={16} className="matrix-flow__disclosure" aria-hidden="true"/>
          </summary>
          <ul className="matrix-flow__people" aria-label="Fincas por clasificar">{unclassified.map(row=><FieldRow row={row} key={row.parcela.id} evaluation={choice(row)} onClick={()=>setOpen(row.parcela.id)}/>)}</ul>
        </details>}
      </div>
      {!master.length&&<p className="matrix-flow__pointnote matrix-flow__pointnote--after">Todavía no hay productores registrados. Agrega un productor para empezar el levantamiento inicial.</p>}
      {master.length>0&&!shown.length&&<p className="matrix-flow__pointnote matrix-flow__pointnote--after">Ninguna finca coincide con estos filtros.</p>}
    </section>
    <section aria-labelledby="analysis-heading">
      <div className="matrix-flow__heading"><p className="eyebrow">INFORMACIÓN PARA EL EQUIPO</p><h2 id="analysis-heading">Análisis de campo</h2></div>
      <ChartPanel rows={shown} mode={mode}/>
    </section>
    {active && <Detail equivalencias={datos.equivalencias} key={active.parcela.id} row={active} onClose={() => setOpen(null)} onEdit={onEdit} onPromote={onPromote} />}
  </div>
}
