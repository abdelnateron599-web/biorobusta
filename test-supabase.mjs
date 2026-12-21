import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const pg = new PGlite();
try {
  await pg.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated, anon;
    create schema storage;
    create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1,'/'))[1:greatest(cardinality(string_to_array($1,'/'))-1,0)]$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),name text, unique (bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated,anon;
    grant select, insert on storage.objects to authenticated;
  `);
  await pg.exec(await fs.readFile(new URL('./supabase-base.sql',import.meta.url),'utf8'));
  const { rows:[{ definition }] } = await pg.query("select pg_get_functiondef('public.guardar_evaluacion(uuid,integer,jsonb)'::regprocedure) as definition");
  const crlf = definition.replace(/\n/g,'\r\n');
  await pg.exec(crlf);
  await pg.exec(await fs.readFile(new URL('./encuesta-v2.sql',import.meta.url),'utf8'));
  await pg.exec(await fs.readFile(new URL('./encuesta-v2.sql',import.meta.url),'utf8'));
  const fieldMigration=await fs.readFile(new URL('./validacion-campo.sql',import.meta.url),'utf8');
  await pg.exec(fieldMigration);
  await pg.exec(fieldMigration);
  const profileMigration=await fs.readFile(new URL('./perfil-productor.sql',import.meta.url),'utf8');
  await pg.exec(profileMigration);
  await pg.exec(profileMigration);
  const financialMigration=await fs.readFile(new URL('./proteccion-totales.sql',import.meta.url),'utf8');
  await pg.exec(financialMigration);
  await pg.exec(financialMigration);
  const sexMigration=await fs.readFile(new URL('./sexo-productor.sql',import.meta.url),'utf8');
  await pg.exec(sexMigration);
  await pg.exec(sexMigration);
  const registrationProfileMigration=await fs.readFile(new URL('./registro-v3-perfil.sql',import.meta.url),'utf8');
  await pg.exec(registrationProfileMigration);
  await pg.exec(registrationProfileMigration);
  const fieldSurvey = {
    answers:{otros_insumos_finca:['Semillas o plantones'],otros_insumos_detalle:null,
      canales_venta:['directo','asociacion'],canal_venta_otro:null,mercados_venta:['local','nacional'],
      eslabones_actividad:['1_produccion_primaria'],documentos_legales_otro:null},
    lots:[],movements:[],costs:[{id:'demo',lotId:'demo',operation:'Secado',state:'cereza',qq:143,rate:null,total:180}]
  };
  const validV2=async(v)=>(await pg.query('select biorural_privado.valida_encuesta_v2($1::jsonb) as ok',[JSON.stringify(v)])).rows[0].ok;
  assert.equal(await validV2(fieldSurvey),true);
  assert.equal(await validV2({...fieldSurvey,answers:{...fieldSurvey.answers,salud_privada:'rechazar'}}),false);
  assert.equal(await validV2({...fieldSurvey,costs:[{...fieldSurvey.costs[0],total:'180'}]}),false);
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
  await pg.query(`insert into auth.users values ($1),($2),($3)`,[id(1),id(2),id(3)]);
  await pg.query(`insert into public.proyecto_usuarios(user_id,rol) values ($1,'coordinador'),($2,'tecnico')`,[id(1),id(2)]);
  const assume=async (role,user='') => {
    await pg.exec('reset role; set role '+role);
    await pg.query(`select set_config('request.jwt.claim.sub',$1,false)`,[user]);
  };
  const one=async(sql,args)=> (await pg.query(sql,args)).rows[0];
  const fail=async(fn,code)=> { await assert.rejects(fn, e=> e.code === code,code); };
  const put=async(key,rev,data) => (await one('select public.guardar_evaluacion($1,$2,$3::jsonb) as e',[key,rev,JSON.stringify(data)])).e;
  await assume('anon');
  assert.equal((await one('select public.resumen_publico() p')).p.cobertura,0);
  await fail(()=>one('select * from public.productores'),'42501');
  await fail(()=>put(id(31),0,{}),'42501');
  await assume('authenticated',id(3));
  assert.equal((await pg.query('select * from public.productores')).rows.length,0);
  await fail(()=>put(id(31),0,{}),'42501');
  await assume('authenticated',id(1));
  await pg.query(`insert into public.catalogos_territorio (id,distrito,corregimiento,comunidad,lugar_poblado) values ($1,'Distrito prueba','Corr. prueba','Comunidad ficticia','Lugar ficticio')`,[id(81)]);
  await pg.query(`insert into public.catalogos_equivalencias (unidad_nombre,tipo_cafe,factor_a_quintales,fuente) values ('Lata ensayo','cereza',0.1,'Factor sintético de prueba')`);
  await assume('authenticated',id(2));
  await fail(()=>pg.query(`insert into public.catalogos_equivalencias(unidad_nombre,tipo_cafe,factor_a_quintales) values('Ensayo','cereza',1)`),'42501');
  const create=async n=>{
    await pg.query(`insert into public.productores(id,codigo_productor,nombre_completo,territorio_id) values ($1,$2,$3,$4)`,[id(10+n), 'BIO-00'+n,'Dato ficticio '+n,id(81)]);
    await pg.query(`insert into public.parcelas_biorural(id,productor_id,codigo_parcela) values ($1,$2,$3)`,[id(20+n),id(10+n),'BIO-P00'+n]);
  };
  await create(1);
  const readSex=async()=>(await one('select sexo from public.productores where id=$1',[id(11)])).sexo;
  assert.equal(await readSex(),null);
  for(const sex of ['femenino','masculino','intersexual','otra_respuesta','prefiere_no_responder']){
    await pg.query('update public.productores set sexo=$1 where id=$2',[sex,id(11)]);
    assert.equal(await readSex(),sex);
  }
  await fail(()=>pg.query('update public.productores set sexo=$1 where id=$2',['texto libre',id(11)]),'23514');
  await fail(()=>pg.query('update public.productores set sexo_otro=$1 where id=$2',['Detalle ficticio',id(11)]),'23514');
  await pg.query('update public.productores set sexo=$1,sexo_otro=$2 where id=$3',['otra_respuesta','Detalle ficticio',id(11)]);
  assert.equal((await one('select sexo_otro from public.productores where id=$1',[id(11)])).sexo_otro,'Detalle ficticio');
  await fail(()=>pg.query('update public.productores set sexo_otro=$1 where id=$2',['x'.repeat(241),id(11)]),'23514');
  await pg.query('update public.productores set sexo=$1,sexo_otro=null where id=$2',['prefiere_no_responder',id(11)]);
  await pg.query('update public.productores set nombre_completo=$1 where id=$2',['Dato ficticio 1',id(11)]);
  assert.equal(await readSex(),'prefiere_no_responder');
  assert.equal((await one('select tipo_beneficiario from public.productores where id=$1',[id(11)])).tipo_beneficiario,null);
  for (const tipo of ['directo','indirecto']){
    await pg.query('update public.productores set tipo_beneficiario=$1 where id=$2',[tipo,id(11)]);
    assert.equal((await one('select tipo_beneficiario from public.productores where id=$1',[id(11)])).tipo_beneficiario,tipo);
  }
  await fail(()=>pg.query('update public.productores set tipo_beneficiario=$1 where id=$2',['socio',id(11)]),'23514');
  await assume('anon');
  await fail(()=>one('select sexo from public.productores'),'42501');
  assert.doesNotMatch(JSON.stringify((await one('select public.resumen_publico() p')).p),/"sexo"|prefiere_no_responder/);
  await assume('authenticated',id(3));
  assert.equal(await one('select sexo from public.productores where id=$1',[id(11)]),undefined);
  await assume('authenticated',id(2));
  await pg.query('update public.productores set sexo=null where id=$1',[id(11)]);
  assert.equal(await readSex(),null);
  await pg.query('update public.parcelas_biorural set plantas_0_2_anios=200 where id=$1',[id(21)]);
  await pg.exec('reset role');
  const plantMigration=await fs.readFile(new URL('./plantas-renovadas.sql',import.meta.url),'utf8');
  await pg.exec(plantMigration);
  await pg.exec(plantMigration);
  const soilMigration=await fs.readFile(new URL('./analisis-suelo.sql',import.meta.url),'utf8');
  await pg.exec(soilMigration);
  await pg.exec(soilMigration);
  const residuesMigration=await fs.readFile(new URL('./evaluacion-residuos.sql',import.meta.url),'utf8');
  await pg.exec(residuesMigration);
  await pg.exec(residuesMigration);
  const evidenceMigration=await fs.readFile(new URL('./adjuntos-brix.sql',import.meta.url),'utf8');
  await pg.exec(evidenceMigration);
  await pg.exec(evidenceMigration);
  const analysisBucket=await one("select public, file_size_limit, allowed_mime_types from storage.buckets where id='biorural-analisis'");
  assert.deepEqual(analysisBucket,{public:false,file_size_limit:5242880,allowed_mime_types:['image/jpeg','image/png','image/webp','application/pdf']});
  await assume('authenticated',id(2));
  const counts=()=>one('select plantas_0_2_anios as siembra,renovadas_0_2_anios as renovadas,plantas_0_2_anios+coalesce(renovadas_0_2_anios,0) as subtotal from public.parcelas_biorural where id=$1',[id(21)]);
  assert.deepEqual(await counts(),{siembra:200,renovadas:null,subtotal:200});
  await pg.query('update public.parcelas_biorural set renovadas_0_2_anios=50 where id=$1',[id(21)]);
  assert.deepEqual(await counts(),{siembra:200,renovadas:50,subtotal:250});
  await fail(()=>pg.query('update public.parcelas_biorural set renovadas_11_15_anios=-1 where id=$1',[id(21)]),'23514');
  await fail(()=>pg.query('update public.parcelas_biorural set renovadas_mas_15_anios=100001 where id=$1',[id(21)]),'23514');
  await pg.query('update public.parcelas_biorural set nombre_finca=$2 where id=$1',[id(21),'Parcela ficticia']);
  assert.equal((await counts()).renovadas,50);
  await assume('anon');
  await fail(()=>one('select renovadas_0_2_anios from public.parcelas_biorural'),'42501');
  await assume('authenticated',id(2));
  const start={parcela_id:id(21),tipo_evaluacion:'inicial',estado_validacion:'validado',fecha_levantamiento:'2026-12-09',
    unidad_original:'Lata ensayo',tipo_cafe_original:'cereza',cantidad_original:100,
    destino_venta_cereza_qq:6,destino_procesamiento_qq:4,destino_consumo_hogar_qq:0,destino_semilla_otros_qq:0,destino_perdidas_qq:0,cafe_comprado_terceros_qq:9,eslabon_actual:'1_produccion_primaria',
    costos_desglose:{insumos:0,otros:null},usa_epp:true};
  await fail(()=>put(id(31),0,{...start,destino_venta_cereza_qq:5}),'23514');
  await fail(()=>put(id(31),0,{...start,destino_perdidas_qq:null}),'23514');
  await fail(()=>put(id(31),0,{...start,destino_perdidas_qq:0.010001}),'23514');
  await fail(()=>put(id(31),0,{...start,estado_validacion:'observado'}),'23514');
  await fail(()=>put(id(31),0,{...start,unidad_original:'Unidad inexistente'}),'23514');
  const v=await put(id(31),0,start);
  assert.equal(v.revision,1);
  assert.equal(v.cosecha_cereza_qq,10);
  assert.equal(v.cafe_comprado_terceros_qq,9);
  assert.equal(v.costo_monetario_total,0);
  assert.equal(v.actualizado_por,id(2));
  assert.equal((await put(id(31),0,start)).revision,1);
  assert.equal((await pg.query('select * from public.auditoria_evaluaciones')).rows.length,1);
  await fail(()=>put(id(31),0,{...start,eslabon_actual:'2_postcosecha_beneficio'}),'40001');
  await fail(()=>put(id(32),0,start),'23505');
  await fail(()=>put(id(33),0,{...start,tipo_evaluacion:'intermedia'}),'22P02');
  await fail(()=>pg.query('update public.evaluaciones_parcela set revision=9'),'42501');
  await fail(()=>pg.query('update public.parcelas_biorural set area_intervenida_ha=2'),'23514');
  await fail(()=>pg.query(`update public.parcelas_biorural set eslabon_actual='2_postcosecha_beneficio'`),'42501');
  await assume('authenticated',id(1));
  await pg.query("update public.catalogos_equivalencias set factor_a_quintales=0.2 where unidad_nombre='Lata ensayo'");
  await assume('authenticated',id(2));
  const v2=await put(id(31),1,{nota_auditoria:'Corrección sin cambio de origen'});
  assert.equal(v2.revision,2);
  assert.equal(v2.factor_a_quintales,0.1);
  assert.equal(v2.cosecha_cereza_qq,10);
  assert.equal((await pg.query('select * from public.auditoria_evaluaciones')).rows.length,2);
  const ev=id(2)+'/'+id(81)+'.jpg';
  await pg.query("insert into storage.objects(bucket_id,name) values ('biorural-evidencias',$1)",[ev]);
  await pg.query(`insert into public.bitacora_cadena_valor(parcela_id,eslabon_nuevo,evidencia_url,observacion) values ($1,'2_postcosecha_beneficio',$2,'Cambio ficticio con evidencia de ensayo')`,[id(21),ev]);
  assert.equal((await one('select eslabon_anterior from public.bitacora_cadena_valor')).eslabon_anterior,'1_produccion_primaria');
  assert.equal((await one('select eslabon_actual from public.parcelas_biorural')).eslabon_actual,'2_postcosecha_beneficio');
  await fail(()=>pg.query(`insert into public.bitacora_cadena_valor(parcela_id,eslabon_nuevo,evidencia_url,observacion) values ($1,'3_transformacion_tostado',$2,'Sin respaldo')`,[id(21),id(2)+'/'+id(88)+'.jpg']),'23514');
  await assume('anon');
  assert.equal((await one('select public.resumen_publico() p')).p.cobertura,null);
  await assume('authenticated',id(2));
  for(let n=2;n<=5;n++) {
    await create(n);
    await put(id(33+n),0,{...start,parcela_id:id(20+n),unidad_original:'Quintal',cantidad_original:10,usa_epp:n!==5});
  }
  await assume('anon');
  const summary=(await one('select public.resumen_publico() p')).p;
  assert.equal(summary.cobertura,5);
  assert.equal(summary.productividad,10);
  assert.deepEqual(summary.cadenas,[]); // 4 + 1 could otherwise leak a suppressed group by subtraction.
  assert.deepEqual(summary.distritos,[{label:'Distrito prueba',total:5}]);
  assert.equal(summary.epp,null);
  assert.equal(JSON.stringify(summary).includes('Dato ficticio'),false);
  await assume('authenticated',id(2));
  assert.equal((await one('select public.encuesta_salud_habilitada() as habilitada')).habilitada,false);
  await fail(()=>one("select public.guardar_salud_encuesta($1,'Hace un año',ARRAY['Diabetes'],true)",[id(31)]),'42501');
  await fail(()=>one('select * from biorural_privado.salud_v2'),'42501');
  await pg.query('update public.productores set tecnologia_v2=$1 where id=$2',[JSON.stringify({dispositivos:['Tableta'],horas:2}),id(11)]);
  await pg.query('update public.parcelas_biorural set altitud_m=$1 where id=$2',[315,id(21)]);
  const photo=id(2)+'/'+id(31)+'/'+id(82)+'.jpg';
  await pg.query("insert into storage.objects(bucket_id,name) values('biorural-registros',$1)",[photo]);
  for(const level of ['sin_estudios','primaria','premedia','secundaria','universitario','maestria','doctorado',null]){
    await pg.query('update public.productores set nivel_estudios=$1 where id=$2',[level,id(11)]);
    assert.equal((await one('select nivel_estudios from public.productores where id=$1',[id(11)])).nivel_estudios,level);
  }
  await fail(()=>pg.query("update public.productores set nivel_estudios='libre' where id=$1",[id(11)]),'23514');
  const questionnaire={answers:{clima_ultimo_anio:'Caso ficticio',carne_blanco:false,carne_verde:true},lots:[],movements:[],costs:[]};
  const revised=await put(id(31),2,{encuesta_v2:questionnaire,foto_registro:photo});
  assert.deepEqual(revised.encuesta_v2,questionnaire);assert.equal(revised.foto_registro,photo);
  assert.equal((await put(id(31),2,{encuesta_v2:questionnaire,foto_registro:photo})).revision,3);
  await fail(()=>put(id(31),3,{encuesta_v2:{...questionnaire,answers:{...questionnaire.answers,diagnosticos:['No permitido']}}}),'23514');
  await fail(()=>put(id(31),3,{encuesta_v2:{...questionnaire,answers:{...questionnaire.answers,carne_blanco:'Sí'}}}),'23514');
  await fail(()=>put(id(31),3,{foto_registro:id(1)+'/'+id(31)+'/'+id(82)+'.jpg'}),'23514');
  await assume('authenticated',id(1));
  await fail(()=>one("select public.guardar_salud_encuesta($1,'Hace un año',ARRAY['Diabetes'],true)",[id(31)]),'42501');
  await pg.exec("reset role; update biorural_privado.config_salud_v2 set habilitada=true,referencia_aviso='AVISO FICTICIO' where id;");
  await assume('authenticated',id(1));
  assert.equal((await one('select public.encuesta_salud_habilitada() as habilitada')).habilitada,true);
  await one("select public.guardar_salud_encuesta($1,'Hace un año',ARRAY['Diabetes'],true)",[id(31)]);
  await one("select public.guardar_salud_encuesta($1,'Hace menos de un año',ARRAY['Diabetes','Hipertensión','Cáncer','Otros'],true)",[id(31)]);
  await fail(()=>one("select public.guardar_salud_encuesta($1,'Hace menos de un año',ARRAY['Otros','Ninguna'],true)",[id(31)]),'23514');
  await fail(()=>one("select public.guardar_salud_encuesta($1,'Hace más de un año',ARRAY['Otros','Otros'],true)",[id(31)]),'23514');
  await one("select public.guardar_salud_encuesta($1,'no_12m',ARRAY['Diabetes','Hipertensión','Cáncer'],true)",[id(31)]);
  await pg.exec('reset role');
  const reserved=await one('select ultima_atencion,diagnosticos from biorural_privado.salud_v2 where evaluacion_id=$1',[id(31)]);
  assert.equal(reserved.ultima_atencion,'no_12m');
  assert.deepEqual(reserved.diagnosticos,['Diabetes','Hipertensión','Cáncer']);
  await assume('authenticated',id(1));
  assert.equal(JSON.stringify(await one('select to_jsonb(e) as e from public.evaluaciones_parcela e where e.id=$1',[id(31)])).includes('Diabetes'),false);
  await one('select public.guardar_salud_encuesta($1,null,ARRAY[]::text[],false)',[id(31)]);
  await pg.exec('reset role');
  assert.equal((await one('select count(*)::int total from biorural_privado.salud_v2')).total,0);
  await assume('anon');
  await fail(()=>one('select * from storage.objects'),'42501');
  const publicText=JSON.stringify((await one('select public.resumen_publico() p')).p);
  for(const key of ['nivel_estudios','carne_blanco','carne_verde','Diabetes','diagnosticos','ultima_atencion'])assert.equal(publicText.includes(key),false);
  await fail(()=>one('select public.encuesta_salud_habilitada()'),'42501');
  // Legacy and cached-client tests use unrelated existing farms and otherwise empty final cuts.
  await assume('authenticated',id(2));
  const dry={id:'secado',lotId:'lote',operation:'Secado',state:'cereza',qq:4,rate:null,total:180};
  const lot={id:'lote',code:'LOT-001',route:'natural',weights:{}};
  const sale={id:'venta',lotId:'directa',stage:'entrada',outlet:'Venta',weight:{amount:2,unit:'Quintal',status:'medido',factor:1},price:200,destination:'Comprador ficticio'};
  const enc=(answers={},costs=[dry],movements=[sale])=>({answers,lots:[lot],costs,movements});
  let suelo=await put(id(73),0,{parcela_id:id(24),tipo_evaluacion:'final'});
  assert.equal(suelo.analisis_suelo_12m,null);
  assert.equal(suelo.analisis_suelo_nunca,null);
  suelo=await put(id(73),1,{analisis_suelo_12m:false,analisis_suelo_nunca:true});
  assert.equal(suelo.analisis_suelo_nunca,true);
  suelo=await put(id(73),2,{nota_auditoria:'Edición anterior sin el campo nuevo'});
  assert.equal(suelo.analisis_suelo_nunca,true);
  suelo=await put(id(73),3,{analisis_suelo_12m:true});
  assert.equal(suelo.analisis_suelo_12m,true);
  assert.equal(suelo.analisis_suelo_nunca,null);
  suelo=await put(id(73),4,{analisis_suelo_12m:false});
  assert.equal(suelo.analisis_suelo_nunca,null);
  const conservacion=['Barreras vivas','Barreras muertas'];
  suelo=await put(id(73),5,{conservacion_finca:conservacion});
  assert.deepEqual(suelo.conservacion_finca,conservacion);
  assert.equal(suelo.tiene_evaluacion_residuos,null);
  suelo=await put(id(73),6,{tiene_evaluacion_residuos:true});
  assert.equal(suelo.tiene_evaluacion_residuos,true);
  suelo=await put(id(73),7,{nota_auditoria:'Cliente sin la pregunta de residuos'});
  assert.equal(suelo.tiene_evaluacion_residuos,true);
  suelo=await put(id(73),8,{tiene_evaluacion_residuos:false});
  assert.equal(suelo.tiene_evaluacion_residuos,false);
  suelo=await put(id(73),9,{tiene_evaluacion_residuos:null});
  assert.equal(suelo.tiene_evaluacion_residuos,null);
  assert.equal(suelo.grados_brix,null);
  const soilPath=id(2)+'/'+id(73)+'/adjunto_analisis_suelo/'+id(801)+'.pdf';
  const residuePath=id(2)+'/'+id(73)+'/adjunto_evaluacion_residuos/'+id(802)+'.jpg';
  const insertAnalysis=path=>pg.query("insert into storage.objects(bucket_id,name) values ('biorural-analisis',$1)",[path]);
  await fail(()=>insertAnalysis(soilPath.replace(id(2),id(3))),'42501');
  await insertAnalysis(soilPath);await insertAnalysis(residuePath);
  await fail(()=>put(id(73),10,{adjunto_analisis_suelo:residuePath}),'23514');
  await fail(()=>put(id(73),10,{adjunto_analisis_suelo:soilPath.replace(id(801),id(899))}),'23514');
  for(const grados_brix of [-0.01,100.01,'NaN'])await fail(()=>put(id(73),10,{grados_brix}),'23514');
  suelo=await put(id(73),10,{adjunto_analisis_suelo:soilPath,adjunto_evaluacion_residuos:residuePath,grados_brix:17.8});
  assert.equal(suelo.adjunto_analisis_suelo,soilPath);
  assert.equal(suelo.adjunto_evaluacion_residuos,residuePath);
  assert.equal(suelo.grados_brix,17.8);
  suelo=await put(id(73),11,{nota_auditoria:'Edición desde app anterior'});
  assert.equal(suelo.adjunto_analisis_suelo,soilPath);assert.equal(suelo.adjunto_evaluacion_residuos,residuePath);assert.equal(suelo.grados_brix,17.8);
  suelo=await put(id(73),12,{grados_brix:0});assert.equal(suelo.grados_brix,0);
  suelo=await put(id(73),13,{grados_brix:100});assert.equal(suelo.grados_brix,100);
  await assume('authenticated',id(3));
  assert.deepEqual((await pg.query("select name from storage.objects where bucket_id='biorural-analisis'")).rows,[]);
  await assume('anon');
  await fail(()=>one('select adjunto_analisis_suelo from public.evaluaciones_parcela'),'42501');
  assert.doesNotMatch(JSON.stringify((await one('select public.resumen_publico() p')).p),/adjunto_analisis_suelo|adjunto_evaluacion_residuos|grados_brix/);
  await fail(()=>one('select tiene_evaluacion_residuos from public.evaluaciones_parcela'),'42501');
  assert.doesNotMatch(JSON.stringify((await one('select public.resumen_publico() p')).p),/tiene_evaluacion_residuos/);
  await assume('authenticated',id(2));
  await put(id(71),0,{parcela_id:id(22),tipo_evaluacion:'final',costos_desglose:{insumos:10,procesamiento_secado:150,empaque:40,transporte:20},ingresos_ventas_total:1000,destino_venta_cereza_qq:2});
  let fin=await put(id(71),1,{encuesta_v2:enc(),costos_desglose:{insumos:10,procesamiento_secado:180,empaque:null,transporte:20},ingresos_ventas_total:400});
  assert.equal(fin.costo_monetario_total,220);assert.equal(fin.ingresos_ventas_total,1000);
  assert.deepEqual(fin.costos_desglose,{insumos:10,procesamiento_secado:150,empaque:40,transporte:20});
  assert.equal(fin.encuesta_v2.answers.conciliacion_ventas,'conservar');
  fin=await put(id(71),2,{encuesta_v2:enc({conciliacion_revision:2,conciliacion_procesamiento:'detalle',conciliacion_ventas:'detalle'})});
  assert.equal(fin.costo_monetario_total,250);assert.equal(fin.ingresos_ventas_total,400);
  // The installed-but-cached app may copy the previous mode and revision. It may not
  // replace previously confirmed totals with new, completed but partial lines.
  fin=await put(id(71),3,{encuesta_v2:enc(fin.encuesta_v2.answers,[{...dry,total:20}],[{...sale,price:20}]),costos_desglose:{procesamiento_secado:20},ingresos_ventas_total:40});
  assert.equal(fin.costo_monetario_total,250);assert.equal(fin.ingresos_ventas_total,400);
  fin=await put(id(71),4,{encuesta_v2:enc({conciliacion_revision:4,conciliacion_procesamiento:'detalle',conciliacion_ventas:'detalle'},[],[{...sale,price:null}]),costos_desglose:{procesamiento_secado:null},ingresos_ventas_total:null});
  assert.equal(fin.costo_monetario_total,250);assert.equal(fin.ingresos_ventas_total,400);
  assert.equal(fin.encuesta_v2.answers.conciliacion_procesamiento,'conservar');
  fin=await put(id(71),5,{destino_venta_cereza_qq:0,encuesta_v2:enc({conciliacion_revision:5,conciliacion_procesamiento:'cero',conciliacion_ventas:'cero'},[],[])});
  assert.equal(fin.costo_monetario_total,70);assert.equal(fin.ingresos_ventas_total,0);
  await put(id(72),0,{parcela_id:id(23),tipo_evaluacion:'final',costo_monetario_total:220});
  fin=await put(id(72),1,{encuesta_v2:enc({},[],[]),costos_desglose:{},costo_monetario_total:null,nota_auditoria:'Cambio ajeno a costos'});
  assert.equal(fin.costo_monetario_total,220);
  fin=await put(id(72),2,{encuesta_v2:enc({conciliacion_procesamiento:'detalle'},[dry],[]),costos_desglose:{insumos:15}});
  assert.equal(fin.costo_monetario_total,220);assert.equal(fin.costos_desglose.procesamiento_secado,180);
  fin=await put(id(72),3,{encuesta_v2:enc({conciliacion_revision:3,conciliacion_total_costos:'detalle',conciliacion_procesamiento:'detalle'},[dry],[])});
  assert.equal(fin.costo_monetario_total,195);
  await assume('anon');
  await fail(()=>put(id(71),5,{encuesta_v2:enc()}),'42501');
  await pg.exec('reset role');
  const inputsMigration=await fs.readFile(new URL('./insumos-aplicacion.sql',import.meta.url),'utf8');
  await pg.exec(inputsMigration); await pg.exec(inputsMigration);
  const inputAnswers={insumos_frecuencia_organico:'Trimestral',insumos_frecuencia_quimico:'Mensual',
    insumos_aplica_plagas:true,insumos_productos_plagas:['Producto P'],insumos_frecuencia_plagas:'Quincenal',
    insumos_aplica_enfermedades:true,insumos_productos_enfermedades:['Producto E'],insumos_frecuencia_enfermedades:'Cuatrimestral'};
  assert.equal(await validV2(enc(inputAnswers,[],[])),true);
  assert.equal(await validV2(enc({insumos_frecuencia_organico:'Incorrecta'},[],[])),false);
  assert.equal(await validV2(enc({insumos_aplica_plagas:true,insumos_productos_plagas:[87]},[],[])),false);
  assert.equal(await validV2(enc({insumos_aplica_plagas:false,insumos_productos_plagas:['Incompatible']},[],[])),false);
  assert.equal(await validV2(enc({salud_privada:'sigue restringido'},[],[])),false);
  await assume('authenticated',id(2));
  let inputs=await put(id(73),14,{tipo_abono:'ambos',productos_control:['Producto anterior'],
    frecuencia_aplicacion:'Semanal',encuesta_v2:enc(inputAnswers,[],[])});
  for(const [key,value] of Object.entries(inputAnswers))assert.deepEqual(inputs.encuesta_v2.answers[key],value);
  inputs=await put(id(73),15,{nota_auditoria:'Cliente sin frecuencias separadas',encuesta_v2:enc({},[],[])});
  assert.equal(inputs.encuesta_v2.answers.insumos_frecuencia_organico,'Trimestral');
  assert.deepEqual(inputs.encuesta_v2.answers.insumos_productos_plagas,['Producto P']);
  inputs=await put(id(73),16,{encuesta_v2:enc({...inputs.encuesta_v2.answers,
    insumos_aplica_plagas:false,insumos_productos_plagas:null,insumos_frecuencia_plagas:null},[],[])});
  assert.equal(inputs.encuesta_v2.answers.insumos_productos_plagas,null);
  assert.deepEqual(inputs.encuesta_v2.answers.insumos_productos_enfermedades,['Producto E']);
  assert.deepEqual(inputs.productos_control,['Producto anterior']);
  assert.equal(inputs.frecuencia_aplicacion,'Semanal');
  await assume('anon');
  assert.doesNotMatch(JSON.stringify((await one('select public.resumen_publico() p')).p),/insumos_frecuencia_organico|Producto anterior|Producto E/);
  // A field technician can write an uncatalogued community in the producer record,
  // but cannot change the shared catalog or publish that text.
  await pg.exec('reset role');
  const territorioMigration=await fs.readFile(new URL('./territorio-manual.sql',import.meta.url),'utf8');
  await pg.exec(territorioMigration);
  await pg.exec(territorioMigration);
  await assume('authenticated',id(2));
  const manual={distrito:'Distrito prueba',corregimiento:'Corr. prueba',comunidad:'San Antonio número 2 (ensayo)',lugar_poblado:null};
  const addManual=(x,territory=null)=>pg.query('insert into public.productores(id,codigo_productor,nombre_completo,territorio_manual,territorio_id) values ($1,$2,$3,$4,$5)',[id(931),'PRO-931','Productor ficticio',JSON.stringify(x),territory]);
  await fail(()=>addManual({...manual,corregimiento:'   '}),'23514');
  await fail(()=>addManual({...manual,comunidad:'  '}),'23514');
  await fail(()=>addManual({...manual,lugar_poblado:'x'.repeat(121)}),'23514');
  await fail(()=>addManual({...manual,lugar_poblado:55}),'23514');
  await fail(()=>addManual({...manual,campo_inesperado:'x'}),'23514');
  await fail(()=>addManual(manual,id(81)),'23514');
  const catalogoPrevio=(await pg.query('select * from public.catalogos_territorio')).rows;
  await addManual({...manual,distrito:'Distrito fuera de catálogo',corregimiento:'Corregimiento fuera de catálogo'});
  await pg.query('update public.productores set territorio_manual=$1 where id=$2',[JSON.stringify(manual),id(931)]);
  assert.deepEqual((await one('select territorio_id,territorio_manual from public.productores where id=$1',[id(931)])),{territorio_id:null,territorio_manual:manual});
  await pg.query('insert into public.parcelas_biorural(id,productor_id,codigo_parcela) values ($1,$2,$3)',[id(932),id(931),'PAR-931']);
  assert.equal((await put(id(933),0,{...start,parcela_id:id(932),unidad_original:'Quintal',cantidad_original:10})).estado_validacion,'validado');
  assert.deepEqual((await pg.query('select * from public.catalogos_territorio')).rows,catalogoPrevio);
  await assume('authenticated',id(3));
  assert.equal(await one('select territorio_manual from public.productores where id=$1',[id(931)]),undefined);
  await assume('anon');
  await fail(()=>one('select territorio_manual from public.productores'),'42501');
  const manualPublic=(await one('select public.resumen_publico() p')).p;
  assert.doesNotMatch(JSON.stringify(manualPublic),/territorio_manual|San Antonio/);
  assert.deepEqual(manualPublic.distritos,[{label:'Distrito prueba',total:6}]);
  await pg.exec('reset role');
  const healthIntegration=await fs.readFile(new URL('./salud-guardado-reservado.sql',import.meta.url),'utf8');
  await pg.exec(healthIntegration);
  await pg.exec(healthIntegration);
  const saveReserved=(rev,conditions,notice='AVISO FICTICIO')=>one(
    "select public.guardar_evaluacion_con_salud($1,$2,'{}'::jsonb,'si_12m',$3,$4) as e",
    [id(933),rev,conditions,notice]);
  await assume('authenticated',id(1));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,null);
  await fail(()=>saveReserved(1,['Cáncer']),'42501'); // Coordinación sin autorización específica.
  await fail(()=>one("select public.guardar_salud_encuesta($1,'si_12m',ARRAY['Diabetes'],true)",[id(933)]),'42501');
  await pg.exec('reset role');
  await pg.query('insert into biorural_privado.operadores_salud(user_id) values ($1)',[id(1)]);
  await assume('authenticated',id(1));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,'AVISO FICTICIO');
  await fail(()=>saveReserved(1,['Diabetes'],'AVISO ANTERIOR'),'42501');
  await fail(()=>saveReserved(1,['Diabetes','Ninguna']),'23514');
  assert.equal((await one('select revision from public.evaluaciones_parcela where id=$1',[id(933)])).revision,1);
  const savedPrivate=(await saveReserved(1,['Diabetes'])).e;
  assert.equal(savedPrivate.revision,2);
  assert.doesNotMatch(JSON.stringify(savedPrivate),/Diabetes|diagnosticos|ultima_atencion/);
  await fail(()=>one('select * from biorural_privado.salud_v2'),'42501');
  await pg.exec('reset role');
  assert.equal((await one('select ultima_atencion from biorural_privado.salud_v2 where evaluacion_id=$1',[id(933)])).ultima_atencion,'si_12m');
  await assume('authenticated',id(2));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,null);
  await fail(()=>saveReserved(2,['Cáncer']),'42501');
  await pg.exec('reset role');
  await pg.query('insert into biorural_privado.operadores_salud(user_id) values ($1)',[id(2)]);
  await assume('authenticated',id(2));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,'AVISO FICTICIO');
  await pg.exec('reset role');
  await pg.query('update biorural_privado.config_salud_v2 set retencion_indefinida=true where id');
  await assume('authenticated',id(2));
  assert.equal((await saveReserved(2,['Diabetes'])).e.revision,3);
  await fail(()=>one('select public.retirar_salud_registro($1)',[id(933)]),'42501');
  await fail(()=>one('select * from biorural_privado.salud_v2'),'42501');
  await pg.exec('reset role');
  assert.equal((await one("select conservar_hasta = 'infinity'::timestamptz as sin_vencimiento from biorural_privado.salud_v2 where evaluacion_id=$1",[id(933)])).sin_vencimiento,true);
  await pg.query('update public.proyecto_usuarios set activo=false where user_id=$1',[id(2)]);
  await assume('authenticated',id(2));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,null);
  await fail(()=>saveReserved(3,['Cáncer']),'42501');
  await assume('authenticated',id(1));
  await one('select public.retirar_salud_registro($1)',[id(933)]);
  await pg.exec('reset role');
  assert.equal((await one('select count(*)::int as total from biorural_privado.salud_v2')).total,0);
  await assume('anon');
  await fail(()=>one('select public.aviso_salud_registro()'),'42501');
  await pg.exec('reset role');
  const aguaMigration=await fs.readFile(new URL('./agua-finca.sql',import.meta.url),'utf8');
  await pg.exec(aguaMigration);
  await pg.exec(aguaMigration);
  for(const disponibilidad_agua of ['todo_el_anio','falta_en_algun_momento',null]){
    assert.equal(await validV2({...fieldSurvey,answers:{...fieldSurvey.answers,fuentes_agua:['Nacientes','Pozos perforados'],proteccion_agua:'Cercado',disponibilidad_agua}}),true);
  }
  assert.equal(await validV2({...fieldSurvey,answers:{...fieldSurvey.answers,disponibilidad_agua:'desconocida'}}),false);
  assert.equal(await validV2({...fieldSurvey,answers:{...fieldSurvey.answers,disponibilidad_agua:['todo_el_anio']}}),false);
  await assume('authenticated',id(1));
  const waterAnswers={fuentes_agua:['Ríos','Acueductos'],disponibilidad_agua:'falta_en_algun_momento'};
  const savedWater=await put(id(933),3,{...start,parcela_id:id(932),unidad_original:'Quintal',cantidad_original:10,encuesta_v2:{...fieldSurvey,answers:waterAnswers}});
  assert.deepEqual(savedWater.encuesta_v2.answers.fuentes_agua,waterAnswers.fuentes_agua);
  assert.equal(savedWater.encuesta_v2.answers.disponibilidad_agua,waterAnswers.disponibilidad_agua);
  await pg.exec('reset role');
  const fieldCostsMigration=await fs.readFile(new URL('./costos-campo-v2.sql',import.meta.url),'utf8');
  await pg.exec(fieldCostsMigration);
  await pg.exec(fieldCostsMigration);
  const answersWithCosts={jornales_regular_dias_persona:7.5,jornales_regular_tarifa:12.5,
    jornales_cosecha_modalidad:'mixto',jornales_cosecha_personas_dia:2,jornales_cosecha_dias_persona:5,
    jornales_cosecha_tarifa_dia:15,jornales_cosecha_latas:30,jornales_cosecha_tarifa_lata:2,
    transporte_cosecha_km:20,transporte_cosecha_costo:45.5,
    reuso_aguas_mieles:'Riego autorizado de ensayo',credito_detalle:'Crédito de prueba'};
  assert.equal(await validV2(enc(answersWithCosts,[],[])),true);
  assert.equal(await validV2(enc({transporte_cosecha_km:0,transporte_cosecha_costo:0},[],[])),true);
  assert.equal(await validV2(enc({transporte_cosecha_km:12,transporte_cosecha_costo:null},[],[])),true);
  for(const answer of [null,'dia','lata','mixto'])assert.equal(await validV2(enc({jornales_cosecha_modalidad:answer},[],[])),true);
  for(const answers of [{transporte_cosecha_km:'12'},{transporte_cosecha_km:0,transporte_cosecha_costo:3},
    {jornales_cosecha_latas:-1},{jornales_regular_tarifa:1000000000},{jornales_cosecha_modalidad:['mixto']},
    {reuso_aguas_mieles:'  \t\n'},{credito_detalle:'x'.repeat(501)},{credito_detalle:true},{salud_privada:'restringido'}]){
    assert.equal(await validV2(enc(answers,[],[])),false);
  }
  await assume('authenticated',id(1));
  const lastMile={...dry,id:'ultimo',operation:'Transporte final',total:10};
  await pg.query(`insert into public.productores(id,codigo_productor,nombre_completo,territorio_id) values ($1,$2,$3,$4)`,[id(937),'PRO-937','Productor costos de prueba',id(81)]);
  await pg.query(`insert into public.parcelas_biorural(id,productor_id,codigo_parcela) values ($1,$2,$3)`,[id(934),id(937),'PAR-934']);
  const baseCost={parcela_id:id(934),tipo_evaluacion:'inicial',destino_aguas_mieles:'Reutilización',acceso_credito:true};
  const projectCosts={...answersWithCosts,qq_transporte:120,tarifa_transporte:2};
  let costs=await put(id(935),0,{...baseCost,encuesta_v2:enc(projectCosts,[lastMile],[])});
  assert.equal(costs.costos_desglose.transporte,55.5); // 45.50 + 10, never + 120×2.
  assert.equal(costs.costo_monetario_total,55.5);
  for(const [key,value] of Object.entries(projectCosts))assert.deepEqual(costs.encuesta_v2.answers[key],value);
  await fail(()=>put(id(935),1,{encuesta_v2:enc({...projectCosts,transporte_cosecha_km:0},[],[])}),'23514');
  costs=await put(id(935),1,{encuesta_v2:enc({},[lastMile],[])});
  assert.equal(costs.costos_desglose.transporte,55.5); // Cliente anterior, no borra detalle moderno.
  assert.equal(costs.encuesta_v2.answers.jornales_cosecha_personas_dia,2);
  assert.equal(costs.encuesta_v2.answers.credito_detalle,answersWithCosts.credito_detalle);
  assert.equal(costs.encuesta_v2.answers.qq_transporte,120);
  assert.equal(costs.encuesta_v2.answers.tarifa_transporte,2);
  costs=await put(id(935),2,{encuesta_v2:enc({...costs.encuesta_v2.answers,conciliacion_transporte:'detalle',
    conciliacion_revision:2,transporte_cosecha_costo:null,credito_detalle:null},[lastMile],[])});
  assert.equal(costs.costos_desglose.transporte,55.5); // Un campo faltante no reemplaza el total ni activa qq × tarifa.
  assert.equal(costs.encuesta_v2.answers.transporte_cosecha_costo,null);
  assert.equal(costs.encuesta_v2.answers.credito_detalle,null);
  costs=await put(id(935),3,{encuesta_v2:enc({...costs.encuesta_v2.answers,conciliacion_transporte:'detalle',
    conciliacion_revision:3,transporte_cosecha_costo:0},[lastMile],[])});
  assert.equal(costs.costos_desglose.transporte,10); // El costo de cosecha cero es una respuesta, no un faltante.
  costs=await put(id(935),4,{encuesta_v2:enc({...costs.encuesta_v2.answers,conciliacion_transporte:'detalle',
    conciliacion_revision:4,transporte_cosecha_km:null,transporte_cosecha_costo:null},[lastMile],[])});
  assert.equal(costs.costos_desglose.transporte,250); // Ambas nuevas respuestas retiradas, aún queda método histórico.
  const partialCost=await put(id(936),0,{...baseCost,tipo_evaluacion:'final',
    encuesta_v2:enc({qq_transporte:120,tarifa_transporte:2,transporte_cosecha_km:20},[lastMile],[])});
  assert.equal(partialCost.costos_desglose?.transporte??null,null);
  await assume('anon');
  await fail(()=>put(id(935),5,{encuesta_v2:enc(projectCosts,[],[])}),'42501');
  assert.doesNotMatch(JSON.stringify((await one('select public.resumen_publico() p')).p),/transporte_cosecha|Crédito de prueba|aguas_mieles|jornales_cosecha/);
  // La pausa de captura deja las respuestas previas y el retiro autorizado intactos.
  await assume('authenticated',id(1));
  const seededHealth=(await saveReserved(4,['Hipertensión'])).e;
  assert.equal(seededHealth.revision,5);
  await pg.exec('reset role');
  const previousHealth=await one('select to_jsonb(s) as data from biorural_privado.salud_v2 s where evaluacion_id=$1',[id(933)]);
  const cfgBefore=await one("select to_jsonb(c)-'habilitada' as data from biorural_privado.config_salud_v2 c where id");
  const pauseHealth=await fs.readFile(new URL('./salud-pausar-captura.sql',import.meta.url),'utf8');
  await pg.exec(pauseHealth);
  await pg.exec(pauseHealth);
  assert.equal((await one('select habilitada from biorural_privado.config_salud_v2 where id')).habilitada,false);
  assert.deepEqual(await one("select to_jsonb(c)-'habilitada' as data from biorural_privado.config_salud_v2 c where id"),cfgBefore);
  assert.deepEqual(await one('select to_jsonb(s) as data from biorural_privado.salud_v2 s where evaluacion_id=$1',[id(933)]),previousHealth);
  await pg.query('update public.proyecto_usuarios set activo=true where user_id=$1',[id(2)]);
  await assume('authenticated',id(2));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,null);
  await fail(()=>saveReserved(5,['Diabetes']),'42501');
  await fail(()=>one('select public.retirar_salud_registro($1)',[id(933)]),'42501');
  await fail(()=>one("select public.guardar_salud_encuesta($1,'si_12m',ARRAY['Diabetes'],true)",[id(933)]),'42501');
  assert.equal((await one('select revision from public.evaluaciones_parcela where id=$1',[id(933)])).revision,5);
  const regularAfterPause=await put(id(933),5,{nota_auditoria:'Guardado ordinario durante la pausa de salud'});
  assert.equal(regularAfterPause.revision,6);
  assert.doesNotMatch(JSON.stringify(regularAfterPause),/Hipertensión|diagnosticos|ultima_atencion/);
  await assume('authenticated',id(1));
  assert.equal((await one('select public.aviso_salud_registro() as aviso')).aviso,null);
  await fail(()=>saveReserved(6,['Diabetes']),'42501');
  await fail(()=>one('select * from biorural_privado.salud_v2'),'42501');
  await one('select public.retirar_salud_registro($1)',[id(933)]);
  assert.equal((await one('select revision from public.evaluaciones_parcela where id=$1',[id(933)])).revision,6);
  await pg.exec('reset role');
  assert.equal(await one('select evaluacion_id from biorural_privado.salud_v2 where evaluacion_id=$1',[id(933)]),undefined);
  console.log('SQL ejecutado: RLS, conversión, revisiones, auditoría, costos de campo, supresión pública y pausa de captura reservada.');
} finally {await pg.close()}
