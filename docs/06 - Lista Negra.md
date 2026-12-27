---
tags: [documentacion, backend]
fase: MVP
estado: vigente
---

# Lista Negra (Blacklist)

Módulo `blacklist`: CRUD estándar protegido con `JwtAuthGuard` sobre el modelo `Blacklist` (`firstName`, `lastName`, `phone`, `reason`).

## Uso desde el panel

El admin registra números que no deben ser atendidos (clientes conflictivos, spam, etc.) vía `POST/GET/PATCH/DELETE /api/blacklist`.

## Uso desde WhatsApp

El workflow principal de n8n (`Agente Bryan.json`) consulta esta misma tabla en cada mensaje entrante (`Verificar Blacklist`) **antes** de validar si el remitente es un asesor autorizado:

```sql
SELECT id, phone, reason, created_at FROM blacklist WHERE phone = $1 LIMIT 1;
```

> Más detalle en la documentación privada (repositorio `bryan-agent`).
