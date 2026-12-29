---
tags: [documentacion, negocio]
fase: MVP
estado: vigente
---

# Contexto y Problema

## El negocio

**Bryan Real State** es la operación inmobiliaria de Bryan Ulloa. Su modelo es simple: capta terrenos e inmuebles de propietarios, los publica/promociona, gestiona el proceso de venta con los clientes interesados y cobra una **comisión** cuando la propiedad se vende.

## El problema que origina el proyecto

Bryan atiende la mayor parte de su negocio por **WhatsApp**. A medida que crece su cartera de propiedades y clientes, el volumen de mensajes lo desborda:

- No alcanza a responder a todos los interesados a tiempo.
- Conversaciones se le pasan por alto entre la operación diaria (visitas, papeleo, llamadas).
- Cada mensaje no atendido a tiempo es un **cliente potencial que se pierde** frente a la competencia.

El objetivo del proyecto no es solo tener un sistema de administración de propiedades, sino **reducir la carga de mensajería manual** de Bryan mediante automatización, sin perder el control ni la trazabilidad de la información del negocio.

## Alcance del proyecto — dos fases

**Fase 1 (implementada, documentada aquí):**
1. Panel de administración web: gestión de propiedades, clientes, usuarios internos, lista negra, procesos de compra/venta, archivos y configuración de empresa.
2. Automatización en n8n para que **el administrador/asesor** (no el cliente final) pueda, por WhatsApp, consultar propiedades, registrar clientes, vincular interesados, actualizar procesos y agendar citas conversando con un agente de IA ("Polo"). Ver Automatización Admin (documentación privada, `bryan-agent`).
3. Un puente entre el backend y n8n para recomendar clientes potenciales cuando se registra o actualiza una propiedad. Ver Router HTTP (documentación privada, `bryan-agent`).

**Fase 2 (fuera de alcance de este trabajo):** automatización orientada al **cliente final** — hoy no implementada, ver 01 - Estado Actual (No Implementado) (documentación privada, `bryan-agent`). Los requerimientos de esta fase se documentarán aparte cuando se definan.

## Quién usa el sistema hoy

Según `UserType` en el modelo de datos ([03 - Modelo de Datos](03%20-%20Modelo%20de%20Datos.md)): `ADMIN`, `ACCOUNTING`, `EMPLOYEE`. En la práctica, solo el flujo de WhatsApp valida contra usuarios de tipo `ADMIN` — ver 01 - Agente WhatsApp (Polo) (documentación privada, `bryan-agent`).

## Documentos fuente

Este análisis se apoya en el PRD y la arquitectura técnica preexistentes del proyecto:
- [PRD](../planes/prd-inmobiliaria.md)
- [Arquitectura técnica](../planes/technical-architecture-inmobiliaria.md)

y en la lectura directa del código en `backend/`, `frontend/` y los workflows en `Bryan Agente/`.
