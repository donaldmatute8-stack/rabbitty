---
slug: 2026-12-01-mejoras-operacion
title: Mapa más fiel y admin móvil en piloto
date: 2026-12-01
category: IMPROVEMENT
audience: BUSINESS
tags: [mapa, admin, otp, operacion]
summary: El mapa ya no marca cerrado un negocio con caja abierta; admin móvil en piloto; OTP México temporal por Telegram o correo.
---

## Mapa: estado real, sin apagar negocios que siguen operando

- Solo se pinta **cerrado** cuando el horario y la caja están cerrados.
- **Sin caja** (`NO_TILL`) y **atendiendo fuera de horario** (`EXTENDED`) siguen abiertos.
- Se eliminó el tope de 4 h para el color del mapa: una caja abierta a medianoche ya no convierte el negocio en “cerrado”.
- Si la base del restaurante no responde, el estado queda **desconocido** (sin badge), no se inventa “cerrado”.

## Admin móvil: piloto controlado

Estamos preparando un acceso móvil de respaldo para dueños, con las operaciones de back-office que corresponden a cada tipo de negocio (catálogo, pedidos/citas, stock, reportes). Se activa por tenant en piloto; **el admin completo sigue siendo la vía principal** y no hay acción requerida de tu parte.

## OTP en México: temporalmente por Telegram o correo

El envío de SMS a números mexicanos aún no está habilitado en el proveedor. Mientras tanto:

- Si tu cuenta tiene **Telegram** vinculado, el código llega por el bot.
- Si no, usa **correo electrónico**.
- La opción SMS aparece deshabilitada para México y se habilitará automáticamente cuando el proveedor esté listo.

## Avisos largos en la web

Este tipo de comunicados vive en **/updates**. Las notificaciones enlazan aquí para que puedas leer el detalle completo, incluso si el push se recorta.
