import {RANGOS_SIEMBRA,resumenSiembras} from './siembras'
import {RecordCodeField,canonicalRecordCode,firstDuplicateLotCode,readRecordNumber} from './components/SurveyControls'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {ActivityChoices,ConnectionChoices,LegalDocumentChoices,SalesChoices,activityChoiceState,connectionState,reorderChoice,salesChoiceState,saveActivities,saveChannels,saveLegalDocuments,saveMarkets,toggleChoice} from './components/SurveyFieldChoices'
import {SurveyForm} from './components/SurveyForm'
import {ESLABONES,SEXO_PRODUCTOR_LABEL} from './types'
import {cerezaDisponible,librasAQuintales,quintalesALibras,nuevo,validar,validarBrix} from './validation'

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


describe('nomenclatura fija con números ingresados en campo',()=>{
 it('conserva el prefijo por tipo y solo completa el código al ingresar un número',()=>{
  for(const prefix of ['PRO','PAR','LOT'] as const){
   expect(canonicalRecordCode(prefix,'')).toBe('')
   expect(canonicalRecordCode(prefix,'6')).toBe(prefix+'-006')
   expect(canonicalRecordCode(prefix,'1234')).toBe(prefix+'-1234')
   const html=renderToStaticMarkup(<RecordCodeField prefix={prefix} label="Código" value="" onChange={()=>{}}/>)
   expect(html).toContain(prefix+'-')
   expect(html).toContain('inputMode="numeric"')
   expect(html).toContain('value=""')
   expect(html).not.toContain('006')
  }
  expect(canonicalRecordCode('PRO',' pro-0006 ')).toBe('PRO-006')
  for(const bad of ['PAR-006','BIO-001','6x','6.7','1234567','0',''])expect(canonicalRecordCode('PRO',bad)).toBe('')
  expect(readRecordNumber('PRO','PRO-006')).toBe('006')
  expect(canonicalRecordCode('PRO','PRO-')).toBe('')
  const x=nuevo()
  x.productor.codigo_productor='PRO-'
  x.parcela.codigo_parcela='PAR-'
  expect(validar(x,[],0)?.field).toBe('codigo_productor')
  expect(validar(x,[],1)?.field).toBe('codigo_parcela')
 })
 it('conserva el valor anterior y distingue números repetidos dentro de un corte',()=>{
  const view=(value:string)=>renderToStaticMarkup(<RecordCodeField prefix="PRO" label="Código" value={value} onChange={()=>{}}/>)
  expect(view('PRO-006')).toContain('value="006"')
  expect(view('BIO-014')).toContain('value="BIO-014"')
  expect(view('BIO-014')).toContain('Se conserva el código anterior.')
  const lots=['LOTE-XYZ','LOT-006','LOT-6'].map((code,i)=>({code,id:String(i),route:'natural' as const,weights:{}}))
  expect(firstDuplicateLotCode(lots)?.field).toBe('codigo_lote_2')
  expect(firstDuplicateLotCode(lots.slice(0,2))).toBeNull()
 })
})


