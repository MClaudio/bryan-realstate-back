---
tags: [documentacion, backend, autenticacion]
fase: MVP
estado: vigente
---

# Autenticación y Sesiones

Módulo `auth` (`auth.controller.ts`, `auth.service.ts`, `jwt.strategy.ts`).

## Flujo de login

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant BE as Backend
  participant DB as PostgreSQL

  FE->>BE: POST /api/auth/login {username, password}
  BE->>DB: buscar usuario por username
  BE->>BE: bcrypt.compare(password, hash)
  alt credenciales válidas y usuario activo
    BE-->>FE: access_token (1d) + refresh_token (7d) + user + first_login
  else inválidas
    BE-->>FE: 401 Unauthorized
  end
```

- `access_token`: firmado con `JWT_SECRET`, expira según `JWT_EXPIRATION` (default `1d`). Payload: `{ username, sub: userId, type }`.
- `refresh_token`: firmado con `JWT_REFRESH_SECRET` (o `JWT_SECRET` si no está definido), expira en `JWT_REFRESH_EXPIRATION` (default `7d`).
- `first_login`: `true` si `hasChangedDefaultPassword` es `false` — el frontend fuerza el cambio de contraseña.
- Login rechaza usuarios con `isActive = false`.

## Renovación de sesión

`POST /api/auth/refresh` verifica el refresh token y emite un nuevo par de tokens.

## Recuperación de contraseña

`forgot-password` genera un token de un solo uso (`resetPasswordToken` + `resetPasswordExpires` en `User`) y lo envía por correo vía `EmailService` (SMTP configurable). `reset-password` lo consume.

## Guard y estrategia

`JwtStrategy` extrae el token del header `Authorization: Bearer <token>` y expone `req.user = { userId, username, type }`. `JwtAuthGuard` se aplica módulo por módulo — ver [09 - Referencia de Endpoints](09%20-%20Referencia%20de%20Endpoints.md).

## Sesión en el frontend

El token se guarda en `localStorage` (`token`, `refresh_token`, `user`) — ver [03 - Autenticación en Cliente](https://github.com/MClaudio/bryan-realstate-front/blob/dev/docs/03%20-%20Autenticaci%C3%B3n%20en%20Cliente.md).

> Más detalle en la documentación privada (repositorio `bryan-agent`).
