import type {Parcela} from './types'

export const RANGOS_SIEMBRA=[
 ['plantas_0_2_anios','renovadas_0_2_anios','0–2 años'],
 ['plantas_3_5_anios','renovadas_3_5_anios','3–5 años'],
 ['plantas_6_10_anios','renovadas_6_10_anios','6–10 años'],
 ['plantas_11_15_anios','renovadas_11_15_anios','11–15 años'],
 ['plantas_mas_15_anios','renovadas_mas_15_anios','Más de 15 años'],
] as const
export const MAX_PLANTAS_POR_RANGO=100_000
export const conteoPlantas=(n:number|null|undefined)=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=MAX_PLANTAS_POR_RANGO?n:0
export function resumenSiembras(h:Parcela){
 const declaradas=RANGOS_SIEMBRA.reduce((total,[s,r])=>total+conteoPlantas(h[s])+conteoPlantas(h[r]),0)
 const renovadas=RANGOS_SIEMBRA.some(([,r])=>h[r]!=null)
  ?RANGOS_SIEMBRA.reduce((total,[,r])=>total+conteoPlantas(h[r]),0):null
 return {declaradas,renovadas}
}