describe('sexo del productor declarado voluntariamente',()=>{
 const form=(initial=nuevo())=>renderToStaticMarkup(<SurveyForm initial={initial} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
 it('ofrece opciones inclusivas pero no selecciona ninguna al abrir un registro nuevo o anterior sin dato',()=>{
  const html=form()
  expect(html).toContain('Sexo (opcional)')
  const field=html.match(/data-survey-field="sexo"[^>]*>(.*?)<\/select>/)?.[1]
  expect(field).toContain('<option value="" selected="">')
  expect(field).not.toContain('required')
  expect(Object.values(SEXO_PRODUCTOR_LABEL)).toEqual(['Masculino','Femenino','Otros','Prefiero no contestar'])
  for(const [key,label] of Object.entries(SEXO_PRODUCTOR_LABEL))expect(field).toContain('<option value="'+key+'">'+label+'</option>')
 })
 it('retira Intersexual de la selección sin reclasificar registros anteriores y habilita detalle opcional solo con Otros',()=>{
  const record=nuevo()
  record.productor.sexo='intersexual'
  expect(form(record)).not.toContain('value="intersexual"')
  expect(form(record)).toContain('Hay una respuesta anterior guardada')
  expect(form(record)).not.toContain('Especifica otra respuesta')
  record.productor.sexo='otra_respuesta'
  expect(form(record)).toContain('Especifica otra respuesta (opcional)')
 })
 it('permite solo beneficiario directo e indirecto y deja en blanco a los registros sin dato',()=>{
  const field=form().match(/data-survey-field="tipo_beneficiario"[^>]*>(.*?)<\/select>/)?.[1]
  expect(field).toContain('<option value="" selected="">')
  expect(field).toContain('<option value="directo">Beneficiario directo</option>')
  expect(field).toContain('<option value="indirecto">Beneficiario indirecto</option>')
  expect(field).not.toContain('socio')
 })
 it('muestra la respuesta ya guardada, incluso cuando se declinó responder',()=>{
  const record=nuevo()
  record.productor.sexo='prefiere_no_responder'
  expect(form(record)).toContain('<option value="prefiere_no_responder" selected="">Prefiero no contestar</option>')
 })
})

describe('plantas renovadas por años desde la renovación',()=>{
 it('suma 200 sembradas y 50 R en el subtotal y considera los otros rangos',()=>{
  const x=nuevo()
  Object.assign(x.parcela,{plantas_0_2_anios:200,renovadas_0_2_anios:50})
  const html=renderToStaticMarkup(<SurveyForm initial={x} initialIssue={{paso:1,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
  for(const [s,r,label] of RANGOS_SIEMBRA)for(const fragment of [s,r,label])expect(html).toContain(fragment)
  expect(html).toContain('años desde la última renovación')
  expect(html).toContain('Subtotal: <strong>250</strong>')
  expect(html).toContain('250 plantas')
  x.parcela.renovadas_6_10_anios=3
  expect(resumenSiembras(x.parcela)).toEqual({declaradas:253,renovadas:53})
 })
 it('distingue legado sin dato de cero informado y localiza valores inválidos',()=>{
  const x=nuevo()
  Object.assign(x.parcela,{codigo_parcela:'PAR-001',nombre_finca:'Prueba',superficie_total_finca_ha:1,superficie_total_cafe_ha:1,plantas_0_2_anios:200})
  expect(resumenSiembras(x.parcela)).toEqual({declaradas:200,renovadas:null})
  x.parcela.renovadas_0_2_anios=0
  expect(resumenSiembras(x.parcela)).toEqual({declaradas:200,renovadas:0})
  expect(validar(x,[],1)).toBeNull()
  for(const n of [-1,1.5,100001]){
   x.parcela.renovadas_11_15_anios=n
   expect(validar(x,[],1)).toMatchObject({paso:1,field:'renovadas_11_15_anios'})
  }
 })
})


it('análisis de suelo diferencia Nunca de una pregunta sin respuesta y un No anterior',()=>{
 const x=nuevo()
 const field=()=>renderToStaticMarkup(<SurveyForm initial={x} initialIssue={{paso:3,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>).match(/data-survey-field="analisis_suelo_12m"[^>]*>(.*?)<\/select>/)?.[1]
 expect(field()).toContain('<option value="" selected="">')
 expect(field()).toContain('<option value="nunca">Nunca ha hecho análisis de suelo</option>')
 x.evaluacion.analisis_suelo_12m=false
 expect(field()).toContain('<option value="no" selected="">')
 x.evaluacion.analisis_suelo_nunca=true
 expect(field()).toContain('<option value="nunca" selected="">')
})

it('admite barreras muertas y vivas juntas como prácticas independientes',()=>{
 const x=nuevo()
 const form=()=>renderToStaticMarkup(<SurveyForm initial={x} initialIssue={{paso:3,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
 expect(form()).toMatch(/type="checkbox"\/>Barreras muertas/)
 x.evaluacion.conservacion_finca=['Barreras vivas','Barreras muertas']
 const html=form()
 expect(html).toMatch(/type="checkbox" checked=""\/>Barreras vivas/)
 expect(html).toMatch(/type="checkbox" checked=""\/>Barreras muertas/)
})

it('muestra la evaluación de residuos justo después del análisis de suelo, con Sí, No o Sin dato',()=>{
 const x=nuevo()
 const form=()=>renderToStaticMarkup(<SurveyForm initial={x} initialIssue={{paso:3,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
 const first=form()
 const fields=[...first.matchAll(/data-survey-field="([^"]+)"/g)].map(m=>m[1])
 expect(fields.indexOf('analisis_suelo_12m')).toBeGreaterThanOrEqual(0)
 expect(fields[fields.indexOf('analisis_suelo_12m')+1]).toBe('tiene_evaluacion_residuos')
 expect(first).toContain('¿Tiene evaluación de residuos?')
 const field=()=>form().match(/data-survey-field="tiene_evaluacion_residuos"[^>]*>(.*?)<\/select>/)?.[1]
 expect(field()).toContain('<option value="" selected="">Sin dato</option>')
 x.evaluacion.tiene_evaluacion_residuos=true
 expect(field()).toContain('<option value="true" selected="">Sí</option>')
 x.evaluacion.tiene_evaluacion_residuos=false
 expect(field()).toContain('<option value="false" selected="">No</option>')
})

it('ofrece dos adjuntos independientes y admite decimales Brix de 0 a 100',()=>{
 const x=nuevo();x.evaluacion.grados_brix=17.8
 const html=renderToStaticMarkup(<SurveyForm initial={x} initialIssue={{paso:3,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
 expect(html).toContain('Adjuntar foto o archivo: Análisis de suelo')
 expect(html).toContain('Adjuntar foto o archivo: Evaluación de residuos')
 expect(html.match(/type="file"/g)).toHaveLength(2)
 expect(html.match(/accept="[^"]*application\/pdf"/g)).toHaveLength(2)
 expect(html).toMatch(/data-survey-field="grados_brix"[^>]*type="number" min="0" max="100" step="any"[^>]*value="17.8"/)
 for(const n of [null,0,17.8,100])expect(validarBrix(n)).toBeNull()
 for(const n of [-0.01,100.01,NaN,Infinity])expect(validarBrix(n)).toMatchObject({paso:3,field:'grados_brix'})
})

describe('consumo del hogar en libras',()=>{
 it('muestra la unidad de captura sin cambiar el balance ni confundir cero con ausencia',()=>{
  const x=nuevo()
  Object.assign(x.evaluacion,{cosecha_cereza_qq:150,destino_consumo_hogar_qq:librasAQuintales(25.5),destino_venta_cereza_qq:0,destino_semilla_otros_qq:0,destino_perdidas_qq:0})
  expect(x.evaluacion.destino_consumo_hogar_qq).toBe(.255)
  expect(cerezaDisponible(x.evaluacion)).toBe(149.745)
  expect(quintalesALibras(2)).toBe(200)
  expect(quintalesALibras(librasAQuintales(0))).toBe(0)
  expect(quintalesALibras(librasAQuintales(null))).toBeNull()
  const markup=renderToStaticMarkup(<SurveyForm initial={x} initialIssue={{paso:4,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
  expect(markup).toContain('Consumo del hogar (libras)')
  expect(markup).toMatch(/data-survey-field="destino_consumo_hogar_qq"[^>]*value="25.5"/)
  expect(markup).not.toContain('Consumo del hogar (qq)')
 })
})

describe('fuentes y disponibilidad de agua en Finca',()=>{
 const view=(initial=nuevo(),paso=1)=>renderToStaticMarkup(<SurveyForm initial={initial} initialIssue={{paso,error:''}} territorios={[]} equivalencias={[]} onSave={async()=>{}} onClose={()=>{}}/>)
 it('muestra las cinco fuentes y las dos opciones de disponibilidad sin preseleccionar una',()=>{
  const html=view()
  for(const value of ['Ríos','Quebradas','Ojos de agua','Pozos perforados','Acueductos','Tiene agua todo el año','Hace falta en algún momento'])expect(html).toContain(value)
  expect(html).not.toContain('Nacientes')
  expect(html).not.toContain('Agua potable')
  expect(html).toMatch(/Disponibilidad de agua.*?<option value="" selected="">/)
  expect(view(nuevo(),3)).not.toContain('Fuentes de agua')
 })
 it('conserva las fuentes, protección y disponibilidad de una evaluación anterior',()=>{
  const x=nuevo()
  x.parcela.servicios_basicos.agua_potable=true
  x.evaluacion.encuesta_v2={answers:{fuentes_agua:['Nacientes'],proteccion_agua:'Cercado',disponibilidad_agua:'todo_el_anio'},lots:[],movements:[],costs:[]}
  const html=view(x)
  expect(html).toContain('Nacientes')
  expect(html).toContain('Cercado')
  expect(html).toContain('value="todo_el_anio" selected=""')
  expect(x.parcela.servicios_basicos.agua_potable).toBe(true)
 })
})
