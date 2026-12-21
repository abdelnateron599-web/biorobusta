# BioRural · ACARO OBC
PWA de captura de campo y seguimiento de café robusta. Un productor tiene una hectárea testigo de **1.00 ha**, con dos cortes oficiales editables: inicial y final. La bitácora de cadena de valor es continua e independiente de los cortes.

## Arquitectura
```text
src/
  App.tsx                         Autenticación, roles y navegación
  components/
    Dashboard.tsx                 KPIs, filtros, Kanban, expediente y auditoría
    SurveyForm.tsx                Captura y edición en siete pasos
    PublicDashboard.tsx           Ruta anónima /publico
    ui.tsx                        Diálogo accesible (Radix/shadcn pattern)
  supabaseClient.ts               Cliente con clave publicable
  syncService.ts                  IndexedDB, cola, caché por cuenta y conflictos
  validation.ts                   Conversión, validación y cuadre
  types.ts                        Contratos TypeScript estrictos
  *.test.ts                       Pruebas de campo, cola y reglas
supabase-base.sql                 PostgreSQL, RLS, Storage, auditoría y agregación
test-supabase.mjs                 Pruebas de integración local de las migraciones
  README.md                       Roles, catálogos y garantías de base de datos
public/                           Iconos, reglas de reescritura de ejemplo
vite.config.ts                    React/Vite, Tailwind y service worker
```
React + TypeScript, Tailwind, primitivas Radix, Lucide y Recharts. Supabase para Auth, PostgreSQL, Storage y Realtime; IndexedDB para capturas locales.

## Conectar y ejecutar
Requiere Node.js 22.12+ (verificado con Node 24). Crea un proyecto de **pruebas** de Supabase, aplica [supabase-base.sql](supabase-base.sql) en SQL Editor o como migración solo si el proyecto de pruebas aún no tiene el esquema BioRural, crea/invita las cuentas y registra sus UUID en `public.proyecto_usuarios` como `coordinador` o `tecnico` (ver guía SQL). Deshabilita altas públicas si el proyecto no las necesita; la autenticación por sí sola no concede acceso a los datos. El coordinador debe registrar la jerarquía territorial y las equivalencias medidas y aprobadas. El único factor precargado es quintal a quintal (×1), por estado del café. No se inventan pesos para lata, saco ni balde.

```sh
npm ci
cp .env.example .env.local
# Completa la URL, la clave publicable y, opcionalmente, la meta aprobada.
npm run dev
npm test
npm run test:sql
npm run build
npm run preview
```

No uses `service_role` ni ninguna clave privada en variables `VITE_`. Una vez configurado, sirve `dist/` por HTTPS y apunta `/publico` directamente a `index.html` con una reescritura de SPA (no una redirección). Se incluye una regla para hosts que lean `_redirects`; si el hosting es diferente, aplica la regla equivalente. No restrinjas el iframe de `/publico` con `X-Frame-Options: DENY`; si se desea, limita `Content-Security-Policy: frame-ancestors` al dominio institucional que lo incrustará. La ruta no lee tablas identificables: solicita solo `resumen_publico()`, sin nombres, contacto, GPS ni cifras financieras individuales. Existen umbrales de publicación para grupos pequeños.

## Uso en campo
1. En el dispositivo asignado, inicia sesión una vez con conexión, abre el tablero, verifica los catálogos y deja que cargue la aplicación instalada/visitada desde HTTPS. Prueba en el modo avión antes de salir a campo.
2. Guarda un borrador, marca observado o valida. La cola persiste después de recargar y distingue cambios sin enviar de indicadores oficiales. La sincronización automática se intenta al recuperar conexión con la PWA abierta o al volver a abrirla. **No se promete sincronización con la app cerrada.** Mantén la PWA abierta hasta que la cola se vacíe.
3. Si hay conflicto de revisión, no se sobrescribe el trabajo de otro usuario: revisa la copia local y la versión actual antes de corregir. El servicio reintenta con la misma solicitud e ID. El alta de productor y parcela usa pasos idempotentes: si un envío falla entre pasos, la cola conserva el intento para completarlo.
4. Las fotos de avance van a un bucket privado y solo se presentan mediante enlaces firmados de vida corta. La app acepta JPG, PNG y WebP hasta 5 MB. La bitácora sigue el eslabón real; la edición de un corte no sustituye la historia de la cadena.
5. Los expedientes que quedan en campo se guardan en el navegador del dispositivo. Usa un equipo asignado con bloqueo de pantalla, evita equipos compartidos y no borres el almacenamiento antes de sincronizar. Revocar un usuario bloquea el acceso en el servidor; no borra a distancia una copia que ya estaba guardada en un dispositivo sin conexión.

