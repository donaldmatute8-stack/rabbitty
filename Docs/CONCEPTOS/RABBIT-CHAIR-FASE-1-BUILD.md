# Rabbit Chair · Fase 1 — plan de construcción (listo para ejecutar)

> Estado: **camino preparado**. Nada de esto está implementado todavía.
> Base ya en producción: landing privada, tokens, solicitudes y aprobación en God.

---

## 1. Alcance del MVP

| # | Entrega | Criterio de aceptación |
|---|---|---|
| 1 | **Activación** (drop) por sucursal | Se crea, se abre, se llena y se cierra sin tocar otras ventas |
| 2 | **Cupo** 1 / 10 / mixto, sin sobreventa | Dos pagos simultáneos no pueden tomar el mismo lugar |
| 3 | **Configurador** silencioso (app + QR) | El cliente elige sin hablar y la barra recibe la configuración |
| 4 | **Aporte libre ≥ $50**, solo tarjeta | No se puede pagar menos ni en efectivo |
| 5 | **POS “Rabbit Chair”** | Ver lugares, configuración, marcar *Servido*, cronómetro |
| 6 | **Cronómetro 10 min** desde servido | Al terminar, cambia el estado y avisa |
| 7 | **Drop con push** | Aviso al segmento (radio / miembros / lista de espera) |
| 8 | **Fecha aleatoria (Bunzy)** | Un clic elige día/hora dentro de la ventana |

Fuera del MVP: playlist automática en el local, sello en Vibe Passport, landing self-service, cobro del add-on.

---

## 2. Modelo de datos (migración `0033_rabbit_chair.sql`, restaurant DB)

```sql
create table if not exists "rabbitChairActivations" (
  "id" text primary key,
  "branchId" text not null references "branches"("id") on delete cascade,
  "name" text not null default 'La Silla',
  "status" text not null default 'DRAFT',      -- DRAFT|LIVE|SOLD_OUT|DONE|CANCELLED
  "format" text not null default 'TEN',        -- ONE|TEN|MIXED
  "menuMode" text not null default 'BOTH',     -- COFFEE|ALCOHOL|BOTH
  "capacity" integer not null default 10,
  "minContributionCents" integer not null default 5000,
  "durationMinutes" integer not null default 10,
  "cardOnly" boolean not null default true,
  "startsAt" timestamp,                        -- privado hasta el lanzamiento
  "revealAt" timestamp,                        -- cuándo se manda el push
  "randomWindowFrom" timestamp,
  "randomWindowTo" timestamp,
  "radiusMeters" integer,
  "playlist" text,
  "lightPreset" text,
  "bartenderMode" text not null default 'ROTATING', -- FIXED|ROTATING
  "createdAt" timestamp not null default now(),
  "updatedAt" timestamp not null default now()
);

create table if not exists "rabbitChairSlots" (
  "id" text primary key,
  "activationId" text not null references "rabbitChairActivations"("id") on delete cascade,
  "index" integer not null,
  "status" text not null default 'FREE',       -- FREE|HELD|PAID|SEATED|SERVED|DONE|EXPIRED
  "orderId" text,
  "userId" text,
  "guestName" text,
  "config" jsonb,
  "paidCents" integer,
  "paymentRef" text,
  "seatedAt" timestamp,
  "servedAt" timestamp,
  "endsAt" timestamp,
  unique ("activationId", "index")
);

create unique index if not exists "rabbitChairSlots_order_uidx"
  on "rabbitChairSlots" ("orderId") where "orderId" is not null;
```

Reglas:

- **Sin sobreventa**: al pagar se hace `update ... where status='FREE' returning *` (claim atómico); si no devuelve fila, se rechaza el cobro.
- **Idempotencia**: `paymentRef` único por intento (misma clave que el webhook de Stripe).
- La orden usa `orders.channel = 'RABBIT_CHAIR'` y un ítem placeholder "Rabbit Chair" con el monto aportado; **no toca el menú** del negocio.

---

## 3. API (router `rabbitChair.ts`)

| Procedimiento | Guard | Qué hace |
|---|---|---|
| `config` | `posProcedure` | Devuelve carta/configurador y reglas de la activación |
| `activate` | `adminOnlyProcedure` | Crea/edita la activación (formato, cupo, mínimo, duración, ventana) |
| `open` | `adminOnlyProcedure` | Pasa a `LIVE` y dispara el drop (push) |
| `randomDate` | `adminOnlyProcedure` | Bunzy elige día/hora dentro de la ventana |
| `slots` | `posProcedure` | Lista lugares con configuración y estado |
| `claim` | `posProcedure` | Toma un lugar (hold corto, 5 min) |
| `checkout` | `posProcedure` | Cobra el aporte con tarjeta, confirma pago y marca `PAID` |
| `markServed` | `posProcedure` | Marca `SERVED` y arranca `endsAt = now + duration` |
| `close` | `adminOnlyProcedure` | Cierra la activación y archiva |

