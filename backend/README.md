# Backend AquaChile · EA3

API Express sobre Node.js 24, con Mongoose, JWT y Swagger UI. Desde este directorio, instala con `npm ci --ignore-scripts` en el entorno Windows validado; copia `.env.example` a `.env` solo para ejecutar la aplicación y configura el servicio que corresponda. `npm run dev` inicia la API. `npm start` sirve la versión de Render.

- **Documentación interactiva** · `http://localhost:4000/api/docs`.
- **Pruebas** · `npm test` o `npm run test:cobertura`. La suite inicia su propia base temporal y usa Gemini simulado. Para la suite completa, ejecuta desde un checkout o paquete combinado que conserve `frontend/src/utils/fechas.js`: `backend/test/solicitud-campos.test.js` importa ese helper. El ZIP backend aislado no incluye el archivo; el paquete v3.1 requiere extraer frontend y backend como carpetas hermanas.
- **MongoDB de pruebas** · `mongodb-memory-server-core` usa MongoDB efímero. Puede fijarse un ejecutable local con `MONGOMS_SYSTEM_BINARY`, `MONGOMS_VERSION` y `MONGOMS_SYSTEM_BINARY_VERSION_CHECK=true`; `MONGOMS_RUNTIME_DOWNLOAD=false` impide descargas automáticas. La validación registrada usó MongoDB 8.0.38 y no conectó a Atlas.
- **Configuración, roles, almacenamiento y deploy** · [Guía EA3](../docs/guia-ea3.md).
