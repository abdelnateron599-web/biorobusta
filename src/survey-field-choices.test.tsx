import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {ActivityChoices,ConnectionChoices,LegalDocumentChoices,SalesChoices,activityChoiceState,connectionState,reorderChoice,salesChoiceState,saveActivities,saveChannels,saveLegalDocuments,saveMarkets,toggleChoice} from './components/SurveyFieldChoices'
import {ESLABONES} from './types'
import {nuevo} from './validation'

describe('preguntas estructuradas de la validación de campo',()=>{
 it('ofrece cinco rangos de duración más Otra y recupera el horario libre de una encuesta anterior',()=>{
  const v={conexion:'Sí',horario:'6–8 p. m.',horas:2.5}
  expect(connectionState(v)).toEqual({schedule:'otro',hours:'otra',priorSchedule:'6–8 p. m.',storedHours:2.5})
  const html=renderToStaticMarkup(<ConnectionChoices value={v} onChange={()=>{}}/>)
  for(const label of ['Menos de 1 hora','1 a 2 horas','Más de 2 y hasta 4 horas','Más de 4 y hasta 8 horas','Más de 8 horas','Otra: indicar un estimado numérico'])expect(html).toContain(label)
  expect(html).toContain('Horas de conexión por día (estimado)')
  expect(html).toContain('6–8 p. m.')
  expect(connectionState({horas_rango:'entre_1_y_2'}).storedHours).toBeNull()
 })
 it('ordena canales, mantiene un principal compatible y excluye No vende de otras opciones',()=>{
  const e=nuevo().evaluacion
  e.canal_venta_principal='Asociación o cooperativa';e.mercado_actual='nacional'
  expect(salesChoiceState(e)).toMatchObject({channels:['asociacion_cooperativa'],markets:['nacional']})
  const ordered=reorderChoice(['asociacion_cooperativa','directo','intermediario'],1,-1)
  expect(ordered).toEqual(['directo','asociacion_cooperativa','intermediario'])
  Object.assign(e,saveChannels(e,ordered,null))
  expect(e.canal_venta_principal).toEqual('Directo')
  expect(e.encuesta_v2?.answers.canales_venta).toEqual(ordered)
  expect(toggleChoice(ordered,'no_vende',true,'no_vende')).toEqual(['no_vende'])
  expect(toggleChoice(['no_vende'],'intermediario',true,'no_vende')).toEqual(['intermediario'])
  expect(renderToStaticMarkup(<SalesChoices evaluation={e} onChange={()=>{}}/>)).toContain('Orden de los canales de venta')
  Object.assign(e,saveMarkets(e,['local','nacional','internacional']))
  expect(e.mercado_actual).toBe('nacional')
  expect(e.encuesta_v2?.answers.mercados_venta).toEqual(['local','nacional','internacional'])
 })
 it('mantiene todos los eslabones marcados y uno representativo compatible',()=>{
  const x=nuevo(),e=x.evaluacion
  e.eslabon_actual=ESLABONES[0]
  expect(activityChoiceState(e)).toEqual([ESLABONES[0]])
  Object.assign(e,saveActivities(e,[...ESLABONES],ESLABONES[3]))
  expect(activityChoiceState(e)).toEqual(ESLABONES)
  expect(e.eslabon_actual).toBe(ESLABONES[3])
  expect(x.parcela.eslabon_actual).toBeNull()
  expect(renderToStaticMarkup(<ActivityChoices evaluation={e} onChange={()=>{}}/>)).toContain('Eslabón representativo de esta evaluación')
 })
 it('explica documentos sin borrar respuestas previas y separa el detalle de Otro',()=>{
  const e=nuevo().evaluacion
  e.documentos_legales=['Documento inscrito anteriormente']
  expect(renderToStaticMarkup(<LegalDocumentChoices evaluation={e} onChange={()=>{}}/>)).toContain('Documento inscrito anteriormente')
  Object.assign(e,saveLegalDocuments(e,['Documento inscrito anteriormente','tenencia_finca','otro'],'Constancia de asociación'))
  expect(e.documentos_legales).toEqual(['Documento inscrito anteriormente','tenencia_finca','otro'])
  expect(e.encuesta_v2?.answers.documentos_legales_otro).toBe('Constancia de asociación')
  Object.assign(e,saveLegalDocuments(e,['tenencia_finca'],null))
  expect(e.encuesta_v2?.answers.documentos_legales_otro).toBeNull()
 })
})
