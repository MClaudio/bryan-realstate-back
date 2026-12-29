---
tags: [documentacion, base-de-datos]
fase: MVP
estado: vigente
---

# Modelo de Datos

Fuente: `backend/prisma/schema.prisma` (15 modelos, 14 migraciones aplicadas). PostgreSQL es la única base de datos; tanto el backend NestJS como los workflows de n8n leen y escriben directamente sobre estas tablas.

## Diagrama entidad-relación (núcleo de negocio)

```mermaid
erDiagram
  User ||--o{ Property : "advisorId"
  User ||--o{ Client : "userId (opcional)"
  User ||--o{ Notification : "userId"
  City ||--o{ Property : "cityId"
  Client ||--o{ PropertyInterest : "clientId"
  Property ||--o{ PropertyInterest : "propertyId"
  Property ||--o{ Process : "propertyId"
  Property ||--o{ PropertyFile : "propertyId"
  Property }o--o| Client : "negotiationClientId"
  File ||--o{ PropertyFile : "fileId"
  File ||--o{ ProcessFile : "fileId"
  Process ||--o{ ProcessFile : "processId"
  File ||--o| Configuration : "logoId"

  User {
    uuid id
    string username
    string email
    string ruc
    UserType type
    bool isActive
    bool hasChangedDefaultPassword
  }
  Client {
    uuid id
    string phone
    string googleContactId
    string interestDescription
    string notes
  }
  Property {
    uuid id
    string code
    PropertyType propertyType
    PropertyStatus status
    decimal price
    decimal commission
    bool isPublic
    bool isActive
  }
  Blacklist {
    uuid id
    string phone
    string reason
  }
  PropertyInterest {
    uuid id
    InterestLevel interestLevel
  }
```

## Enums de negocio

| Enum | Valores | Uso |
|---|---|---|
| `UserType` | `ADMIN`, `ACCOUNTING`, `EMPLOYEE` | Rol del usuario interno. |
| `PropertyType` | `Casa`, `Terreno`, `Casa_y_terreno`, `Departamento`, `Finca`, `Lote` | Tipo de inmueble. |
| `PropertyStatus` | `Validacion` (default), `Nuevo`, `Negociacion`, `Vendido` | Estado del ciclo de venta. |
| `Topography` | `Plano`, `Semiplano`, `Pendiente`, `Mixto` | Terreno. |
| `Zone` | `Rural`, `Urbano`, `Urbanizacion` | Ubicación. |
| `FileType` | `image`, `document` | Tipo de archivo adjunto. |
| `ProcessType` | `Comprador`, `Vendedor` | Lado del proceso de negociación. |
| `InterestLevel` | `Bajo`, `Medio`, `Alto`, `MuyAlto` | Nivel de interés de un cliente en una propiedad — usado tanto por el admin web como por las herramientas de n8n. |
| `NotificationActionType` | `NAVIGATE`, `OPEN_MODAL` | Cómo reacciona el frontend al hacer clic en una notificación. |

## Modelos de soporte

- **`GoogleAuthToken`**: token OAuth único (`provider` único, por defecto `"google"") para la sincronización de contactos — un solo usuario Google autorizado para todo el sistema, no por asesor.
- **`ContactSyncExclusion`** / **`ContactSyncLog`**: control de duplicados y auditoría de la sincronización bidireccional con Google Contacts. Ver [08 - Sincronización Google Contacts](../08%20-%20Sincronizaci%C3%B3n%20Google%20Contacts.md).
- **`Notification`**: cola de notificaciones por usuario, con `entityType`/`entityId` genérico y `payload` JSON — alimentada por el resultado de las recomendaciones de n8n. Ver [07 - Notificaciones y Colas](../07%20-%20Notificaciones%20y%20Colas.md).

## Campos sensibles a tener presentes

- `Property.owner`, `Property.minPrice`, `Property.maxPrice`, `Property.commission`, `Property.salePrice`: información financiera/comercial que **no debería** exponerse públicamente.
- `User.password` / `Client.password`: hash bcrypt, mapeados a `password_hash` en la columna física.
- `Client.googleContactId`: enlaza el registro con Google Contacts; único.

## Relación con la automatización

Las herramientas de n8n en `Bryan Agente/subworkflows/` operan directamente sobre estas tablas vía SQL parametrizado (`clients`, `properties`, `property_interests`, `processes`, `blacklist`, `users`). No pasan por el backend NestJS — ver 02 - Catálogo de Herramientas (documentación privada, `bryan-agent`).
