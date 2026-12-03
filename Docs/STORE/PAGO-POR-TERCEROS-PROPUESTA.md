# Pago de la cuenta de otro Rabbitter · propuesta (no ejecutada)

**Estado:** base legal y evidencia implementadas (sin deploy). Motor de aprobación del dueño: pendiente.
**Fecha:** 2026-12-03
**Distribución Android:** la app se publica en `/updates`, no en Play Store. Por eso no hay `assetlinks.json` todavía; los App Links https quedan para cuando exista una firma estable y verificable.
**Alcance:** pagar desde la app la cuenta que otro Rabbitter generó, con consentimiento
del dueño, términos y decisión sobre los Bunz.

---

## 1. Qué existe hoy (verificado)

| Pieza | Estado | Dónde |
|---|---|---|
| QR / link de pago en dominio con Universal Links | Hecho | `pos.ts` (`createStripeChargeIntent`, `sendBillToCustomer`), `landing-page/src/app/pay/[orderId]` |
| `/pay` abre la app sin sesión y ofrece fallback al navegador | Hecho | `telegram-miniapp/src/app/pay/[orderId]/page.tsx`, `AuthProvider` (`/pay` público) |
| Confirmación explícita si la cuenta es de otra persona + T&C | Hecho (solo UI) | misma página + `GET /api/pay/context` |
| PII de la orden en la página pública | Reducido (sin teléfono/customerId) | `payments.getOrderForPayment` |
| Bunz / Mercado Pago de terceros | Bloqueado en servidor | `api/pay/bunz-pay`, `payments` (owner checks) |
| Tarjeta de terceros | Permitido (paga quien tenga el link) | carril Stripe web/app |
| Aceptación de Términos de pago por terceros | **Hecho** (documento `pago-terceros`, v2026-12-03.1) | `packages/legal/src/documents.ts`, `src/app/pay/[orderId]/page.tsx` |
| Evidencia de la aceptación | **Hecho** (bitácora `order_events`, versión y usuario) | `src/app/api/pay/third-party/accept/route.ts` |
| Enlace de pago firmado con caducidad (12 h) | **Hecho**; sin token no se muestran datos | `packages/api/src/services/payLinkToken.ts` |
| Aceptación atada al flujo (token de 5 min emitido por `/api/pay/context`) | **Hecho** | `telegram-miniapp/src/lib/payFlowToken.ts` |
| Aprobación del **dueño** de la cuenta | **Pendiente** (el pagador declara conformidad) | — |
| Cesión de Bunz de la compra al que paga | **Pendiente** | — |

Hoy un tercero paga con tarjeta después de aceptar los Términos del Pago de Cuentas
de Terceros. El enlace del QR/WhatsApp lleva un token firmado con caducidad (sin él no
se muestran datos de la cuenta) y la aceptación exige un token de flujo emitido al
consultar esa cuenta, y se registra en la bitácora con versión y usuario.
La aprobación explícita del dueño (notificación + aceptación) sigue siendo el
siguiente paso.

## 2. Decisiones que se necesitan (producto / legal)

1. **¿El dueño debe aprobar antes de que se cobre?** Recomendado: sí. Evita cargos
   no consentidos y alinea con `pos.requestChargeApproval` (que ya existe para el POS).
2. **¿Quién recibe los Bunz del ticket si paga un tercero?** Recomendado: el dueño por
   defecto, con opción explícita “ceder los Bunz al que paga”.
3. **Texto legal y versión.** Necesita un documento de “pago por terceros” con versión
   (`terms_version`) y registro de aceptación (usuario, fecha, versión, IP).
4. **Límite y caducidad.** Propuesta: autorización válida 10 min, monto máximo por
   transacción, una sola cuenta por autorización.

## 3. Flujo propuesto (con aprobación previa)

```
Tercero abre /pay/<orderId>
   │
   ├─ /api/pay/context → isOwner=false, ownerName, total
   │
   ├─ Tercero acepta términos → POST /api/pay/third-party/request
   │      · crea autorización PENDING (10 min)
   │      · push al dueño: "X quiere pagar tu cuenta de $155 en 626 Café"
   │
   ├─ Dueño abre la solicitud (aprobaciones)
   │      · ve monto, negocio, quién paga
   │      · acepta T&C (versión) → elige destino de Bunz (él / quien paga)
   │      · APPROVE / REJECT
   │
   ├─ Tercero recibe aviso en la app (polling o push)
   │      · si APPROVED → se habilita el cobro con tarjeta
   │      · si REJECTED / expiró → se cierra sin cobro
   │
   └─ Pago con tarjeta (Stripe) → orden COMPLETED
          · Bunz de la compra al destino elegido
          · push a ambos con el comprobante
```

