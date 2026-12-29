---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Procesos, Archivos y Configuración

## Procesos (`processes`)

CRUD protegido con `JwtAuthGuard` sobre el modelo `Process` (tipo `Comprador`/`Vendedor`, `expenses` JSON, `nextStep`, `approximateTime`). Cada proceso pertenece a una `Property` y puede tener archivos adjuntos (`ProcessFile`). La misma tabla se actualiza desde WhatsApp con la herramienta `Tool - Actualizar Proceso` — ver 02 - Catálogo de Herramientas (documentación privada, `bryan-agent`).

## Archivos (`files`)

Dos controladores:

- **`FilesController`** (`/api/files`, protegido): subida (`multipart/form-data`), listado, borrado. Soporta S3 o disco local según configuración (`useS3` interno).
- **`PublicFilesController`** (`/api/public/files/:id`): redirige (`302`) a la URL de descarga de cualquier archivo por UUID.

`FilesService.getUrl()`:
- Con S3 configurado: genera una URL firmada (`getSignedUrl`) con **expiración de 10 minutos**.
- Sin S3 (modo local): construye la URL pública directa al archivo servido por `useStaticAssets`.

> Más detalle en la documentación privada (repositorio `bryan-agent`).

## Configuración de empresa (`configurations`)

Registro único (patrón "singleton") con datos de la empresa (nombre, RUC, redes sociales, logo vía `File`). `GET` y `PATCH` protegidos con `JwtAuthGuard`; `POST` (creación inicial) también protegido.
