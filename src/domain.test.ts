import {test,expect} from 'vitest'
import {aplicarConversion,cuadre,nuevo,validar} from './validation'
import type {Equivalencia} from './types'

const approvals:Equivalencia[]=[{id:'case',tipo_cafe:'cereza',unidad_nombre:'Lata',factor_a_quintales:0.4},{id:'case2',tipo_cafe:'oro',unidad_nombre:'Lata',factor_a_quintales:0.7}]
function expediente(){
 const f=nuevo()
 Object.assign(f.productor,{codigo_productor:'BIO-001',nombre_completo:'Productora ficticia',territorio_id:'test'})
 Object.assign(f.parcela,{codigo_parcela:'PAR-001',nombre_finca:'Finca ficticia'})
 Object.assign(f.evaluacion,{estado_validacion:'validado',eslabon_actual:'1_produccion_primaria',cosecha_cereza_qq:10,destino_venta_cereza_qq:6,destino_procesamiento_qq:2,destino_consumo_hogar_qq:1,destino_semilla_otros_qq:1,destino_perdidas_qq:0})
 return f
}
test('cuadre exige los cinco destinos explícitos y tolera hasta 0.01 qq',()=>{
 const f=expediente();expect(validar(f,approvals)).toBeNull()
 f.evaluacion.destino_perdidas_qq=0.01;expect(cuadre(f.evaluacion).balance).toBe(true)
 f.evaluacion.destino_perdidas_qq=0.011;expect(validar(f,approvals)?.paso).toBe(4)
 f.evaluacion.destino_perdidas_qq=null;expect(validar(f,approvals)?.paso).toBe(4)
})
test('conversión por estado preserva origen y no suma café comprado',()=>{
 const f=expediente();Object.assign(f.evaluacion,{unidad_original:'Lata',tipo_cafe_original:'cereza',cantidad_original:25,cafe_comprado_terceros_qq:8})
 const e=aplicarConversion(f.evaluacion,approvals)
 expect(e).toMatchObject({cosecha_cereza_qq:10,cantidad_original:25,unidad_original:'Lata',cafe_comprado_terceros_qq:8})
 expect(aplicarConversion({...e,factor_a_quintales:null,tipo_cafe_original:'oro'},approvals).cosecha_oro_qq).toBe(17.5)
 expect(aplicarConversion(e,[{...approvals[0]!,factor_a_quintales:0.8}]).cosecha_cereza_qq).toBe(10)
})
test('observación necesita nota y solo se acepta una hectárea',()=>{
 const f=expediente();f.evaluacion.estado_validacion='observado';expect(validar(f,approvals)?.paso).toBe(6)
 f.evaluacion.nota_auditoria='Revisar peso';expect(validar(f,approvals)).toBeNull()
 f.parcela.area_intervenida_ha=2;expect(validar(f,approvals)?.paso).toBe(1)
})
