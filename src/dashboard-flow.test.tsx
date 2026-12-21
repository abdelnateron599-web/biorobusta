import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {Dashboard,ExpedienteDrawer} from './components/Dashboard'
import {ESLABONES,VACIO} from './types'
import {nuevo} from './validation'

const newRecord=(step:number)=>{
 const r=nuevo()
 r.productor.codigo_productor='PRO-'+step
 r.productor.nombre_completo='Productora de muestra '+step
 r.parcela.codigo_parcela='PAR-'+step
 r.parcela.eslabon_actual=ESLABONES[step]??null
 r.evaluacion.estado_validacion='validado'
 r.evaluacion.cosecha_cereza_qq=10
 r.evaluacion.destino_venta_cereza_qq=8
 r.evaluacion.destino_consumo_hogar_qq=2
 r.evaluacion.traba_subir_eslabon='Transporte'
 r.evaluacion.capacitaciones_requeridas=['Secado']
 return r
}
const calls={onEdit:()=>{},onPromote:()=>{}}
describe('Matriz privada en grupos continuos',()=>{
 it('mantiene resumen del corte, buscador, filtros, indicadores y análisis',()=>{
  const r=newRecord(0)
  const data={...VACIO,productores:[r.productor],parcelas:[r.parcela],evaluaciones:[r.evaluacion]}
  const html=renderToStaticMarkup(<Dashboard datos={data} onFollowup={()=>{}} {...calls}/>)
  for(const label of [
   'Matriz de seguimiento','Evaluación inicial','Evaluación final','Comparativo','Buscar productor','Más filtros',
   'Cobertura evaluada','Productividad promedio','Margen operativo promedio','EPP y formalización',
   'Costo de transporte de cosecha por km','Agua, crédito y asistencia técnica','Ver eslabones y alertas',
   'Distribución de cosecha','Ver valores exactos','Principales trabas','Capacitaciones solicitadas',
  ])expect(html).toContain(label)
  expect(html).not.toMatch(/kpi-panel|pipeline-panel|field-card/)
 })
 it('mantiene etapas, finca sin clasificar y acceso al expediente sin tarjetas repetidas',()=>{
  const a=newRecord(1),b=newRecord(4)
  const data={...VACIO,productores:[a.productor,b.productor],parcelas:[a.parcela,b.parcela],evaluaciones:[a.evaluacion,b.evaluacion]}
  const html=renderToStaticMarkup(<Dashboard datos={data} {...calls}/>)
  expect(html).toContain('Postcosecha y beneficio')
  expect(html).toContain('Fincas por clasificar')
  expect(html).toContain('Abrir expediente de Productora de muestra 1 · PAR-1')
  expect(html).toContain('Abrir expediente de Productora de muestra 4 · PAR-4')
  const drawer=renderToStaticMarkup(<ExpedienteDrawer datos={data} parcelaId={a.parcela.id} onClose={()=>{}} {...calls}/>)
  for(const label of ['Editar evaluación inicial','Levantar evaluación final','Ver informe de finca','Consultar auditoría','Registrar avance'])expect(drawer).toContain(label)
 })
})
