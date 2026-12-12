import type {SurveyV2,Technology} from './surveyV2'
export type TipoEvaluacion='inicial'|'final'
export type Estado='borrador'|'observado'|'validado'
export type Rol='tecnico'|'coordinador'
export const ESLABONES=['1_produccion_primaria','2_postcosecha_beneficio','3_transformacion_tostado','4_comercializacion_agregacion'] as const
export type Eslabon=typeof ESLABONES[number]
export const ESLABON_LABEL:Record<Eslabon,string>={
 '1_produccion_primaria':'Producción primaria','2_postcosecha_beneficio':'Postcosecha y beneficio','3_transformacion_tostado':'Transformación','4_comercializacion_agregacion':'Comercialización directa',
}
export const TIPOS_CAFE=['cereza','pergamino','oro','tostado'] as const
export type TipoCafe=typeof TIPOS_CAFE[number]
export type Territorio={id:string;distrito:string;corregimiento:string;comunidad:string;lugar_poblado:string;activo?:boolean}
export type TerritorioManual={distrito:string;corregimiento:string;comunidad:string;lugar_poblado:string|null}
export type Equivalencia={id:string;unidad_nombre:string;tipo_cafe:TipoCafe;factor_a_quintales:number;activo?:boolean;fuente?:string}
export type NivelEstudios='sin_estudios'|'primaria'|'premedia'|'secundaria'|'universitario'|'maestria'|'doctorado'
export const SEXO_PRODUCTOR_LABEL={
 femenino:'Femenino',masculino:'Masculino',otra_respuesta:'Otra respuesta',prefiere_no_responder:'Prefiero no responder',
} as const
export type SexoProductor=keyof typeof SEXO_PRODUCTOR_LABEL|'intersexual' // Lectura de registros anteriores.
export type TipoBeneficiario='directo'|'indirecto'
export type Productor={tipo_beneficiario?:TipoBeneficiario|null;sexo?:SexoProductor|null;sexo_otro?:string|null;nivel_estudios?:NivelEstudios|null;tecnologia_v2?:Technology|null;id:string;codigo_productor:string;nombre_completo:string;telefono:string|null;correo:string|null;edad:number|null;anios_cultivando_robusta:number|null;territorio_id:string|null;territorio_manual?:TerritorioManual|null;pertenece_organizacion:boolean|null;organizacion_nombre:string|null;dependientes_economicos:number|null;created_at?:string;updated_at?:string}
export type Parcela={renovadas_0_2_anios?:number|null;renovadas_3_5_anios?:number|null;renovadas_6_10_anios?:number|null;renovadas_11_15_anios?:number|null;renovadas_mas_15_anios?:number|null;altitud_m?:number|null;id:string;productor_id:string;codigo_parcela:string;nombre_finca:string;superficie_total_finca_ha:number|null;superficie_total_cafe_ha:number|null;area_intervenida_ha:number;latitud:number|null;longitud:number|null;distancia_hileras_m:number|null;distancia_plantas_m:number|null;plantas_0_2_anios:number;plantas_3_5_anios:number;plantas_6_10_anios:number;plantas_11_15_anios:number;plantas_mas_15_anios:number;plantas_productivas_total?:number;servicios_basicos:Record<string,boolean|null>;eslabon_actual:Eslabon|null;updated_at?:string}
export type Evaluacion={
 encuesta_v2?:SurveyV2|null;foto_registro?:string|null;
 id:string;parcela_id:string;tipo_evaluacion:TipoEvaluacion;estado_validacion:Estado;revision:number;nota_auditoria:string|null;fecha_levantamiento:string;updated_at?:string;actualizado_por?:string;
 rango_sombra:string|null;especies_sombra:string[];tipo_abono:string|null;detalle_abonos:Record<string,string>;analisis_suelo_12m:boolean|null;analisis_suelo_nunca?:boolean|null;tiene_evaluacion_residuos?:boolean|null;adjunto_analisis_suelo?:string|null;adjunto_evaluacion_residuos?:string|null;grados_brix?:number|null;plagas_principales:string[];enfermedades_principales:string[];productos_control:string[];frecuencia_aplicacion:string|null;destino_pulpa:string|null;destino_aguas_mieles:string|null;conservacion_finca:string[];cambios_clima_3m:string[];
 usa_epp:boolean|null;elementos_epp:string[];capacitado_agroquimicos:boolean|null;tiene_botiquin:boolean|null;agua_potable_jornada:boolean|null;accidentes_12m:boolean|null;acceso_centro_salud:boolean|null;
 unidad_original:string|null;cantidad_original:number|null;tipo_cafe_original:TipoCafe|null;factor_a_quintales?:number|null;cosecha_cereza_qq:number|null;cosecha_pergamino_qq:number|null;cosecha_oro_qq:number|null;cosecha_tostado_qq?:number|null;cafe_comprado_terceros_qq:number|null;destino_venta_cereza_qq:number|null;destino_procesamiento_qq:number|null;destino_consumo_hogar_qq:number|null;destino_semilla_otros_qq:number|null;destino_perdidas_qq:number|null;
 mo_normal_familiar:number|null;mo_normal_contratada:number|null;mo_cosecha_familiar:number|null;mo_cosecha_contratada:number|null;jornales_familiares_sin_pago:number|null;costos_desglose:Record<string,number|null>;costo_monetario_total:number|null;ingresos_ventas_total:number|null;valor_autoconsumo_calculado:number|null;lleva_registros:boolean|null;acceso_credito:boolean|null;
 eslabon_actual:Eslabon|null;infraestructura_finca:string[];registro_sanitario_minsa:string|null;registro_mida?:string|null;documentos_legales:string[];nombre_marca:string|null;numero_registro:string|null;canal_venta_principal:string|null;mercado_actual:string|null;traba_subir_eslabon:string|null;asistencia_tecnica_12m:boolean|null;instituciones_asistencia:string[];capacitaciones_requeridas:string[];intervenciones_biorural:string[];estado_intervencion:string|null;
}
export type Bitacora={id:string;parcela_id:string;eslabon_anterior:Eslabon|null;eslabon_nuevo:Eslabon;evidencia_url:string|null;observacion:string|null;registrado_por:string;fecha_cambio:string}
export type DatosProyecto={productores:Productor[];parcelas:Parcela[];evaluaciones:Evaluacion[];territorios:Territorio[];equivalencias:Equivalencia[];bitacora:Bitacora[];meta:number}
export type ResumenPublico={cobertura:number|null;productividad:number|null;epp:number|null;cadenas:{label:string;total:number}[];distritos:{label:string;total:number}[]}
export type Expediente={adjuntosAnalisis?:Partial<Record<import('./analysisEvidence').AnalysisSlot,import('./analysisEvidence').AnalysisUpload|null>>;fotoRegistro?:{id:string;blob:Blob}|null;productor:Productor;parcela:Parcela;evaluacion:Evaluacion;actualizarMaestro:boolean}
export const VACIO:DatosProyecto={productores:[],parcelas:[],evaluaciones:[],territorios:[],equivalencias:[],bitacora:[],meta:0}
