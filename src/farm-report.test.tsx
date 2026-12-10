import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {FarmReportSheet,farmReportValues,type FarmReportProps} from './components/FarmReport'

const parcela={codigo_parcela:'PAR-091',nombre_finca:'Finca de prueba',area_intervenida_ha:1}
const p={productor:{codigo_productor:'PRO-091',nombre_completo:'Persona ficticia'},parcela,eslabon:'2_postcosecha_beneficio'} satisfies FarmReportProps
const inicial={tipo_evaluacion:'inicial',estado_validacion:'validado',fecha_levantamiento:'2025-06-17',
 cosecha_cereza_qq:10,costo_monetario_total:130,ingresos_ventas_total:300} as const
const final={tipo_evaluacion:'final',estado_validacion:'validado',fecha_levantamiento:'2026-07-16',
 cosecha_cereza_qq:12,costo_monetario_total:180,ingresos_ventas_total:480} as const

describe('informe imprimible por finca',()=>{
 it('compara solo cortes validados y calcula margen a partir de ventas menos costos',()=>{
  const result=farmReportValues({...p,inicial,final})
  expect(result.rows.map(r=>[r.baseline,r.endline,r.delta])).toEqual([[10,12,2],[130,180,50],[300,480,180],[170,300,130]])
  expect(result.yieldPct).toBe(20)
  expect(result.baseline.fecha).toBe('17 jun 2025')
  expect(result.endline.fecha).toBe('16 jul 2026')
  expect(farmReportValues({...p,parcela:{...parcela,area_intervenida_ha:2},inicial,final}).rows[0]?.endline).toBe(6)
 })
 it('conserva el cero y no infiere un dato faltante, un porcentaje sin base o un margen sin costo',()=>{
  const result=farmReportValues({...p,inicial:{...inicial,cosecha_cereza_qq:0,ingresos_ventas_total:0,costo_monetario_total:0},
   final:{...final,costo_monetario_total:null}})
  expect(result.rows.map(r=>[r.baseline,r.endline,r.delta])).toEqual([[0,12,12],[0,null,null],[0,480,480],[0,null,null]])
  expect(result.yieldPct).toBeNull()
  expect(farmReportValues({...p,inicial:{...inicial,ingresos_ventas_total:30},final}).rows[3]?.baseline).toBe(-100)
 })
 it('muestra observación, borrador o ausencia sin usar sus importes ni dar una variación',()=>{
  for(const estado of ['borrador','observado'] as const){
   const input={...p,inicial,final:{...final,estado_validacion:estado,ingresos_ventas_total:987654}}
   const result=farmReportValues(input)
   expect(result.rows.every(row=>row.endline===null&&row.delta===null)).toBe(true)
   expect(result.yieldPct).toBeNull()
   const html=renderToStaticMarkup(<FarmReportSheet {...input}/>)
   expect(html).toContain(estado==='observado'?'Observada':'Borrador')
   expect(html).not.toContain('987654')
   expect(html).not.toContain('Variación de productividad:')
  }
  const missing=farmReportValues({...p,inicial:null,final})
  expect(missing.baseline.status).toBe('Sin evaluación')
  expect(missing.rows.every(row=>row.baseline===null&&row.delta===null)).toBe(true)
  expect(farmReportValues({...p,inicial:final,final:inicial}).rows.every(row=>row.baseline===null&&row.endline===null)).toBe(true)
 })
 it('imprime solo identificación y campos operativos, escapando los nombres',()=>{
  // Deliberately pass extra fixture fields to verify they never make it to the printed DOM.
  const props={...p,inicial:{...inicial,foto_registro:'NO-LINK',nota_auditoria:'NO-AUDIT'},final,parcela:{...parcela,latitud:'NO-GPS'},
   productor:{...p.productor,nombre_completo:'A & <script>prueba</script>',correo:'NO-CONTACT',tecnologia_v2:{secret:'NO-TECH'}}}
  const html=renderToStaticMarkup(<FarmReportSheet {...props}/>)
  expect(html).toContain('PAR-091')
  expect(html).toContain('Postcosecha y beneficio')
  expect(html).toContain('A &amp; &lt;script&gt;prueba&lt;/script&gt;')
  expect(html).not.toMatch(/NO-LINK|NO-AUDIT|NO-GPS|NO-CONTACT|NO-TECH|<script>/)
 })
})
