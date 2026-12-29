---
tags: [documentacion, backend, moc]
fase: MVP
estado: vigente
---

# Índice — Backend

NestJS 11 + Prisma + PostgreSQL. Prefijo global de API: `/api` (`main.ts`). 13 módulos de negocio registrados en `app.module.ts`.

- [01 - Estructura y Módulos](01%20-%20Estructura%20y%20M%C3%B3dulos.md)
- [02 - Autenticación y Sesiones](02%20-%20Autenticaci%C3%B3n%20y%20Sesiones.md)
- [03 - Usuarios y Clientes](03%20-%20Usuarios%20y%20Clientes.md)
- [04 - Propiedades e Intereses](04%20-%20Propiedades%20e%20Intereses.md)
- [05 - Procesos, Archivos y Configuración](05%20-%20Procesos%2C%20Archivos%20y%20Configuraci%C3%B3n.md)
- [06 - Lista Negra](06%20-%20Lista%20Negra.md)
- [07 - Notificaciones y Colas](07%20-%20Notificaciones%20y%20Colas.md)
- [08 - Sincronización Google Contacts](08%20-%20Sincronizaci%C3%B3n%20Google%20Contacts.md)
- [09 - Referencia de Endpoints](09%20-%20Referencia%20de%20Endpoints.md)

Ver también: [02 - Arquitectura General](general/02%20-%20Arquitectura%20General.md) · [03 - Modelo de Datos](general/03%20-%20Modelo%20de%20Datos.md)

> Los documentos numerados describen el estado del 2026-08-10 (Fase 1). Si algo no coincide con el código, manda el código.

## General

- [Contexto y problema](general/01%20-%20Contexto%20y%20Problema.md)
- [Arquitectura general](general/02%20-%20Arquitectura%20General.md)
- [Modelo de datos](general/03%20-%20Modelo%20de%20Datos.md)

## Despliegue

- [Despliegue con GHCR y EasyPanel](deploy-ghcr-easypanel.md)
- [Entorno de test](entorno-test.md)

## Planes e incidencias

- [PRD inicial](planes/prd-inmobiliaria.md)
- [Arquitectura técnica inicial](planes/technical-architecture-inmobiliaria.md)
- [Cambio de contraseña con validación](planes/Endpoint%20y%20Front%20para%20Cambio%20de%20Contrase%C3%B1a%20con%20Validaci%C3%B3n.md)
- [Subida de archivos detenida al 41 %](incidencias/debug-file-upload-stuck-41pct.md)

## Otros repositorios

- [`bryan-realstate-front`](https://github.com/MClaudio/bryan-realstate-front/blob/dev/docs/README.md): documentación del panel.
- `bryan-agent` (privado): flujos de n8n, seguridad, propuestas de mejora y notas de decisiones.
