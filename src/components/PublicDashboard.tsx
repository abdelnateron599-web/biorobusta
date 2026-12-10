import { Leaf, ShieldCheck, TrendingUp } from 'lucide-react'
import { BrandHeader } from './BrandHeader'
import {OriginHero} from './OriginHero'
import type { ResumenPublico } from '../types'

const nf = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 1 })
const fmt = (n: number | null | undefined, suffix = '') => typeof n === 'number' && Number.isFinite(n) ? nf.format(n) + suffix : '—'

function Aggregates({ title, subtitle, data, color }: { title: string; subtitle: string; data: { label: string; total: number }[]; color: string }) {
  const peak=Math.max(1,...data.map(row=>row.total))
  return <section className="panel public-aggregate">
    <h2>{title}</h2>
    <p>{subtitle}</p>
    {!data.length ? <p className="pipeline-empty mt-4">Todavía no hay grupos con suficiente información para publicar.</p> :
      <ul className="public-bars">{data.map(row=><li key={row.label}>
       <div><span>{row.label}</span><strong>{fmt(row.total)}</strong></div>
       <progress aria-hidden="true" value={row.total} max={peak} style={{'--bar-ink':color} as React.CSSProperties}/>
      </li>)}</ul>}
  </section>
}

export function PublicDashboard({ resumen, error }: { resumen: ResumenPublico | null; error?: string }) {
  return <div className="brand-layout"><BrandHeader context="Avance público"/><main className="shell public-layout dashboard-layout">
    <OriginHero kicker="PROYECTO BIOROBUSTA · ACARO OBC" title="Café robusta, en cifras." description="Avance de las hectáreas testigo del proyecto. Aquí solo aparecen datos agregados de evaluaciones validadas." stamp="TABLERO PÚBLICO" variant="public"/>
    {error ? <p role="status" className="panel p-5 text-slate-700">{error}</p> : !resumen ? <p role="status" className="panel p-5">Cargando los indicadores del proyecto…</p> :
      <>
        <div className="section-heading"><p className="eyebrow">RESULTADOS DEL PROYECTO</p><h2>Indicadores públicos</h2></div>
        <div className="overview-grid grid gap-3 sm:grid-cols-3" aria-label="Indicadores públicos">
          <div className="panel kpi-panel p-5"><p className="flex gap-2 text-sm font-semibold"><Leaf size={17} /> Hectáreas evaluadas</p><p className="kpi-value">{fmt(resumen.cobertura, ' ha')}</p></div>
          <div className="panel kpi-panel p-5"><p className="flex gap-2 text-sm font-semibold"><TrendingUp size={17} /> Productividad media</p><p className="kpi-value">{fmt(resumen.productividad, ' qq/ha')}</p></div>
          <div className="panel kpi-panel p-5"><p className="flex gap-2 text-sm font-semibold"><ShieldCheck size={17} /> Uso de EPP</p><p className="kpi-value">{fmt(resumen.epp, ' %')}</p></div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Aggregates title="Cadena de valor" subtitle="Distribución agregada por eslabón." data={resumen.cadenas} color="#2D6A4F" />
          <Aggregates title="Avance por distrito" subtitle="Cobertura de las parcelas validadas." data={resumen.distritos} color="var(--brand-leaf)" />
        </div>
        <p className="public-privacy"><ShieldCheck size={16} aria-hidden="true"/> Se omiten grupos pequeños para proteger la privacidad. Una raya indica que no hay suficientes datos publicados.</p>
      </>}
  </main></div>
}
