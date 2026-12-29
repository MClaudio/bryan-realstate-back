---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Sincronización con Google Contacts

Dos módulos colaboran:

- **`google-contacts`**: cliente de la API de Google Contacts (autenticación OAuth2, lectura/escritura de contactos).
- **`sync-contacts`**: orquesta la sincronización bidireccional, protegido con `JwtAuthGuard`:
  - `GET /api/sync/google-auth-url` — inicia el flujo OAuth.
  - `POST /api/sync/google-auth-callback` — intercambia el código por tokens, persistidos en `GoogleAuthToken`.
  - `GET /api/sync/google-preview` — previsualiza cambios antes de aplicar.
  - `POST /api/sync/google-to-db` — importa contactos de Google hacia `clients`.
  - `POST /api/sync/db-to-google` — exporta clientes hacia Google Contacts.
  - `DELETE /api/sync/exclusions` — gestiona exclusiones (`ContactSyncExclusion`) para evitar reimportar duplicados descartados.

## Programación automática

`ScheduleModule` (registrado en `app.module.ts`) ejecuta la sincronización periódicamente según `CONTACTS_SYNC_CRON` (default `0 */6 * * *`, cada 6 horas).

## Auditoría

Cada corrida queda registrada en `ContactSyncLog` (`direction`, `importedCount`, `duplicateCount`, `excludedCount`, `invalidCount`, `details` JSON).

## Un solo token para todo el sistema

`GoogleAuthToken.provider` es único con default `"google"` — solo puede existir **una** cuenta de Google autorizada a la vez para todo el sistema (Contacts y, por separado, Calendar en n8n usan credenciales de Google independientes entre sí). Si la cuenta autorizada cambia de dueño o se revoca el acceso, la sincronización se detiene para todos los asesores simultáneamente.
