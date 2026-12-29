---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Usuarios y Clientes

## Usuarios (`users`)

CRUD completo protegido con `JwtAuthGuard` sobre todo el controlador (`@Controller('users') @UseGuards(JwtAuthGuard)`):

- `POST /api/users` — crear usuario interno (ADMIN/ACCOUNTING/EMPLOYEE).
- `GET /api/users`, `GET /api/users/:id`
- `PATCH /api/users/:id`
- `PATCH /api/users/:id/password` — cambio de contraseña, recibe `req.user` para reglas de autorización propias del servicio.
- `DELETE /api/users/:id`

> Más detalle en la documentación privada (repositorio `bryan-agent`).

## Clientes (`clients`)

CRUD estándar (`POST`, `GET`, `GET :id`, `PATCH :id`, `DELETE :id`), protegido con `JwtAuthGuard`. Campos relevantes del modelo `Client` (ver [03 - Modelo de Datos](general/03%20-%20Modelo%20de%20Datos.md)):

- `interestDescription` y `notes`: texto libre usado como entrada del matching de recomendaciones IA — ver 03 - Router HTTP (documentación privada, `bryan-agent`).
- `googleContactId` / `googleSyncedAt`: enlace con la sincronización de Google Contacts — ver [08 - Sincronización Google Contacts](08%20-%20Sincronizaci%C3%B3n%20Google%20Contacts.md).
- `userId`: relación opcional con el asesor (`User`) que originó/gestiona el cliente.

Los mismos clientes son creados también **desde WhatsApp** por la herramienta `Tool - Registrar Cliente` de n8n — ver 02 - Catálogo de Herramientas (documentación privada, `bryan-agent`).