Regla dura: **no se crea el intent de cobro hasta que la autorización está APPROVED**.
Así el dinero nunca se mueve antes del consentimiento. (Alternativa con Stripe:
`capture_method: manual` + captura tras aprobación; más complejo y con más estados.)

## 4. Modelo de datos propuesto (aditivo)

`third_party_payments` (nueva, `packages/database-core` o `database-restaurant` según
dónde viva la sesión de pago; recomendado `database-restaurant` junto a `pos_charge_requests`):

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid | |
| `orderId` | uuid | FK `orders` |
| `branchId` | text | |
| `ownerUserId` | text | dueño de la orden |
| `payerUserId` | text | quien paga |
| `amount` | real | congelado al solicitar |
| `status` | text | `PENDING` \| `APPROVED` \| `REJECTED` \| `EXPIRED` \| `CHARGED` |
| `termsVersion` | text | aceptación del pagador |
| `ownerTermsVersion` | text | aceptación del dueño |
| `ownerTermsAcceptedAt` | timestamp | |
| `bunzRecipient` | text | `OWNER` \| `PAYER` |
| `expiresAt` | timestamp | +10 min |
| `createdAt` / `updatedAt` | timestamp | |

Índices: `(orderId, status)`, `(ownerUserId, status)`, único parcial `(orderId)` con
`status='PENDING'` para no tener dos solicitudes vivas de la misma cuenta.

## 5. Endpoints propuestos

| Endpoint | Tipo | Reglas |
|---|---|---|
| `POST /api/pay/third-party/request` | auth | orden abierta, no propia, monto server-side, una solicitud viva, T&C versión actual |
| `GET /api/pay/third-party/status?orderId=` | auth | solo dueño o pagador |
| `POST /api/pay/third-party/respond` | auth | solo dueño; APPROVE/REJECT; guarda T&C; define `bunzRecipient` |
| `POST /api/pay/third-party/cancel` | auth | solo pagador/dueño, antes de cobrar |

El cobro sigue usando `/api/pay/setup` (Stripe) con una validación extra: si
`order.customerId !== caller.id`, exigir una autorización `APPROVED` para esa orden y
pagador, y consumirla (`CHARGED`) en el mismo paso atómico que el intent.

## 6. Notificaciones y T&C

- Push al dueño al solicitar (tipo `PAYMENT_APPROVAL`, ruta `/approvals` o la página de
  la cuenta) y al pagador cuando responda.
- Push a ambos al completarse, con el comprobante.
- T&C: dos aceptaciones separadas (pagador al solicitar, dueño al aprobar) con versión.
  Sin la del dueño no hay APPROVED.
- Reusar el patrón de `pos_charge_requests` (expiración, `status`, notificación), no
  inventar otro motor de aprobaciones.

## 7. Bunz y comisiones

- El cashback del ticket se calcula sobre el pago y hoy se acredita al `customerId`
  (dueño). Con `bunzRecipient = PAYER`, el asiento debe ir al pagador; requiere pasar
  el destino al motor de recompensa y dejarlo en `order_events` para auditoría.
- La comisión de plataforma no cambia: se calcula sobre el ticket, no sobre quién paga.
- Bunz como medio de pago sigue bloqueado para terceros en esta fase (solo tarjeta).

## 8. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Cobro sin consentimiento | Nada se cobra sin `APPROVED`; el intent nace después |
| Doble cobro (POS + tercero) | El settle del POS cierra la orden; `paymentCore` rechaza órdenes cerradas |
| Autorización reutilizada | Consumo atómico a `CHARGED` + `idempotencyKey` por autorización |
| PII en el link | Ya reducida; no devolver teléfono/correo en `/pay` |
| Disputas | Guardar T&C, IP, timestamps y quién pagó (`payerUserId` en el intent) |

## 9. Criterios de aceptación

1. Un tercero **no** puede cobrar sin autorización `APPROVED` vigente.
2. El dueño ve monto, negocio y pagador antes de aceptar; sin T&C no puede aprobar.
3. Expirada la autorización, el cobro se rechaza con mensaje claro en ambos lados.
4. Los Bunz van al destino elegido y queda rastro en `order_events`.
5. Doble clic o reintento no genera dos cobros ni dos autorizaciones.

## 10. Orden de implementación

1. Tabla + endpoints de solicitud/estado (sin cobro aún) + push. **Riesgo medio.**
2. Pantalla de aprobación del dueño (T&C + destino de Bunz). **Riesgo bajo.**
3. Candado en `/api/pay/setup` para terceros + consumo de autorización. **Riesgo alto, con pruebas.**
4. Cesión de Bunz. **Riesgo medio** (motor de recompensas).

Nada de esto se ejecutó. Requiere: texto legal con versión, decisión sobre Bunz y
ventana de pruebas con dos cuentas reales en staging.
