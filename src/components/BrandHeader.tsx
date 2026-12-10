import { useState } from 'react'
import { Leaf, Sprout } from 'lucide-react'

const asset = (name: string) => import.meta.env.BASE_URL + 'logos/' + name

function BrandLogo({ group }: { group: 'project' | 'association' }) {
 const [failed, setFailed] = useState(false)
 const isProject = group === 'project'
 const name = isProject ? 'BioRobusta' : 'ACARO OBC'
 const Icon = isProject ? Sprout : Leaf
 return <div className={'brand-logo brand-logo--' + group}>
  {failed ? <span className="brand-logo__fallback"><Icon aria-hidden="true" size={19}/><span>{name}</span></span> :
   <img className="brand-logo__image object-contain" width={1920} height={1080}
    src={asset(isProject ? 'logo-biorural.png' : 'logo-acaro.png')}
    alt={isProject ? 'Proyecto BioRobusta' : 'ACARO OBC, Asociación Café Robusta'}
    onError={() => setFailed(true)} />}
 </div>
}

export function BrandHeader({context='Plataforma de seguimiento'}:{context?:string}) {
 return <header className="brand-header" aria-label="Identidad de BioRural y ACARO OBC">
  <div className="brand-header__inner">
   <div className="brand-lockup">
    <BrandLogo group="project"/>
    <span className="brand-lockup__divider" aria-hidden="true"/>
    <BrandLogo group="association"/>
   </div>
   <div className="brand-header__caption"><span>PROYECTO BIOROBUSTA</span><strong>{context}</strong></div>
  </div>
 </header>
}
