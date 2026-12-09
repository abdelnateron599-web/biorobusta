import { Leaf, ShieldCheck, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BrandHeader } from './BrandHeader'
import type { ResumenPublico } from '../types'

const nf = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 1 })
const fmt = (n: number | null | undefined, suffix = '') => typeof n === 'number' && Number.isFinite(n) ? nf.format(n) + suffix : '—'

function Aggregates({ title, subtitle, data, color }: { title: string; subtitle: string; data: { label: string; total: number }[]; color: string }) {
  return <section className="panel min-w-0 p-5">
    <h2 className="text-lg font-bold">{title}</h2>
    <p className="text-sm text-slate-600">{subtitle}</p>
    {!data.length ? <p className="mt-4 text-sm text-slate-600">Todavía no hay grupos con suficiente información para publicar.</p> : <>
      <div className="mt-5 w-full" style={{ height: Math.max(160, data.length * 46 + 40) }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart layout="vertical" data={data} margin={{ top: 4, right: 6, bottom: 4, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
            <YAxis type="category" dataKey="label" width={115} tick={{ fontSize: 11 }} />
            <Tooltip /><Bar dataKey="total" name="Total" fill={color} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-1 text-sm text-slate-700"><summary className="cursor-pointer">Ver valores por grupo</summary>
        <ul className="mt-2">{data.map(item => <li key={item.label}>{item.label}: {fmt(item.total)}</li>)}</ul>
      </details>
    </>}
  </section>
}

export function PublicDashboard({ resumen, error }: { resumen: ResumenPublico | null; error?: string }) {
  return <div className="brand-layout"><BrandHeader context="Avance público"/><main className="mx-auto max-w-6xl space-y-5 p-4 sm:p-7">
    <header className="dark-glass rounded-2xl p-6 text-white sm:p-9">
      <p className="text-xs font-bold uppercase tracking-widest text-[#f4d39d]">ACARO OBC · Panamá</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Proyecto BioRural</h1>
      <p className="mt-2 max-w-xl text-sm text-[#eff8f3]">Avance público de las hectáreas testigo de café robusta. Solo se muestran datos agregados y validados.</p>
    </header>
    {error ? <p role="status" className="panel p-5 text-slate-700">{error}</p> : !resumen ? <p role="status" className="panel p-5">Cargando los indicadores del proyecto…</p> :
      <>
        <div className="grid gap-3 sm:grid-cols-3" aria-label="Indicadores públicos">
          <div className="panel kpi-panel p-5"><p className="flex gap-2 text-sm font-semibold"><Leaf size={17} /> Hectáreas evaluadas</p><p className="mt-2 text-2xl font-bold">{fmt(resumen.cobertura, ' ha')}</p></div>
          <div className="panel kpi-panel p-5"><p className="flex gap-2 text-sm font-semibold"><TrendingUp size={17} /> Productividad media</p><p className="mt-2 text-2xl font-bold">{fmt(resumen.productividad, ' qq/ha')}</p></div>
          <div className="panel kpi-panel p-5"><p className="flex gap-2 text-sm font-semibold"><ShieldCheck size={17} /> Uso de EPP</p><p className="mt-2 text-2xl font-bold">{fmt(resumen.epp, ' %')}</p></div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Aggregates title="Cadena de valor" subtitle="Distribución agregada por eslabón." data={resumen.cadenas} color="#2D6A4F" />
          <Aggregates title="Avance por distrito" subtitle="Cobertura de las parcelas validadas." data={resumen.distritos} color="#D4A359" />
        </div>
        <p className="text-xs text-slate-600">Se omiten grupos pequeños para proteger la privacidad. Una raya indica que no hay datos suficientes publicados.</p>
      </>}
  </main></div>
}
