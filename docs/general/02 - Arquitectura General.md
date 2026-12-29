---
tags: [documentacion, arquitectura]
fase: MVP
estado: vigente
---

# Arquitectura General

## Vista de componentes

```mermaid
graph TD
  Browser["Navegador (Admin)"] -->|HTTPS| FE["Frontend<br/>React 19 + Vite + Tailwind"]
  FE -->|Axios + JWT Bearer| BE["Backend<br/>NestJS 11"]
  BE --> PG[("PostgreSQL<br/>vía Prisma")]
  BE --> S3[("Amazon S3<br/>archivos e imágenes")]
  BE --> Redis[("Redis<br/>BullMQ")]
  BE -->|WebSocket /notifications| FE
  BE -->|JWT firmado, POST /agent-http-router| Router["n8n · Agente HTTP Router"]
  Router --> N8NDB[("PostgreSQL<br/>mismas tablas")]

  WA["WhatsApp<br/>(vía Evolution API)"] -->|Webhook POST| Agente["n8n · Agente Bryan<br/>('Polo')"]
  Agente --> N8NDB
  Agente -->|Evolution API| WA
  Agente -->|Google Calendar / Contacts| Google[("Google Workspace")]
  Agente -->|Whisper| OpenAI[("OpenAI")]
  Router -->|GPT| OpenAI

  subgraph "Admin Web (Fase 1)"
    FE
    BE
  end
  subgraph "Automatización n8n (Fase 1 — Admin)"
    Agente
    Router
  end
```

## Piezas y responsabilidad

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Frontend | React 19 + React Router 6 + TailwindCSS + Axios | UI del panel admin y páginas públicas mínimas. Ver [Frontend](https://github.com/MClaudio/bryan-realstate-front/blob/dev/docs/README.md). |
| Backend | NestJS 11 + Prisma + PostgreSQL | API REST, autenticación, reglas de negocio, cola de recomendaciones, WebSocket de notificaciones. Ver [Backend](../README.md). |
| Base de datos | PostgreSQL | Única fuente de verdad. **Compartida** entre el backend NestJS y los workflows de n8n (ambos ejecutan SQL contra las mismas tablas). |
| Almacenamiento | Amazon S3 (o disco local en desarrollo) | Imágenes y documentos de propiedades/procesos, con URL firmadas de 10 minutos. |
| Colas | Redis + BullMQ | Job asíncrono `property-recommendation` que llama al router de n8n sin bloquear la petición HTTP del admin. |
| Automatización — Admin | n8n (`Agente Bryan.json` + 11 herramientas) | Agente conversacional de WhatsApp para el asesor: consulta y registra datos, agenda citas, envía mensajes. Ver Automatización Admin (documentación privada, `bryan-agent`). |
| Automatización — Router | n8n (`Agente HTTP Router.json`) | Endpoint HTTP interno que el backend invoca para pedir recomendaciones de clientes potenciales para una propiedad. |
| Automatización — Cliente | *(no implementada)* | Ver Automatización Cliente (documentación privada, `bryan-agent`). |

## Dos caminos de entrada distintos hacia n8n

1. **WhatsApp → n8n**: Evolution API entrega el mensaje del asesor por webhook directamente a `Agente Bryan.json`. No pasa por el backend NestJS.
2. **Backend → n8n**: cuando se crea/actualiza una propiedad, `RecommendationQueueService` encola un job que, vía `PropertyRecommendationService`, llama a `Agente HTTP Router.json` firmando un JWT propio (`N8N_JWT_SECRET`, distinto del `JWT_SECRET` de sesión de usuarios).

Estos dos caminos **no se cruzan** en el diseño actual: el agente de WhatsApp no informa al backend de lo que hace (excepto porque ambos escriben en la misma base de datos), y el router HTTP no participa en la conversación de WhatsApp. El detalle de la integración se documenta en 03 - Router HTTP (documentación privada, `bryan-agent`) y en [07 - Notificaciones y Colas](../07%20-%20Notificaciones%20y%20Colas.md).

## Fuentes de verdad compartidas

- **Esquema de datos**: `backend/prisma/schema.prisma` — ver [03 - Modelo de Datos](03%20-%20Modelo%20de%20Datos.md).
- **Reglas de negocio duplicadas**: normalización de teléfono, validación de blacklist, formato de niveles de interés existen **tanto en TypeScript (backend) como en JavaScript embebido en nodos de n8n**, de forma independiente. No hay una librería compartida.
