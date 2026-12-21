import {ArrowRight,CloudUpload,Plus} from 'lucide-react'

type Props={pending:number;onNew:()=>void;onOpenQueue:()=>void}
export function WorkspaceQuickActions({pending,onNew,onOpenQueue}:Props){
 return <div className="workspace-quick-actions" role="group" aria-label="Acciones rápidas">
  <button type="button" className="button workspace-quick-actions__new" onClick={onNew}>
   <Plus size={18} aria-hidden="true"/> Nuevo productor
  </button>
  {pending>0&&<button type="button" className="secondary workspace-quick-actions__pending" onClick={onOpenQueue}>
   <CloudUpload size={16} aria-hidden="true"/>
   <span>{pending} {pending===1?'cambio pendiente':'cambios pendientes'}</span>
   <ArrowRight size={14} aria-hidden="true" className="workspace-quick-actions__arrow"/>
  </button>}
 </div>
}
