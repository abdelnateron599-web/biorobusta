import {useId,type ReactNode} from 'react'
import {Compass,LockKeyhole} from 'lucide-react'

/* A local, decorative coffee-branch engraving. No map or telemetry is implied. */
function CoffeeEngraving() {
 const id=useId(), leafId=id+'-leaf',fruitId=id+'-fruit'
 const leaves=[
  [371,236,-133,1.06],[389,211,29,.96],[409,175,-128,.95],[421,150,19,.87],
  [430,115,-113,.79],[438,91,9,.73],[447,61,-64,.57],
 ] as const
 return <svg viewBox="0 0 600 350" className="origin-hero__art" focusable="false" aria-hidden="true">
  <defs>
   <g id={leafId}>
    <path d="M0 0Q40-45 127-15Q103-6 89 5Q36 30 0 0Z" fill="currentColor" fillOpacity=".13" stroke="currentColor" strokeWidth="1.05"/>
    <path d="M0 0Q54 6 127-15M31 1Q42-8 55-17M51 0Q64-10 74-19M69-3Q80-11 96-19M29 1Q42 6 56 13M52 0Q63 6 74 10M72-5Q82-1 93 2" fill="none" stroke="currentColor" strokeWidth=".75"/>
   </g>
   <g id={fruitId}>
    <ellipse rx="11" ry="13" transform="rotate(-24)" fill="#AB5147" stroke="#F4AC90" strokeWidth=".9"/>
    <path d="M-6-6q2-4 5-4M3 9l3 1" fill="none" stroke="#FFD5AC" strokeWidth="1" strokeLinecap="round"/>
   </g>
  </defs>
  <g fill="none" stroke="#a7b9a8" strokeWidth=".65" opacity=".23">
   {Array.from({length:16},(_,i)=><path key={i} transform={`translate(${i*12} ${i*5-63})`} d="M164 388C312 318 254 256 327 199S413 183 453 115S488 46 572 44S620-42 648-73"/>)}
  </g>
  <g transform="translate(0 5)" fill="none" stroke="#D7BF8C" strokeWidth="1" opacity=".48">
   <path d="M540 58h22m-11-11v22M299 294h20m-10-10v20M502 279h12m-6-6v12"/>
   <circle cx="551" cy="58" r="14" strokeDasharray="1 4"/>
  </g>
  <g color="#C6D5B8">
   <path d="M337 306C382 255 397 214 419 157Q434 114 447 62" stroke="currentColor" strokeWidth="2" fill="none"/>
   {leaves.map(([x,y,r,s],i)=><use key={x} href={'#'+leafId} opacity={i%2?.82:.96} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}/>)}
   <path d="M413 170q-28-2-36 15m25 12q19-7 35 6m-48 22q-19 0-26 11m68-117q17 2 23 11" stroke="currentColor" strokeWidth="1" fill="none"/>
  </g>
  <g opacity=".94">
   {[[376,186,.79],[389,190,1],[370,202,.78],[435,204,.87],[424,212,1],[446,213,.65],[363,236,.8],[376,243,.9],[453,132,.71]].map(([x,y,s],i)=><use key={i} href={'#'+fruitId} transform={`translate(${x} ${y}) scale(${s})`}/>)}
  </g>
 </svg>
}

export function OriginHero({kicker,title,description,stamp,action,variant='dashboard'}:{kicker:string;title:string;description:string;stamp:string;action?:ReactNode;variant?:'dashboard'|'public'|'login'}){
 const Icon=variant==='login'?LockKeyhole:Compass
 return <header className={'origin-hero origin-hero--'+variant}>
  <CoffeeEngraving/>
  <div className="origin-hero__copy">
   <p className="origin-hero__kicker"><span aria-hidden="true"/>{kicker}</p>
   <h1>{title}</h1>
   <p className="origin-hero__description">{description}</p>
   {action&&<div className="origin-hero__action">{action}</div>}
  </div>
  <div className="origin-hero__stamp"><Icon size={15} aria-hidden="true"/><span>{stamp}</span></div>
 </header>
}
