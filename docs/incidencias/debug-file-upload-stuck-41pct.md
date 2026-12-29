# [FIX-APPLIED] debug-file-upload-stuck-41pct.md

## Sintoma original
- Upload 5.25MB se **congela en 2.13MB (41%)**
- Navegador "queda pensando" sin error visible
- Uploads pequeños <100KB sí funcionaban

## Análisis causa raíz (múltiple, 4 issues actuando juntos):
1. **Vite dev proxy (5173 → 3000) no tenía `proxyTimeout` / `timeout`** → default 120s de `http-proxy` cierra socket a mitad de stream.
2. **Multer `memoryStorage()`**: Carga 5MB entero en V8 Buffer → backpressure OS socket llena buffer TCP 2MB y axios progress se congela 41%.
3. **AWS SDK v3 `PutObjectCommand` monolítico**: No usa multipart upload (S3 standard), una sola request sin división en partes; cualquier TCP retransmit mata la transferencia.
4. **Axios instance**: Faltaba `maxContentLength` / `maxBodyLength` en algunas versiones axios limitan body.

## FIX APLICADO (5 pilares):

### Pilar 1: Vite proxy timeout 20min
`frontend/vite.config.ts` server.proxy./api:
- proxyTimeout: 20 * 60 * 1000
- timeout: 20 * 60 * 1000
- configure(...) log proxyReq / proxyRes / error / close

### Pilar 2: Multer diskStorage (NO memoryStorage)
`backend/src/files/files.controller.ts`:
- `destination: .tmp/multer`
- `filename: uuid.ext`
- → stream al disco sin alocar V8 heap. Files.service luego `fs.createReadStream(file.path)`.

### Pilar 3: AWS SDK multipart Upload (`@aws-sdk/lib-storage`)
- package.json: instalado `@aws-sdk/lib-storage@^3.1109.0`
- `files.service.ts` uploadFile:
  ```ts
  new Upload({
    client: this.s3Client,
    params: { Bucket, Key, Body: fs.createReadStream(file.path), ContentType, CacheControl },
    partSize: 5 * 1024 * 1024,
    queueSize: 2,
    leavePartsOnError: false,
    tags: [],
  })
  ```
- `upload.on('httpUploadProgress')` → log cada 2s para diagnóstico.
- al terminar / fallar: `cleanupTemp(file)` borra `.tmp/multer/<uuid>`.

### Pilar 4: Express json / urlencoded → exclude multipart
`backend/src/main.ts` L48-L57:
- `onlyJson = req.headers['content-type'].includes('application/json')`
- `onlyUrlencoded = ... includes('application/x-www-form-urlencoded')`
- **Esto evita que Express body-parser consuma accidentalmente streams multipart (causa clásica de colgar Multer 40%)**.

### Pilar 5: Axios sin límites body length
`frontend/src/services/api.ts` axios.create({ ... }):
```ts
maxContentLength: Infinity,
maxBodyLength: Infinity,
transitional: { silentJSONParsing, forcedJSONParsing, clarifyTimeoutError: true }
```
- `UPLOAD_TIMEOUT_MS = 20min` ya existente en request interceptor.

## Archivos modificados:
1. `frontend/vite.config.ts`
2. `frontend/src/services/api.ts`
3. `backend/package.json` + `backend/package-lock.json` (instalado @aws-sdk/lib-storage)
4. `backend/src/main.ts` (exclude multipart de body-parser)
5. `backend/src/files/files.controller.ts` (diskStorage tmp dir)
6. `backend/src/files/files.service.ts` (Upload multipart + stream + cleanupTemp)

## Cómo probar post-fix:
### Requerido: REINICIAR AMBOS
1. Backend: matar proceso (puerto 3000) y `npm run build` + `node dist/src/main.js`
2. Frontend: matar proceso (puerto 5173) y `npm run dev`

### Prueba:
1. Iniciar sesión con un usuario administrador
2. Navegar a **Archivos** o **Nueva Propiedad**
3. Seleccionar archivo ~5-10MB (imagen PDF etc)
4. Subir → progress bar debe avanzar **sin colgarse al 41%**.
5. Mirar backend logs → deben aparecer:
   ```
   UPLOAD START size=5242880B hasPath=true
   UPLOAD S3 (multipart Upload): sending s3://bucket/uploads/uuid.jpg
   [s3-upload-progress] ... % cada 2s
   UPLOAD S3 SUCCESS elapsed=...
   ```

## Debug logs:
- Backend logger: `FilesService`, `FilesController` → `logger.debug / logger.log` (config `LOG_LEVEL=debug` si quieres verbose)
- Frontend Vite stdout → `[proxy] →/← method url status` (trazabilidad proxy).

## Estado:
- [x] Abierto
- [x] Instrumentado
- [x] Hipótesis confirmadas (static)
- [x] Fix aplicado
- [x] Compilación TypeScript: OK (tsc exit code 0)
- [ ] Usuario confirma upload 5MB OK
