# AquaChile EA3 · Ensayo de 30 minutos

**DSY1104 · Entrega 40 % · Presentación individual 60 %**

Objetivo del ensayo: seguir una postulación ficticia hasta una decisión humana, mostrando cómo la API protege la ficha, los documentos y la agenda. La [matriz de rúbrica](matriz-cumplimiento-rubrica-ea3.md) distingue lo verificado de lo que se defiende en vivo.

## Preparación antes de iniciar el cronómetro

- Arranca la [demo aislada](escenario-demo-ficticio-ea3.md). Ten a mano el PDF y el Word. Prepara una oferta si quieres reducir el riesgo de escritura en vivo.
- Abre tres perfiles de navegador para público, gestión y evaluación. Si mostrarás un **403**, prepara una segunda cuenta evaluadora ficticia.
- Abre Swagger local, [capturas](capturas/ea3-final/), [cobertura](cobertura-testing.md) y la [guía operativa](guion-demo-paso-a-paso-ea3.md).
- Mantén los tokens, formularios de credenciales y ventanas de configuración fuera de pantalla. Usa solo lectura para mostrar Vercel, Render y GitHub.

| Minutos | Duración | Qué mostrar y qué decir | Indicador |
|---|---:|---|---|
| 00–03 | 3 | Presentar el problema. Dibujar React → Express → MongoDB y seguir oferta → solicitud → candidato → archivo. Identificar Atlas en producción y replica set efímero en la demo. | IE3.1.2 |
| 03–07 | 4 | Abrir Swagger, mostrar una consulta pública y un **401** privado. Explicar JWT, sesión y autorización por asignación. Reservar el **403** práctico para cuando exista el CV del caso. | IE3.2.3 + IE3.3.4 |
| 07–12 | 5 | Guardar y publicar el ejemplo, buscarlo en el perfil público, abrir detalle y postular con PDF ficticio. Mostrar **Postulación recibida**. | IE3.2.4 |
| 12–17 | 5 | Recuperar la misma solicitud, abrir expediente y descargar el CV. Mostrar acceso denegado desde otra cuenta evaluadora. Asignar, mover a **En proceso** y revisar preselección. | IE3.2.4 y seguridad |
| 17–21 | 4 | Mostrar Word e informe narrativo. Registrar o recuperar la evaluación humana. Ejecutar **Sugerir preguntas** en la demo sin red y rotular el resultado como simulado. Explicar qué revisa el profesional. Programar entrevista y consultar la agenda. | IE3.2.4 e IA |
| 21–24 | 3 | Finalizar, marcar el resultado humano y enseñar la agenda en lectura. Mostrar **409** desde la API aislada o la prueba. Abrir los reportes y explicar un caso de backend y uno de frontend. | IA y estrategia de pruebas |
| 24–27 | 3 | Mostrar manual, documento técnico y estructura de los ZIP. Explicar la instalación aislada, Vercel, Render y las banderas de simulación. | Documentación y puesta en marcha |
| 27–30 | 3 | Mostrar un diff de Git por intervención y responder preguntas con referencias del código. | Lenguaje técnico, aportes y participación |
| **Total** | **30** | | |

## Puntos de control

- **12:00.** Debe existir una confirmación de postulación. Si falla, cambia a una solicitud ficticia precargada y explica el salto.
- **17:00.** El evaluador debe estar asignado y la solicitud activa. Si el caso necesita continuidad, usa una autorización ficticia con motivo antes de IA.
- **21:00.** Si la demo simulada no está lista, muestra la [captura de preguntas](capturas/ea3-final/11-gemini-simulado.png) y el [informe revisado](capturas/ea3-final/10-informe-psicolaboral.png). Explica el [intento único sin respuesta HTTP](evidencia-gemini-real-ea3.md). Conserva el tiempo para agenda y cierre.
- **24:00.** Conserva el cierre, los reportes y los aportes Git. Usa las capturas para recuperar el tiempo perdido.

## Ensayo y defensa individual

Reparte las intervenciones únicamente después de verificar quién puede explicar y respaldar cada aporte. La [batería técnica](preguntas-defensa-tecnica-ea3.md) incluye hashes, respuestas y espacios de asignación. Prepara una explicación de 30 segundos por cambio: problema, solución, prueba y límite. El historial Git respalda el cambio en el repositorio; la explicación personal se acredita durante la presentación.
