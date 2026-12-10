# QA · LITE y pendientes de prueba

> Estado: LITE desplegado en `f1aa2819` (2026-12-09).
> Este documento es la lista viva de lo que falta probar y con qué cuenta.

## 1. Ya verificado en producción

- Smoke 17 checks OK; admin y app en el commit desplegado.
- Rutas nuevas sin sesión: 401 (`orders`, `accounting`, `pin`, `redemptions`).
- Con sesión: 200 en `orders`, `accounting`, `pin`, `redemptions` y el `ledger`
  histórico (restaurado, sin cambios).
- `pay/capabilities` de 626: Bunz sí, tarjeta no (misma razón de Connect).
- PIN inválido: 400 de formato, sin escribir.
- POS: checkout, tarjeta y Bunz sin cambios.

## 2. Pendiente en el admin (God)

Requisitos: sesión de God Admin con 2FA.

| # | Prueba | Cómo | Criterio |
|---|---|---|---|
| A1 | Alta LITE | Enviar `/negocios` eligiendo “Solo puntos” con datos reales de Bucerías | Aparece en God → Tenants como `PENDING` con modelo **LITE** |
| A2 | Aprobación | Aprobar desde Tenants | El negocio pasa a `APPROVED`; se crea restaurante/sucursal; topes Bunz |
| A3 | Modelo visible | Abrir el tenant | Se ve LITE y el cambio a POS está disponible con confirmación |
| A4 | Capacidades | Revisar el negocio | `rabbityPay` apagado; dar/cobrar/canjear Bunz disponibles |
| A5 | Connect | Stripe → conectar cuenta **test** de la sucursal | `chargesEnabled=true`; el portal LITE muestra “Cobrar” |
| A6 | Rechazo | Rechazar un alta de prueba | No crea sucursal ni topes; el solicitante no entra |

## 3. Pendiente con Stripe test

| # | Prueba | Criterio |
|---|---|---|
| B1 | Cobro LITE de $10 | `/business/charge` genera QR/link; el cliente paga con tarjeta test |
| B2 | Webhook | La orden pasa a `PAID`; el pago aparece en el historial del cliente |
| B3 | Cashback | Se acredita Bunz sobre la parte fiat (sin ítems) |
| B4 | Idempotencia | Repetir el mismo cobro devuelve la misma orden y link |
| B5 | Reembolso | `payments.refund` revierte el cobro y el asiento |
| B6 | Sin Connect | Un LITE sin Connect **no ve** “Cobrar”; puede cobrar Bunz |

## 4. Pendiente como afiliado LITE

| # | Prueba | Criterio |
|---|---|---|
| C1 | Escáner: dar puntos | Escanear un Rabbitter, monto, acredita Bunz |
| C2 | Escáner: cobrar Bunz | Cobra al Rabbitter con aprobación; queda registrado |
| C3 | Escáner: canje | Validar código; con PIN si está configurado |
| C4 | PIN | Configurarlo en Ajustes; sin PIN correcto no valida |
| C5 | Pedidos | Un pedido de la app aparece en la bandeja con su canal |
| C6 | Contabilidad | Totales del día; CSV descargable con los movimientos |
| C7 | Navegación | Solo ve módulos de LITE; no aparece POS |

## 5. Pendiente como Rabbitter

| # | Prueba | Criterio |
|---|---|---|
| D1 | Pedido en 626 | Total correcto en POS; se cobra o cancela |
| D2 | Canje | Compra oferta con Bunz, recibe código, el negocio lo valida |
| D3 | Historial | El pago aparece con su monto y moneda |

## 6. Pendiente en dispositivo / Telegram

| # | Prueba | Criterio |
|---|---|---|
| E1 | Portal LITE en app nativa | Afiliado entra a `/business`; consumidor vuelve a la app |
| E2 | Bot `/start` | Sin botón “Abrir Rabbitty” (menú default) |
| E3 | Soporte | Llegar a soporte desde el portal y desde el bot |

## 7. Agregadores

| # | Prueba | Criterio |
|---|---|---|
| F1 | Uber Eats | Conectar tienda, recibir un pedido, verlo en `/business/orders` |
| F2 | Rappi / Didi | **No integrados**: solo tipo y formato legacy; requiere webhook firmado |

## 8. Cuentas y datos necesarios

- Sesión **God Admin** (2FA).
- Un negocio **LITE de prueba** en Bucerías (o Ka13 adaptado a LITE).
- Cuenta **Stripe test** conectada a la sucursal del negocio de prueba.
- Un **Rabbitter** con saldo Bunz y la app.
- Un **operador** con PIN (para canjes).
- Credenciales de **Uber Eats sandbox** para F1.

## 9. Evidencia

Por cada prueba: captura o dato (hora, negocio, total, estado) y, si falla, el
mensaje exacto. Sin evidencia se marca `NOT VERIFIED`.

## 10. Citas: estado del despliegue (2026-12-10)

- Migración `0054` falló a medias (FK `staffId` uuid contra `staff.id` text) y
  el predeploy del admin abortó. Se corrigió y se añadió `0055` idempotente.
- **La base quedó reparada**: `GET /api/business/agenda` y `/services`
  responden **200**; `appointments` existe.
- **El admin sigue en el commit anterior** (`955c0df`) aunque la app está en
  `c9898b33`. Consecuencias hasta que despliegue:
  - `businessRead` no expone `servicesEnabled`/`rabbityPayEnabled`; la ficha usa
    el fallback por categoría.
  - `pay/capabilities` no respeta todavía `rabbityPay` (un LITE con Connect
    podría ver tarjeta).
  - La conciliación de la seña (`appointment:<id>` → `paymentStatus=PAID`) no
    corre en el admin.
- Acción: revisar Railway del admin (deploy fallido o auto-deploy apagado) y
  redesplegar `c9898b33`. El health debe mostrar ese commit.
- Nota: en Ka13 quedó un servicio “Prueba diagnóstico” pausado (sandbox).
