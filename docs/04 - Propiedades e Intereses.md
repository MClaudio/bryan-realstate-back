---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Propiedades e Intereses

## Propiedades (`properties`)

Endpoints del controlador (`properties.controller.ts`):

| Endpoint | Guard | Notas |
|---|---|---|
| `GET /api/properties/resolve-maps-url` | — | Resuelve una URL de Google Maps recibida por query param. |
| `POST /api/properties/:id/recommendations` | `JwtAuthGuard` | Dispara manualmente el job de recomendación IA — ver [07 - Notificaciones y Colas](07%20-%20Notificaciones%20y%20Colas.md). |
| `POST /api/properties` | `JwtAuthGuard` | Alta de propiedad; encola recomendación automática (`trigger: 'create'`). |
| `GET /api/properties` | `JwtAuthGuard` | Listado completo (uso interno del panel). |
| `GET /api/properties/public` | público | Listado para la web pública. |
| `GET /api/properties/featured` | sin guard (intencional) | Filtra correctamente por `isPublic && isFeatured`, límite 6. |
| `GET /api/properties/cities`, `/current-sequence` | `JwtAuthGuard` | Utilidades del formulario de alta. |
| `PATCH /:id`, `DELETE /:id` | `JwtAuthGuard` | Edición y baja lógica (`deletedAt`, `isActive`). |

El código de propiedad (`Property.code`) usa una secuencia consultable vía `current-sequence` para generar el siguiente código correlativo desde el formulario.

## Intereses (`property-interests`)

CRUD estándar protegido con `JwtAuthGuard`, vincula `Client` ↔ `Property` con `interestLevel` (`Bajo|Medio|Alto|MuyAlto`), `interestDate` y `notes`. Es la misma tabla (`property_interests`) que llena la herramienta `Tool - Vincular Interesado` de n8n por SQL directo — ver 02 - Catálogo de Herramientas (documentación privada, `bryan-agent`).

## Recomendación de clientes potenciales (IA)

`PropertyRecommendationService` (`property-recommendation.service.ts`) es el puente hacia n8n:

1. Firma un JWT propio con `N8N_JWT_SECRET` (algoritmo configurable, `N8N_JWT_ALGORITHM`, default `HS256`).
2. `POST` a `${N8N_RECOMMENDER_URL}/agent-http-router` con el JSON de la propiedad como body y el JWT en `Authorization: Bearer`.
3. Timeout configurable (`N8N_RECOMMENDER_TIMEOUT_MS`, default 12 s).
4. Si `N8N_RECOMMENDER_URL` o `N8N_JWT_SECRET` faltan, o la llamada falla/expira, el servicio **retorna lista vacía silenciosamente** (solo hay un `logger.warn`) — el llamador no puede distinguir "sin candidatos" de "integración caída".
5. `N8N_RECOMMENDER_URL` en `.env.example` apunta por defecto a `/webhook-test` (URL de prueba de n8n) en vez de `/webhook`.

El job real se ejecuta en segundo plano vía BullMQ — ver [07 - Notificaciones y Colas](07%20-%20Notificaciones%20y%20Colas.md).
