import * as Dialog from '@radix-ui/react-dialog'
import type {ReactNode} from 'react'
import {X} from 'lucide-react'
export function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 return <Dialog.Root open onOpenChange={open=>{if(!open)onClose()}}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-30 bg-black/45"/><Dialog.Content className="fixed z-40 top-[5%] left-1/2 max-h-[90vh] w-[min(94vw,44rem)] -translate-x-1/2 overflow-auto glass-surface brand-modal p-5" aria-describedby={undefined}><div className="mb-4 flex items-center justify-between gap-4"><Dialog.Title className="text-xl font-bold">{title}</Dialog.Title><Dialog.Close className="secondary" aria-label="Cerrar"><X size={18}/></Dialog.Close></div>{children}</Dialog.Content></Dialog.Portal></Dialog.Root>
}
