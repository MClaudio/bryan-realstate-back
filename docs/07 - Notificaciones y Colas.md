---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Notificaciones y Colas

## Cola de recomendaciones (`RecommendationQueueService`)

```mermaid
sequenceDiagram
  participant API as PropertiesController
  participant Q as RecommendationQueueService (BullMQ)
  participant N8N as PropertyRecommendationService → n8n Router
  participant DB as PostgreSQL
  participant WS as NotificationsGateway (WebSocket)
  participant FE as Frontend Admin

  API->>Q: encolar job (create/update/manual)
  Q-->>API: 202 (no bloquea la respuesta HTTP)
  Q->>N8N: procesar job (2 intentos, backoff exponencial 1.5s)
  N8N->>DB: candidatos (clients sin interés previo en la propiedad)
  N8N-->>Q: candidates[] (client_id, name, interest_level, reason, score)
  Q->>DB: crear Notification por usuario relevante
  Q->>WS: emitir evento de notificación
  WS-->>FE: push en tiempo real (namespace /notifications)
```

- Cola: `property-recommendation`, job: `run`. `removeOnComplete`/`removeOnFail`: 200 registros.
- Se dispara automáticamente al crear o actualizar una propiedad (`trigger: 'create'|'update'`), o manualmente vía `POST /api/properties/:id/recommendations` (`trigger: 'manual'`).
- Si el job falla las 2 veces (n8n caído, timeout, etc.), no hay alerta al admin más allá de logs.

## WebSocket de notificaciones (`NotificationsGateway`)

- Namespace `/notifications`, autenticado con JWT propio pasado en la conexión del socket (verificado con `JWT_SECRET`).
- Si `JWT_SECRET` no está configurado, el gateway **rechaza todas las conexiones**.

## API REST de notificaciones (`notifications`)

`GET /api/notifications` (con `unreadOnly` y `limit`, tope 100), `GET /api/notifications/:id`, `PATCH /api/notifications/:id/read`. Todo protegido con `JwtAuthGuard`, filtrado siempre por `req.user.userId` — no hay forma de leer notificaciones de otro usuario vía estos endpoints.
