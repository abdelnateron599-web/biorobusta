import type {Productor,Territorio,TerritorioManual} from './types'

export const LONGITUD_TERRITORIO=120
const zona=(value:string)=>value.trim().replace(/\s+/g,' ')
export const claveTerritorio=(value:string)=>zona(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es')
export function limpiarTerritorioManual(t:TerritorioManual):TerritorioManual {
 return {...t,distrito:zona(t.distrito),corregimiento:zona(t.corregimiento),comunidad:zona(t.comunidad),lugar_poblado:t.lugar_poblado?zona(t.lugar_poblado)||null:null}
}
export function errorTerritorioManual(t:TerritorioManual) {
 if(!t.distrito.trim()||zona(t.distrito).length>LONGITUD_TERRITORIO)return {field:'distrito',error:'Escribe el distrito (hasta 120 caracteres).'}
 if(!t.corregimiento.trim()||zona(t.corregimiento).length>LONGITUD_TERRITORIO)return {field:'corregimiento',error:'Escribe el corregimiento (hasta 120 caracteres).'}
 const clean=limpiarTerritorioManual(t)
 if(!clean.comunidad.length||clean.comunidad.length>LONGITUD_TERRITORIO)
  return {field:'comunidad_manual',error:'Escribe el nombre de la comunidad (hasta 120 caracteres).'}
 if((clean.lugar_poblado?.length??0)>LONGITUD_TERRITORIO)
  return {field:'lugar_poblado_manual',error:'El lugar poblado admite hasta 120 caracteres.'}
 return null
}
export function ubicacionDeProductor(p:Productor|undefined,territorios:ReadonlyMap<string,Territorio>){
 if(p?.territorio_id)return territorios.get(p.territorio_id)
 const manual=p?.territorio_manual
 return manual&&!errorTerritorioManual(manual)?manual:undefined
}

export function resolverTerritorio(t:TerritorioManual,catalogo:Territorio[]){
 const campos=['distrito','corregimiento','comunidad','lugar_poblado'] as const
 if(!errorTerritorioManual(t)){
  const exactos=catalogo.filter(f=>campos.every(k=>claveTerritorio(t[k]??'')===claveTerritorio(f[k])))
  if(exactos.length===1&&exactos[0])return {territorio_id:exactos[0].id,territorio_manual:null}
  const distrito=catalogo.find(f=>claveTerritorio(f.distrito)===claveTerritorio(t.distrito))?.distrito??t.distrito
  const corregimiento=catalogo.find(f=>f.distrito===distrito&&claveTerritorio(f.corregimiento)===claveTerritorio(t.corregimiento))?.corregimiento??t.corregimiento
  t={...t,distrito,corregimiento}
 }
 return {territorio_id:null,territorio_manual:t}
}
