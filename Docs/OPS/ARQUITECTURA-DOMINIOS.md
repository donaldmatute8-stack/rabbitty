# Arquitectura por dominios: revisión del video y plan

**Fecha:** 2026-12-04
**Estado:** análisis y plan. **No se cambió la arquitectura.**
**Referencia:** video `IMG_0535.MP4` (Uber: 2,200 microservicios → ~70 servicios de dominio).

---

## 1. Lo que plantea el video (y por qué aplica)

Mensaje central: Uber llegó a ~2,200 microservicios críticos, tantos que un cambio
sencillo era casi imposible; lo ordenaron en **~70 servicios orientados a dominio**.
Tres reglas que se ven en el video:

1. **Agrupar por dominio** (tarifas, emparejamiento…), no por capa técnica.
2. **Capas con dependencia en un solo sentido**: Edge → Presentación → Producto →
   Negocio → Infraestructura. Arriba puede llamar abajo; abajo no llama arriba.
3. **Nadie entra desde fuera**: solo el gateway expone; las tarifas/dominios no se
   tocan directamente desde el exterior.

Y una idea clave que suele ignorarse: **dentro del dominio puede haber un “monolito”
grande**. El objetivo no es tener 70 microservicios pequeños, sino **70 fronteras
claras**. Eso es exactamente lo que nos conviene: no partir por partir.

## 2. Estado actual de Rabbitty (mapa real)

**Monorepo** con apps y paquetes compartidos:

```
apps/        admin · pos · kds            (Next.js)
landing-page/                             (Next.js, www)
telegram-miniapp/                         (Next.js + Capacitor, app.rabbitty.me)
packages/    api · auth · events · legal · ui · design
             database-core · database-restaurant · bunz · config · capacitor-rabbitty-scanner
```

**Despliegues:** Railway (admin, landing, kds, bot, oracle) y Vercel (telegram-miniapp,
landing). **Datos:** Neon (core y restaurant en la misma base `neondb`).

**Bordes actuales:**
- `admin/api/trpc` es el API principal (POS, pagos, membresías, CRM…).
- `telegram-miniapp` tiene rutas REST propias **y acceso directo a la base**
  (`@rabbitty/database-core`, `@rabbitty/database-restaurant`, `pg`).
- Canal interno app→admin (`x-pay-secret`) para pagos.
- Event bus en proceso (`@rabbitty/events`) + outbox de notificaciones.

**Diagnóstico:** somos un **monolito modular** con buena tipificación (Zod/tRPC/Drizzle)
y un solo equipo. Eso da velocidad; lo que no da es escala organizativa ni aislamiento
de fallos. Las violaciones a las reglas del video son tres:

| Regla | Estado actual |
|---|---|
| Agrupar por dominio | Parcial: `api` contiene POS, pagos, membresías, CRM, IA en un router gigante (`pos.ts` ~4.8k líneas) |
| Dependencia en un sentido | Rota: la app móvil escribe/lee la base directo; `api` importa esquemas de dos bases y hace joins entre dominios |
| Solo el gateway expone | No hay gateway único: conviven tRPC del admin, REST del miniapp y acceso directo a DB |

Riesgo principal si crecemos así: **monolito distribuido** (servicios separados por red
pero acoplados por base de datos), que es peor que el monolito actual.

## 3. Mapa de dominios propuesto

