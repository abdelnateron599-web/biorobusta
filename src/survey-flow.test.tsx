import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it} from 'vitest'
import {SurveyForm} from './components/SurveyForm'
import {nuevo} from './validation'

describe('formulario sin captura médica',()=>{
 function at(paso:number){return renderToStaticMarkup(<SurveyForm initial={nuevo()} territorios={[]} equivalencias={[]} online
  initialIssue={{paso,error:'Prueba de render'}} onSave={async()=>{}} onClose={()=>{}}/>)}
 it('no reúne chequeo o diagnósticos y conserva identificación y territorio',()=>{
  const form=at(0)
  expect(form).toContain('survey-flow__body')
  expect(form).toContain('Código del productor')
  expect(form).toContain('Territorio')
  expect(form).not.toMatch(/chequeo médico|condiciones de salud|Hipertensión|Diabetes|Cáncer|Salud \(opcional\)/i)
 })
 it('deja los carnés laborales y los análisis agrícolas en sus pasos',()=>{
  expect(at(6)).toMatch(/carné de buena salud/)
  expect(at(6)).toMatch(/carné de manipulador de alimentos/)
  expect(at(3)).toMatch(/análisis de suelo/i)
  expect(at(4)).toContain('Total de cereza de la hectárea testigo')
 })
})
