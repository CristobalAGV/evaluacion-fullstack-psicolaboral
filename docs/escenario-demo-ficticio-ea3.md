# AquaChile EA3 · Escenario ficticio de ensayo

Los dos archivos fueron creados para esta demostración. El contenido carece de datos de una persona real.

- [CV ficticio en PDF](demo-ea3/CV_Ficticio_EA3.pdf)
- [Registro ficticio de entrevista en Word](demo-ea3/Entrevista_Ficticia_EA3.docx)

## Datos para una única ficha

| Dato | Valor |
|---|---|
| Oferta | **Analista de Operaciones**, del selector **Cargar ejemplo ficticio**. |
| Candidato | Caso ficticio de Operaciones |
| Correo y teléfono | `operaciones-ensayo@example.invalid` y `+56900000000`, exclusivos de la base local. |
| Formación | Técnico, Técnico en acuicultura. |
| Conocimientos | Excel intermedio y procesos operativos. |
| Experiencia | Deja los años sin declarar. Verifica qué criterio queda pendiente en la ficha. |
| Continuidad | «Verificar actividades, responsabilidades y duración de experiencia.» |
| Apuntes | «En un proyecto académico, la persona revisó un indicador semanal y detectó discrepancias entre dos planillas. La duración de la experiencia relevante queda pendiente de verificación.» |
| Resultado humano | Elige **Marcar rechazada** en el caso ficticio después de cerrar y explicar los antecedentes pendientes. |

En la defensa explica la clasificación que efectivamente muestra la ficha. La ausencia de información activa revisión cuando no hay un excluyente comprobado como incumplido. La autorización manual registra un motivo y permite continuar sin cambiar la clasificación.

## Ensayo seguro sin servicios externos reales

Desde el repositorio con dependencias instaladas, prepara el binario local de MongoDB y ejecuta:

```powershell
$env:MONGOMS_DOWNLOAD_DIR = Join-Path $env:TEMP 'aquachile-mongodb-bin'
$env:MONGOMS_RUNTIME_DOWNLOAD = 'false'
node backend/scripts/demo-agenda.js
```

El script inicia la API y Vite en loopback, crea un replica set efímero, carga una familia, usuarios ficticios y una solicitud base. Abre `http://127.0.0.1:5178/login`. Las cuentas ficticias se muestran al arrancar. Publica una oferta antes de la demostración o hazlo en vivo. Para un caso de **403**, crea en la demo otra cuenta evaluadora y mantén la sesión separada. Al detener el proceso se descarta la base.

La demo estándar deja la IA fuera de la interfaz. Usa la [captura con Gemini simulado](capturas/ea3-final/11-gemini-simulado.png) como respaldo visual y las pruebas del [servicio](../backend/test/servicioIa.test.js) para demostrar fallos y modelo alternativo. La [captura de informe guardado](capturas/ea3-final/10-informe-psicolaboral.png) sirve para explicar la revisión del texto.

### Ensayo con preguntas simuladas en vivo

Para reproducir el entorno usado en la verificación HTTP, detén primero la demo estándar y ejecuta desde la raíz. El simulador responde a **Sugerir preguntas**. Para el informe narrativo, guarda un ejemplo revisado desde el `PUT /api/solicitudes/{id}/informe` local con un arreglo `secciones` de objetos `titulo` y `contenido`, y ábrelo en la interfaz. Para el borrador de evaluación de apoyo usa las pruebas de evaluación IA como respaldo o el escenario autorizado descrito más abajo.

```powershell
$env:MONGOMS_DOWNLOAD_DIR = Join-Path $env:TEMP 'aquachile-mongodb-bin'
$env:MONGOMS_RUNTIME_DOWNLOAD = 'false'
$dir = Join-Path (Get-Location) 'backend/scripts/tmp'
[IO.Directory]::CreateDirectory($dir) | Out-Null
$copia = Join-Path $dir ('preguntas-simuladas-' + [guid]::NewGuid() + '.mjs')
$texto = [IO.File]::ReadAllText((Join-Path (Get-Location) 'backend/scripts/demo-agenda.js'))
$texto = $texto.Replace('"../src/', '"../../src/').Replace('"../../frontend/', '"../../../frontend/')
$texto = $texto.Replace('IA_HABILITADA: "false"', 'IA_HABILITADA: "true"')
$simulador = @'
process.env.GEMINI_API_KEY = "exclusiva-para-simulacion";
globalThis.fetch = async (destino) => {
  if (new URL(destino).hostname !== "generativelanguage.googleapis.com") {
    throw new Error("Red externa bloqueada");
  }
  const text = JSON.stringify({ preguntas: ["¿Cómo verificas un indicador semanal?"] });
  return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
};
'@
try {
  [IO.File]::WriteAllText($copia, $texto.Replace('let mongo, api, vite;', $simulador + [Environment]::NewLine + 'let mongo, api, vite;'))
  node $copia
} finally {
  if (Test-Path -LiteralPath $copia) { Remove-Item -LiteralPath $copia }
}
```

El ensayo HTTP verificó localmente postulación, descarga PDF idéntica, carga Word, clasificación **Revisión**, continuidad, generación simulada de preguntas, guardado del informe, evaluación humana, programación simulada y cierre. El código del iniciador y las configuraciones del repositorio se mantienen intactos.

## Gemini real · Una futura autorización

La autorización anterior se consumió en el único intento que agotó el plazo local. El [registro](evidencia-gemini-real-ea3.md) documenta el resultado. Para esta defensa usa el bloque simulado de arriba o las capturas de respaldo.

El [procedimiento de prueba única](diagnostico-timeout-gemini-ea3.md#procedimiento-preparado-para-una-futura-autorización) reemplaza el arranque de un servidor de demo con acceso real. Requiere una autorización nueva y fija un límite de un POST desde un ejecutor temporal, sin reintentos ni fallback. Usa apuntes ficticios sin enviar el PDF ni el DOCX. El procedimiento no se ejecutó en esta actualización.