**Pago**: reutiliza Stripe/POS. Prohibido efectivo cuando `cardOnly`. El monto se valida en servidor (`≥ minContributionCents`), nunca se confía del cliente.

---

## 4. Pantallas

### App (Rabbitters)
- Tarjeta teaser “La Silla” (visible solo si hay activación `LIVE` o próxima).
- Pantalla del drop: cupo restante, botón **Tomar la silla**.
- Configurador: pasos con opciones sensoriales (base, intensidad, textura, temperatura, dulzor, aroma, extra). Sin texto libre.
- Pago: montos sugeridos (50 / 80 / 120 / libre) y confirmación.
- Pase: QR + instrucciones (“llega, siéntate, no hables”) + cronómetro cuando esté servido.

### POS
- Pestaña **Rabbit Chair** (solo si hay activación abierta):
  - Cabecera: cupo, restante, tiempo medio.
  - Lista: `#`, nombre, configuración resumida, estado, cronómetro.
  - Acción principal: **Servido** (arranca 10:00) y **Terminar**.
  - Aviso visible: “pedido prepagado, no cobrar”.

### Admin
- Módulo **Rabbit Chair** (en el menú del negocio, no en God):
  - Asistente de 5 pasos (carta, formato, fecha, música, bartender).
  - Botón **Abrir la silla** y **Que Bunzy elija el día**.
  - Historial de activaciones y resultados.

---

## 5. Cronómetro

- Fuente de verdad: `servedAt` y `endsAt` en `activationSlots` (servidor).
- El cliente solo pinta el countdown de `endsAt`; si el dispositivo duerme, al volver recalcula.
- Al vencer: job ligero (o `setTimeout` en el POS) marca `DONE` y, si aplica, push “la luz cambió”.
- Nunca se cobra por exceder: el tiempo es parte de la experiencia, no un extra.

---

## 6. Drop y fecha aleatoria

1. El tenant define ventana (fechas + horario) y radio.
2. `randomDate` elige un slot válido: día dentro de la ventana, hora dentro del horario del negocio, sin chocar con otras activaciones.
3. `startsAt` queda privado; `revealAt` dispara el push.
4. Al llenarse: `SOLD_OUT`. Al terminar: `DONE`.

Segmentos posibles: radio (proximidad), miembros, lista de espera, todos los Rabbitters.

---

## 7. Feature flag y seguridad

- `RABBIT_CHAIR_ENABLED` por negocio (o `systemSettings`) para que solo los tenants aprobados lo vean.
- Permisos POS: `POS_CHARGE` para cobrar, `POS_CASH` **no** aplica (tarjeta obligatoria), `POS_SETTINGS` para configurar.
- Toda mutación pasa por `withOrderMutation` (ADR-018) cuando toca órdenes.
- Rate limit en `claim` y `checkout`.

---

## 8. Orden de implementación (checklist)

1. `0033_rabbit_chair.sql` + tablas en schema.
2. `packages/api/src/services/rabbitChair.ts` (claim atómico, validación de aporte, estados).
3. `packages/api/src/routers/rabbitChair.ts` + registro en `index.ts`.
4. Pago: reutilizar Stripe/POS; tests de doble cobro y sobreventa.
5. Pantalla POS “Rabbit Chair” (pestaña y acciones).
6. Configurador en app + QR (misma pantalla, sin login si el pase es válido).
7. Cronómetro (servidor + countdown).
8. Módulo admin (asistente + abrir + Bunzy aleatorio).
9. Push del drop.
10. Pruebas en branch sandbox de 626; después producción.

---

## 9. Pruebas mínimas

- Dos `checkout` simultáneos para el último lugar → uno falla con `SOLD_OUT`.
- Pago con monto < mínimo → rechazo.
- Pago con `cardOnly` y método efectivo → rechazo.
- `markServed` dos veces → idempotente.
- Cronómetro tras recargar el POS → sigue correcto (servidor manda).
- Activación cerrada no acepta nuevos pagos.

---

## 10. Decisiones aún abiertas

- ¿El configurador se llena antes o después de pagar? (recomendado: antes, para que la barra reciba todo).
- ¿La lista de espera entra automáticamente al liberar un lugar a los 10 min?
- ¿Playlist se guarda como preset (`TERROR|RITUAL|AFTER`) o como URL de Spotify?
- ¿El bartender rotativo se sortea entre staff activo del negocio?
