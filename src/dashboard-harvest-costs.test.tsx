import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {Dashboard,ExpedienteDrawer,harvestTransportMetric} from './components/Dashboard'
import {emptyV2,type SurveyV2} from './surveyV2'
import {VACIO} from './types'
import {nuevo} from './validation'

const noop = () => {}
const transport = (answers: SurveyV2['answers']) => ({encuesta_v2:{...emptyV2(),answers}})
const record = (id:number,answers:SurveyV2['answers']) => {
  const f = nuevo()
  return {
    ...f,
    productor:{...f.productor,nombre_completo:'Productor ficticio '+id,codigo_productor:'PRO-00'+id},
    evaluacion:{...f.evaluacion,...transport(answers),estado_validacion:'validado' as const},
  }
}
const dashboardData = (records: ReturnType<typeof record>[]) => ({
  ...VACIO,productores:records.map(r=>r.productor),parcelas:records.map(r=>r.parcela),evaluaciones:records.map(r=>r.evaluacion)
})

describe('Transporte de cosecha y autoconsumo en el tablero privado',()=>{
  it('pondera por distancia y mide cobertura sin convertir costos históricos por quintal',()=>{
    const old = transport({qq_transporte:16,tarifa_transporte:2})
    const missing = transport({transporte_cosecha_costo:160})
    const a = transport({transporte_cosecha_km:20,transporte_cosecha_costo:10})
    const b = transport({transporte_cosecha_km:40,transporte_cosecha_costo:80})
    const free = transport({transporte_cosecha_km:10,transporte_cosecha_costo:0})
    const invalid = transport({transporte_cosecha_km:0,transporte_cosecha_costo:500})
    expect(harvestTransportMetric([a,b,missing,old,invalid])).toEqual({rate:1.5,eligible:2,total:5})
    expect(harvestTransportMetric([free,missing,old])).toEqual({rate:0,eligible:1,total:3})
    expect(harvestTransportMetric([old,missing,invalid])).toEqual({rate:null,eligible:0,total:3})
  })
  it('renderiza alcance y costo en el corte validado, sin monetizar el autoconsumo',()=>{
    const a = record(1,{transporte_cosecha_km:20,transporte_cosecha_costo:10})
    a.evaluacion.valor_autoconsumo_calculado = 123456
    a.evaluacion.destino_consumo_hogar_qq = 0
    const b = record(2,{tarifa_transporte:10,qq_transporte:30})
    const datos = dashboardData([a,b])
    const html = renderToStaticMarkup(<Dashboard datos={datos} onEdit={noop} onNew={noop} onPromote={noop}/>)
    expect(html).toContain('18 meses · Horizonte de seguimiento: 24 meses')
    expect(html).toMatch(/B\/\. 0[.,]5\/km/)
    expect(html).toMatch(/1(?:<!-- -->)? de (?:<!-- -->)?2(?:<!-- -->)? evaluaciones validadas/)
    expect(html).toContain('Autoconsumo 0 qq')
    expect(html).not.toMatch(/123[,.]?456|Autoconsumo aparte/)
    const partial = renderToStaticMarkup(<Dashboard datos={dashboardData([b])} onEdit={noop} onNew={noop} onPromote={noop}/>)
    expect(partial).not.toContain('Autoconsumo 0 qq')
    expect(partial).toContain('Sin datos')
    const drawer = renderToStaticMarkup(<ExpedienteDrawer datos={datos} parcelaId={a.parcela.id} onClose={noop} onEdit={noop} onPromote={noop}/>)
    expect(drawer).toMatch(/Consumo del hogar \(cereza\)<\/dt><dd[^>]*>0 lb<\/dd>/)
    expect(drawer).not.toMatch(/123[,.]?456/)
    const missingDrawer = renderToStaticMarkup(<ExpedienteDrawer datos={datos} parcelaId={b.parcela.id} onClose={noop} onEdit={noop} onPromote={noop}/>)
    expect(missingDrawer).toMatch(/Consumo del hogar \(cereza\)<\/dt><dd[^>]*>—<\/dd>/)
  })
})
