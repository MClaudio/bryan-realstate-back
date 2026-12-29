---
tags: [documentacion, backend, referencia]
fase: MVP
estado: vigente
---

# Referencia de Endpoints

Prefijo global `/api`. "Guard" es el guard de NestJS que protege cada ruta.

| Ruta | Método | Guard | Módulo |
|---|---|---|---|
| `/auth/login` | POST | ninguno (público) | auth |
| `/auth/refresh` | POST | ninguno (verifica refresh token) | auth |
| `/auth/forgot-password`, `/reset-password` | POST | ninguno (público) | auth |
| `/users` | GET/POST | JwtAuthGuard | users |
| `/users/:id` | GET/PATCH/DELETE | JwtAuthGuard | users |
| `/users/:id/password` | PATCH | JwtAuthGuard | users |
| `/clients` | GET/POST | JwtAuthGuard | clients |
| `/clients/:id` | GET/PATCH/DELETE | JwtAuthGuard | clients |
| `/properties/resolve-maps-url` | GET | — | properties |
| `/properties/:id/recommendations` | POST | JwtAuthGuard | properties |
| `/properties` | GET/POST | JwtAuthGuard | properties |
| `/properties/public` | GET | público | properties |
| `/properties/featured` | GET | sin guard (filtrado correcto) | properties |
| `/properties/cities`, `/current-sequence` | GET | JwtAuthGuard | properties |
| `/properties/:id` | GET/PATCH/DELETE | JwtAuthGuard | properties |
| `/property-interests` | GET/POST | JwtAuthGuard | property-interests |
| `/property-interests/:id` | GET/PATCH/DELETE | JwtAuthGuard | property-interests |
| `/processes` | GET/POST | JwtAuthGuard | processes |
| `/processes/:id` | GET/PATCH/DELETE | JwtAuthGuard | processes |
| `/blacklist` | GET/POST | JwtAuthGuard | blacklist |
| `/blacklist/:id` | GET/PATCH/DELETE | JwtAuthGuard | blacklist |
| `/files` | GET/POST | JwtAuthGuard | files |
| `/files/:id` | DELETE | JwtAuthGuard | files |
| `/public/files/:id` | GET | público (redirect a URL firmada) | files |
| `/configuration` | GET/POST/PATCH | JwtAuthGuard | configurations |
| `/dashboard/overview`, `/properties/stats`, `/files/stats`, `/recent` | GET | JwtAuthGuard | dashboard |
| `/notifications` | GET | JwtAuthGuard | notifications |
| `/notifications/:id` | GET | JwtAuthGuard | notifications |
| `/notifications/:id/read` | PATCH | JwtAuthGuard | notifications |
| `/sync/google-auth-url` | GET | JwtAuthGuard | sync-contacts |
| `/sync/google-auth-callback` | POST | JwtAuthGuard | sync-contacts |
| `/sync/google-preview` | GET | JwtAuthGuard | sync-contacts |
| `/sync/google-to-db`, `/db-to-google` | POST | JwtAuthGuard | sync-contacts |
| `/sync/exclusions` | DELETE | JwtAuthGuard | sync-contacts |

> Más detalle en la documentación privada (repositorio `bryan-agent`).