## Verificación antes de operar con datos reales
Compilar y probar localmente no reemplaza una prueba en el proyecto Supabase de ACARO. En un ambiente de pruebas verifica: usuario válido y revocado, técnicos y coordinadores, captura sin señal y reconexión, edición concurrente, fotos privadas, vista anónima embebida con las restricciones del hosting, meta aprobada, y catálogos reales. Esta entrega no migra ni altera el prototipo D1 anterior. Si existen registros previos, planifica importación y mapeo de campos antes de usar esta versión.

## Identidad visual
La cabecera fija `BrandHeader` reutiliza los logos adjuntos en `public/logos/`. El archivo de marca del proyecto conserva la leyenda «Proyecto BioRobusta» tal como se recibió; el rótulo de la plataforma sigue siendo BioRural. Si falta una imagen, se muestra el nombre y un icono. Inter se empaqueta localmente, junto con los logos, para no depender de fuentes remotas en campo. La paleta se define en `src/style.css` y está disponible también en Tailwind. La interfaz aumenta la opacidad de las superficies en móvil y respeta las preferencias de mayor contraste o menor transparencia.

## Cuestionario de campo revisado
El cuestionario editable está en [Cuestionario_BioRobusta.docx](Cuestionario_BioRobusta.docx). La app lo organiza en ocho pasos: Productor, Finca, Insumos, Manejo agronómico, Cosecha, Postcosecha y beneficio, Comercialización y Cierre. El corte inicial establece la línea base y el final reutiliza el mismo flujo en la misma hectárea. Los expedientes anteriores siguen visibles.

Antes de publicar esta rama, aplica [encuesta-v2.sql](encuesta-v2.sql) **en un Supabase de pruebas con la migración base BioRural ya instalada**. Añade campos y un almacenamiento privado para las fotos; no reemplaza una instalación vacía. Verifica allí guardado, reconexión, permisos, enlaces firmados y el tablero público con registros ficticios antes de producción.

- Los totales de los lotes se calculan por etapa, conservando la ruta y el estado del café. Una unidad sin factor conserva el dato original. El precio por unidad permite registrar una venta sin convertir artificialmente su peso.
- Los costos por operación se proyectan al resumen histórico de costos del tablero. El transporte de la cosecha y el final se capturan por separado. Los valores ausentes no equivalen a cero.
- La captura de salud queda **apagada**. Está separada de los datos de campo y solo puede usarse en línea por coordinación en una evaluación sincronizada, con registro explícito del consentimiento. No se guarda en el dispositivo, no entra en las métricas públicas ni se añade al historial general. Antes de activarla, ACARO debe validar propósito, aviso, responsables, permisos, retiro y eliminación de vencidos mediante una tarea administrada. No utilizar datos reales de salud durante pruebas.
- Las fotos de registro se guardan junto con los cambios pendientes y se suben al recuperar la conexión. Si una carga no queda asociada a un expediente o se sustituye una foto, el archivo anterior queda privado; programar limpieza de archivos no referenciados conforme a la política de retención.


### Primera validación de campo

Tras aplicar `encuesta-v2.sql`, ejecuta `validacion-campo.sql` y luego `perfil-productor.sql` antes de publicar
la versión con horarios estructurados, canales/mercados/eslabones múltiples y
costos totales de operación. La migración amplía únicamente los campos admitidos
y no reescribe registros existentes. Si se reaplica la migración v2 original,
aplica también esta ampliación al final.

### Registros, informes y conciliación

