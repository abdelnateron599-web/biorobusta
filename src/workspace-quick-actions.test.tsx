import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it,vi} from 'vitest'
import {Dashboard} from './components/Dashboard'
import {RecordsView} from './components/RecordsView'
import {WorkspaceQuickActions} from './components/WorkspaceQuickActions'
import type {Task} from './syncService'
import {VACIO} from './types'
import {nuevo} from './validation'

const noop=()=>{}
const recordsActions={onOpenRecord:noop,onOpenPending:noop}

describe('Acciones rápidas de campo',()=>{
 it('separa abrir un registro de consultar la cola, sin ofrecer una cola vacía',()=>{
  const onNew=vi.fn(),onOpenQueue=vi.fn()
  const rendered=WorkspaceQuickActions({pending:2,onNew,onOpenQueue})
  const [add,queue]=rendered.props.children
  add.props.onClick()
  expect(onNew).toHaveBeenCalledOnce()
  expect(onOpenQueue).not.toHaveBeenCalled()
  queue.props.onClick()
  expect(onOpenQueue).toHaveBeenCalledOnce()
  expect(onNew).toHaveBeenCalledOnce()
  const one=renderToStaticMarkup(<WorkspaceQuickActions pending={1} onNew={onNew} onOpenQueue={onOpenQueue}/>)
  expect(one).toContain('1 cambio pendiente')
  const zero=renderToStaticMarkup(<WorkspaceQuickActions pending={0} onNew={onNew} onOpenQueue={onOpenQueue}/>)
  expect(zero).toContain('Nuevo productor')
  expect(zero).not.toContain('cambio pendiente')
 })
 it('hace que Registros entre en Sin enviar, con un encabezado enfocable y borradores corregibles',()=>{
  const official=nuevo(),draft=nuevo()
  official.productor.nombre_completo='Persona sincronizada'
  draft.productor.nombre_completo='Persona del borrador'
  const pending:Task[]=[{uid:'local-user',id:'draft',created:15,
   data:{kind:'survey',value:draft},blocked:true,error:'Revisa la superficie',
   issue:{paso:1,field:'area_intervenida_ha',error:'Revisa la superficie'}}]
  const data={...VACIO,productores:[official.productor],parcelas:[official.parcela],evaluaciones:[official.evaluacion]}
  const html=renderToStaticMarkup(<RecordsView data={data} pending={pending} {...recordsActions} online={false} startInQueue/>)
  expect(html).toMatch(/<h2[^>]*tabindex="-1"[^>]*>Registros sin enviar<\/h2>/)
  expect(html).toMatch(/aria-pressed="true"[^>]*>Sin enviar/)
  expect(html).toContain('Persona del borrador')
  expect(html).toContain('Ir a corregir')
  expect(html).toContain('Revisa la superficie')
  expect(html).toContain('Sin conexión')
  expect(html).not.toContain('Persona sincronizada')
  const online=renderToStaticMarkup(<RecordsView data={data} pending={[]} {...recordsActions} startInQueue/>)
  expect(online).toContain('No hay cambios sin enviar en este dispositivo.')
  expect(online).toContain('Usa «Sincronizar»')
 })
 it('conserva la navegación normal sin duplicar Nuevo productor en los paneles',()=>{
  const normal=renderToStaticMarkup(<RecordsView data={VACIO} pending={[]} {...recordsActions}/>)
  expect(normal).toMatch(/aria-pressed="true"[^>]*>Todos/)
  expect(normal).not.toContain('Registros sin enviar')
  expect(normal).not.toContain('Nuevo productor')
  const matrix=renderToStaticMarkup(<Dashboard datos={VACIO} onEdit={noop} onPromote={noop}/>)
  expect(matrix).not.toMatch(/>\s*Nuevo productor\s*<\/button>/)
 })
})