| Dominio | Responsabilidad | Datos que debería poseer | Hoy vive en |
|---|---|---|---|
| Identidad y acceso | cuentas, sesiones, roles, 2FA/passkeys, staff/PIN | `users`, `webSessions`, `passkeys`, `trustedSessions`, `staff` | api/auth + admin |
| Negocios y catálogo | afiliados, sucursales, menú, precios, horarios | `ownedBusinesses`, `restaurants`, `branches`, `menuItems` | core/restaurant |
| Pedidos y POS | órdenes, comandas, mesas, etapas, KDS | `orders`, `orderItems`, `tableSessions`, `orderEvents` | api (pos) + app |
| Pagos y ledger | intents, liquidación, comisiones, contracargos | `paymentIntents`, `payments`, `webSessions` de pago | api (payments) + app |
| Lealtad (Bunz) | emisión, canje, transferencias, topes | `ledgerEntries`, reglas de emisión | api + app |
| Membresías | planes, suscripciones, derechos, pases | `membership*` | api |
| Notificaciones | in-app, push, email, outbox | `notifications*`, `outbox` | api + app |
| Descubrimiento/CRM | feed, mapa, atribución, campañas | proyecciones de lectura | api + landing |

**Regla práctica:** cada dominio es dueño de sus tablas. Los demás leen por API o por
eventos/proyecciones, no por SQL directo.

## 4. Plan por fases (empezando por lo que no rompe)

### Fase 0 — Fronteras visibles (1 semana, riesgo bajo)
- Mapa de dependencias real (`madge`/`dependency-cruiser`) y **lint de imports**:
  prohibir que la app importe `database-*` y que un dominio importe tablas de otro.
- Congelar el crecimiento: **ningún acceso nuevo a DB desde `telegram-miniapp`**.
- Declarar contratos por dominio (Zod ya está) en un paquete `contracts` (o reutilizar
  `@rabbitty/events` para eventos).

### Fase 1 — Gateway único (2–3 semanas, riesgo medio)
- La app móvil deja de hablar con la base: todo pasa por el API (tRPC/REST) con
  token de servicio y rate limit.
- Un solo punto de entrada externo por superficie (`admin/api/trpc`, API pública de la
  app) y regla “nadie toca la DB desde el cliente”.
- Medir latencia y errores por endpoint antes/después; rollback por feature flag.

### Fase 2 — Propiedad de datos y eventos (3–4 semanas, riesgo medio-alto)
- Esquema por dominio (mismo cluster al inicio, distinto *schema* o base lógica).
- Sustituir joins entre dominios por proyecciones/eventos (el outbox de notificaciones
  ya es el patrón; generalizarlo).
- Idempotencia y deduplicación en todos los consumidores.

### Fase 3 — Extraer 1 dominio (el que más duela)
- Candidatos: **Pagos/ledger** (aislamiento y auditoría) o **Notificaciones** (ya tiene
  outbox y no bloquea la venta).
- Strangler: el gateway enruta por porcentaje; el dominio viejo sigue vivo hasta que el
  nuevo demuestre paridad. Nunca big-bang.

### Fase 4 — Listo para escalar
- Pooling de conexiones por servicio, réplicas de lectura para catálogo/feed, colas para
  trabajos, trazas (OpenTelemetry) y SLOs por dominio.
- Métricas para decidir extracciones: p95 por endpoint, acoplamiento de despliegue
  (¿cuántas apps cambian por un release?), incidentes que tumban más de un dominio.

## 5. Qué NO hacer

- **No** partir en 70 servicios ahora: sin equipos por dominio se paga el costo de red
  sin el beneficio.
- **No** separar servicios dejando la base compartida: eso es un monolito distribuido.
- **No** big-bang: cada extracción con ruta dual y flag.
- **No** mover `kds`/`pos` antes de estabilizar pedidos y pagos: son el camino crítico.

## 6. Lo que ya tenemos a favor

- Contratos con Zod y tRPC, esquemas Drizzle por base, event bus y outbox.
- Health checks por base (app y admin) y smoke de despliegue.
- Un solo equipo: se puede avanzar por fases sin coordinar 20 equipos (la ventaja que
  Uber no tenía).

## 7. Decisión propuesta

Empezar por **Fase 0 + Fase 1** (fronteras y gateway), que son las que más reducen riesgo
sin tocar la operación. Con eso, “prepararnos para escalar” deja de ser un rediseño y pasa
a ser una serie de cortes pequeños, medibles y reversibles.
