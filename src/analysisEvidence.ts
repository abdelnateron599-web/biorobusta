export const ANALYSIS_BUCKET='biorural-analisis'
export const ANALYSIS_FILES={
 adjunto_analisis_suelo:'Análisis de suelo',
 adjunto_evaluacion_residuos:'Evaluación de residuos',
} as const
export type AnalysisSlot=keyof typeof ANALYSIS_FILES
export type AnalysisUpload={id:string;blob:Blob;name:string}
export const analysisSlots=Object.keys(ANALYSIS_FILES) as AnalysisSlot[]
const extensions:Readonly<Record<string,string>>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}
export const analysisAccept=Object.keys(extensions).join(',')
export const analysisFileHint='JPG, PNG, WebP o PDF de hasta 5 MB.'
export function analysisExtension(file:Blob){
 return file.size>0&&file.size<=5*1024*1024&&Object.hasOwn(extensions,file.type)?extensions[file.type]:null
}
export const validBrix=(value:number|null|undefined)=>value==null||(Number.isFinite(value)&&value>=0&&value<=100)
