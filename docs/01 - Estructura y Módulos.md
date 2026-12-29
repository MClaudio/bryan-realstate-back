---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Estructura y Módulos

`backend/src/app.module.ts` registra 13 módulos de dominio sobre `PrismaModule`:

```mermaid
graph TD
  App[AppModule] --> Auth[AuthModule]
  App --> Users[UsersModule]
  App --> Clients[ClientsModule]
  App --> Properties[PropertiesModule]
  App --> Files[FilesModule]
  App --> Configurations[ConfigurationsModule]
  App --> Dashboard[DashboardModule]
  App --> Processes[ProcessesModule]
  App --> PropertyInterests[PropertyInterestsModule]
  App --> Blacklist[BlacklistModule]
  App --> GoogleContacts[GoogleContactsModule]
  App --> SyncContacts[SyncContactsModule]
  App --> Notifications[NotificationsModule]
  Auth --> Users
  Auth --> Prisma[(PrismaModule)]
  Properties --> Notifications
  Properties --> Redis[(BullMQ / Redis)]
```

## Arranque (`main.ts`)

- Prefijo global `/api`.
- `ValidationPipe` global: `whitelist`, `transform`, `forbidNonWhitelisted` — los DTO son la única puerta de entrada validada.
- CORS se habilita con `enableCors()`.
- Archivos estáticos servidos desde `uploads/` bajo `/uploads` (modo sin S3).

## Convención por módulo

Cada módulo de dominio sigue el mismo patrón NestJS: `*.module.ts` + `*.controller.ts` + `*.service.ts` + `dto/create-*.dto.ts` + `dto/update-*.dto.ts` (`PartialType`). Los módulos con archivos propios (`clients`, `configurations`, `properties`) usan `entities/*.entity.ts` solo como tipo de referencia — Prisma es la fuente real del esquema.

## Guard de autenticación

`JwtAuthGuard` (Passport `AuthGuard('jwt')`) protege endpoints individualmente con `@UseGuards(JwtAuthGuard)`.

> Más detalle en la documentación privada (repositorio `bryan-agent`).

## Áreas cubiertas por módulo

| Módulo | Nota de detalle |
|---|---|
| `auth` | [02 - Autenticación y Sesiones](02%20-%20Autenticaci%C3%B3n%20y%20Sesiones.md) |
| `users`, `clients` | [03 - Usuarios y Clientes](03%20-%20Usuarios%20y%20Clientes.md) |
| `properties`, `property-interests` | [04 - Propiedades e Intereses](04%20-%20Propiedades%20e%20Intereses.md) |
| `processes`, `files`, `configurations` | [05 - Procesos, Archivos y Configuración](05%20-%20Procesos%2C%20Archivos%20y%20Configuraci%C3%B3n.md) |
| `blacklist` | [06 - Lista Negra](06%20-%20Lista%20Negra.md) |
| `notifications` (+ cola en `properties`) | [07 - Notificaciones y Colas](07%20-%20Notificaciones%20y%20Colas.md) |
| `google-contacts`, `sync-contacts` | [08 - Sincronización Google Contacts](08%20-%20Sincronizaci%C3%B3n%20Google%20Contacts.md) |
| `dashboard` | resumen de métricas para el panel — `GET /api/dashboard/overview`, `/properties/stats`, `/files/stats`, `/recent`, todos protegidos con `JwtAuthGuard`. |