- En el espacio del equipo, alterna entre **Matriz** y **Registros**. Los filtros separan cortes por validar, observaciones, borradores y pendientes de envío. El resumen de cortes validados se basa en la copia sincronizada (o la última copia disponible sin conexión); los cambios locales se muestran aparte.
- Abre la ficha de una finca y elige **Ver informe de finca**. La vista de una página compara los cortes validados; los datos faltantes no se convierten en cero. **Imprimir / guardar PDF** no envía ni comparte el informe.
- En **Postcosecha y beneficio** y **Comercialización**, el detalle parcial no sustituye el monto previamente registrado. Confirma que el desglose cubre todo el rubro solo cuando corresponda. Los montos ya perdidos en versiones anteriores no se reconstruyen ni se rellenan automáticamente.
- Para esta versión aplica [proteccion-totales.sql](proteccion-totales.sql) después de `perfil-productor.sql` y **antes** de publicar el nuevo frontend. La migración no reescribe expedientes. Comprueba el esquema y el guardado con registros ficticios en un entorno aislado (`npm run test:sql`), incluyendo una edición desde un cliente anterior. Recarga la app con conexión al finalizar el despliegue; no borres los datos del navegador si hay cambios pendientes.

### Sexo del productor (opcional)

Aplica [sexo-productor.sql](sexo-productor.sql) después de `proteccion-totales.sql` y antes de publicar el formulario. El campo se puede dejar vacío o registrar «Prefiero no responder». No se modifica ningún registro anterior ni se añade el dato a la vista pública o al informe imprimible.

### Plantas renovadas por antigüedad

Aplica [plantas-renovadas.sql](plantas-renovadas.sql) después de `sexo-productor.sql` y antes de publicar el formulario. En **Finca → Siembra y servicios**, R mide el tiempo desde la última renovación. Los recuentos son excluyentes y se suman. Los registros anteriores no se recalculan; R queda sin dato hasta que se informe. La métrica histórica `plantas_productivas_total` no se redefine: la antigüedad de una renovación no determina por sí sola la productividad.

### Análisis de suelo: opción Nunca

Aplica [analisis-suelo.sql](analisis-suelo.sql) después de `plantas-renovadas.sql` y antes de publicar el formulario. «Nunca» es una respuesta explícita y no cambia los «No» ni los campos vacíos anteriores.

Aplica [evaluacion-residuos.sql](evaluacion-residuos.sql) después de `analisis-suelo.sql` y antes de publicar la pregunta de evaluación de residuos. El campo es opcional y no altera las respuestas anteriores.

Aplica [adjuntos-brix.sql](adjuntos-brix.sql) después de `evaluacion-residuos.sql` y antes de publicar. Los dos adjuntos de análisis se guardan en un depósito privado separado; admiten JPG, PNG, WebP o PDF de hasta 5 MB y se sincronizan con el registro al volver la conexión. Grados Brix es opcional, por evaluación, y admite decimales de 0 a 100 °Bx.

### Frecuencias separadas de insumos

Aplica [insumos-aplicacion.sql](insumos-aplicacion.sql) después de `adjuntos-brix.sql` y antes de publicar. En **Insumos**, registra la frecuencia de abonos orgánicos, químicos y los tratamientos para plagas y enfermedades por separado. Los productos y la frecuencia general anteriores se conservan como datos sin clasificar; no se copian automáticamente. La migración no actualiza registros existentes ni añade estos datos al resumen público.

### Territorio y datos del productor

Aplica [territorio-manual.sql](territorio-manual.sql) después de `adjuntos-brix.sql` y antes de publicar. Distrito, corregimiento y comunidad se pueden escribir directamente; lugar poblado es opcional. El catálogo ofrece sugerencias y no se modifica al guardar la ficha. Se conserva la ubicación histórica y no se publican los textos ingresados.

Aplica [registro-v3-perfil.sql](registro-v3-perfil.sql) antes del despliegue. Añade el detalle opcional de sexo y la categoría de beneficiario sin preclasificar registros. La migración no activa las preguntas de salud. El autoconsumo de cereza se ingresa en libras y el balance mantiene quintales.

### Costos de campo y seguimiento

Aplica `costos-campo-v2.sql` después de `agua-finca.sql` y antes de publicar el formulario. No reescribe expedientes. El tablero conserva los cortes inicial y final y muestra un horizonte operativo de 24 meses para un proyecto de 18 meses; no implica un borrado ni cambia el tratamiento de los datos de salud.

El costo de cosecha por día se calcula como personas × días por persona × tarifa; por lata, como latas pagadas × tarifa. En forma mixta se suman solo pagos distintos. Puedes confirmar el total calculado en el rubro sin sumarlo a un monto anterior. El transporte usa kilómetros y el costo de los mismos traslados, sin duplicar el costo histórico por quintal. En el tablero, el indicador B/./km se calcula con los registros del corte que tienen ambas cifras y distancia positiva. El autoconsumo se conserva como peso, no como ingreso.
