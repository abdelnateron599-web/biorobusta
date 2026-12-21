import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {ProducerFollowup,filterFollowupRows} from './components/ProducerFollowup'
import {buildProducerFollowup} from './producerFollowup'
import {emptyV2} from './surveyV2'
import {ESLABONES,VACIO,type DatosProyecto,type Evaluacion} from './types'
import {nuevo} from './validation'

const soilFarm=nuevo()
Object.assign(soilFarm.productor,{nombre_completo:'Mónica de Ejemplo',codigo_productor:'PRO-201',correo:'NO-SHOW@example.test',
 territorio_manual:{distrito:'Capira',corregimiento:'Otro',comunidad:'Peña Clara',lugar_poblado:null}})
Object.assign(soilFarm.parcela,{nombre_finca:'La Luz',eslabon_actual:ESLABONES[0]})
const record:Evaluacion={...soilFarm.evaluacion,estado_validacion:'validado',fecha_levantamiento:'2026-12-12',
 analisis_suelo_nunca:true,tiene_evaluacion_residuos:false,registro_mida:'en_tramite',
 encuesta_v2:{...emptyV2(),answers:{registro_agroindustrias:'no_aplica',registro_marca:'si'}},
 traba_subir_eslabon:'Falta equipo',nota_auditoria:'NO-SHOW-AUDIT'}
const other=nuevo()
Object.assign(other.productor,{nombre_completo:'Otro Productor',codigo_productor:'PRO-202'})
Object.assign(other.parcela,{nombre_finca:'Monte Seco'})
const data:DatosProyecto={...VACIO,productores:[soilFarm.productor,other.productor],
 parcelas:[soilFarm.parcela,other.parcela],evaluaciones:[record]}
const base={query:'',stage:'todos',check:'todos',group:null} as const

describe('seguimiento privado por finca',()=>{
 it('filtra la ubicación en cadena, búsqueda sin acentos y pendientes sin confundir ausencia de datos',()=>{
  const {rows}=buildProducerFollowup(data)
  expect(filterFollowupRows(rows,{...base,query:'monica pena'}).map(row=>row.id)).toEqual([soilFarm.parcela.id])
  expect(filterFollowupRows(rows,{...base,query:'la luz PRO-201',stage:ESLABONES[0]}).map(row=>row.id)).toEqual([soilFarm.parcela.id])
  expect(filterFollowupRows(rows,{...base,stage:'sin_eslabon'}).map(row=>row.id)).toEqual([other.parcela.id])
  expect(filterFollowupRows(rows,{...base,check:'suelo',group:'pendientes'}).map(row=>row.id)).toEqual([soilFarm.parcela.id])
  expect(filterFollowupRows(rows,{...base,check:'suelo',group:'sin_dato'}).map(row=>row.id)).toEqual([other.parcela.id])
  expect(filterFollowupRows(rows,{...base,check:'sigap',group:'tramite'}).map(row=>row.id)).toEqual([soilFarm.parcela.id])
  expect(filterFollowupRows(rows,{...base,check:'marca',group:'pendientes'})).toEqual([])
  expect(filterFollowupRows(rows,{...base,check:'marca',group:'confirmado'}).map(row=>row.id)).toEqual([soilFarm.parcela.id])
  expect(filterFollowupRows(rows,{...base,check:'suelo',group:'nunca'}).map(row=>row.id)).toEqual([soilFarm.parcela.id])
  expect(filterFollowupRows(rows,{...base,check:'suelo',group:'desactualizado'})).toEqual([])
 })
 it('muestra la fuente y solo los datos que hacen falta para dar seguimiento',()=>{
  const html=renderToStaticMarkup(<ProducerFollowup data={data} onOpenRecord={()=>{}}/>)
  expect(html).toContain('Seguimiento por productor')
  expect(html).toContain('2 productores · 2 fincas')
  expect(html).toContain('Pendientes identificados')
  expect(html).toContain('Por confirmar')
  expect(html).toContain('Análisis de suelo: Sí, reportado (0)')
  expect(html).toContain('Registro de marca: Sí, reportado (1)')
  expect(html).toContain('Nunca se ha realizado')
  expect(html).toContain('sin corte validado')
  expect(html).toContain('Línea base ·')
  expect(html).toContain('records-flow__row-details')
  expect(html).toContain('Ver análisis y documentos')
  expect(html).toContain('Abrir expediente de Mónica de Ejemplo · La Luz')
  expect(html).not.toContain('NO-SHOW')
  const htmlOld=renderToStaticMarkup(<ProducerFollowup data={{...data,evaluaciones:[{...record,analisis_suelo_nunca:false,analisis_suelo_12m:false}]}} onOpenRecord={()=>{}}/>)
  expect(htmlOld).toContain('Análisis de suelo: No en los últimos 12 meses (1)')
  expect(htmlOld).not.toContain('Nunca se ha realizado')
 })
})
