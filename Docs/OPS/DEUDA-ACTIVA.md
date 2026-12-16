# Deuda activa — Rabbitty

> Fuente única de pendientes. Última revisión: 2026-12-09.
> En las respuestas se referencia por ID (D1…D9); no se re-lista en cada mensaje.

## A. Bloqueado por terceros

| ID | Pendiente | Depende de | Siguiente paso concreto |
|----|-----------|------------|--------------------------|
| **D1** | Cerrar la inversión del checkout en 626 | Poncho (operación) | 1 producto, para llevar, **efectivo** (no Bunz). Anotar total del cliente vs. total del POS. Con eso se retira el alta local. |
| **D2** | Débito Bunz real controlado | Autorización de Marco | Monto mínimo + reembolso inmediato. Reversión disponible: `payments.refund` → `refundBunzPayment` (UI en Cuentas → Reembolsos). El camino de error ya está validado sin mover saldo. |
| **D3** | 2FA Admin/Afiliado | Implementación | El gate de 2FA solo existe para God Admin (`godProcedure` → cookie `god2faVerified`). Los admins de tenant no tienen gate y `ADMIN_2FA_ENFORCE` no lo activa: falta middleware + cookie por usuario y plan de recuperación. |
| **D4** | TLS con verificación en la app | Host real de `CORE_DATABASE_URL` (Vercel) | Confirmar que el certificado cubre ese nombre y activar `DATABASE_SSL_VERIFY=1`. Rollback: `DATABASE_SSL_VERIFY=0`. |
| **D5** | Pruebas físicas | Dispositivo | Impresos (papel/troquel/carpa) y pase Wallet en iPhone. |
| **D6** | KDS por eventos | Negocio con cocina | En pausa: 626 no tiene cocina. Hoy SSE + `refetchInterval` se quedan como están. |

## B. Deuda técnica de la Fase 1

- **Alta local del checkout**: sigue como respaldo hasta D1. Al retirarla bajan
  el baseline de importaciones y el trinquete ADR-018.
- **Fronteras de importación**: **41 imports en 35 archivos** (baseline).
  - Escrituras de pedidos/pagos: `pos/table-bill`, `track/[orderId]/cancel`,
    `pos/checkout`, `pos/claim-*`, `pos/reward`, `pos/voice-order`,
    `pay/*`, `business/scan/*`, `memberships/*`, `wishlist/gift/checkout`,
    `rabbit-chair/checkout|claim`, `reconciliation/request`, `location/*`,
    `admin/scaling`, `bot/webhook`.
  - Infraestructura: `telegram-miniapp/src/db/restaurant.ts`, `db/schema.ts`.
  - Meta: llegar a 0 imports de base en apps cliente.
- **Sombra del checkout**: activa solo en sandbox; se extiende o se retira con D1.
- **ADR-018**: 30 archivos / 120 escrituras; baja al retirar el respaldo (D1).

## C. Otros pendientes (no bloqueados por terceros)

- **Android**: sin pipeline (decisión: el binario es un WebView y cambia poco).
  Play Console cuesta $25 único. Push nativo requiere Firebase:
  `google-services.json` + `FIREBASE_SERVICE_ACCOUNT` (hoy la app es “build de
  prueba sin Firebase”).
- **iOS**: no se necesita pipeline.
- **Dependencias altas de tooling**: `tar` (Capacitor) y `zod` (eslint). No son
  de runtime; revisar con el próximo upgrade.
- **Token temporal**: `TEMPORARY_TOKEN` en `.env` para pruebas. **Borrar al
  terminar** la sesión de validación. El archivo está ignorado por git.
- **Trabajo local del usuario sin commitear**: `.gitignore` (hunk de
  `PRODUCTION-CONTRACT.local.md`) y `apps/pos/public/sw.js`.
- **Fastlane**: en pausa. Si se retoma: fastlane directo con
  `ruby/setup-ruby`, no la acción beta de 1 estrella.
- **Pre-cuenta del POS**: validada en 626 (imprimió). Si se quiere, extenderla al
  detalle de una comanda abierta.

## D. Convención

- Cada respuesta referencia estos IDs; no se re-explica la lista completa.
- Un pendiente se cierra solo con evidencia (prueba real, commit o captura).
- Nada se despliega ni se sube a GitHub sin autorización explícita en el turno.

## E. Lanzamiento Beta (captación de afiliados y Rabbititters)

Prioridad acordada el 2026-12-09. No todo lo urgente está en D1–D6.

### P0 — sin esto no se lanza

| ID | Qué | Evidencia / estado |
|----|-----|--------------------|
| **L1** | Pedido real en 626 (= D1) | Pendiente de operación |
| **L2** | Alta de afiliado end-to-end: registro → aprobación → ficha/menú → primer movimiento | Formulario y landing existen; **falta prueba completa** |
| **L3** | Alta de Rabbitter end-to-end: OTP/Telegram → sesión → primer movimiento | Rate limit existe; **falta prueba con usuario nuevo** |
| **L4** | Legal: términos, aviso de privacidad y aceptación registrada en el alta | `/legal`, `/privacy` y `@rabbitty/legal` existen; confirmar versión vigente |
| **L5** | Higiene de seguridad: borrar `TEMPORARY_TOKEN`, revisar rate limits de alta y sesiones de panel | Parcial |
| **L6** | Soporte y monitoreo para los primeros usuarios | Base existe (`/support`, `/api/health`) |

### P1 — recomendado antes de abrir

- **D3** 2FA para afiliados (hoy apagado).
- **D4** TLS con verificación (hoy solo cifrado).
- Push/email de retención.
- Atribución de beta (referidos/QR) para saber qué afiliado trae a quién.

### P2 — después de la beta

- D2 (Bunz controlado), D5 (físicos), D6 (KDS), pipeline Android, deuda de fronteras (41/35), Fastlane.

## F. Afiliados LITE (solo puntos, sin POS ni panel administrativo)

Revisión 2026-12-09. `participationModel = "LITE"`: perfil público, Bunz,
ofertas y validación de canjes. No hay POS, mesas ni KDS.

### Lo que ya existe

- Modelo y guardas: schema `participationModel`, POS bloqueado para LITE
  (`apps/admin/src/app/(pos)/layout.tsx`), mapa con horario
  (`packages/core/src/mapOpenState.ts`), consentimientos propios
  (`packages/api/src/routers/consents.ts`).
- Portal de negocio (`telegram-miniapp/src/app/business`): panel, **escáner con
  tres modos** (`mint` dar Bunz, `charge` cobrar Bunz, `redeem` validar canje),
  ofertas/stock, clientes y configuración. Sin gate por modelo: LITE puede usarlo.
- Ofertas: `POST /api/business/offers` (costo en Bunz, stock, límite por
  usuario, vigencia, imagen) y canje validado en
  `/api/business/campaigns/redemption` con idempotencia y presupuesto.
- Admin móvil `/m`: para LITE expone home, catálogo, clientes, reportes y
  configuración (`mobileAdmin.capabilities`).
- Ficha pública y feed: LITE participa con horario y Bunz aunque no tenga POS.

### Gaps

| ID | Gap | Evidencia |
|----|-----|-----------|
| **F1** | Alta self-service LITE | El modelo solo se cambia desde God (`god/tenants`); `/negocios` no ofrece “solo puntos” |
| **F2** | Portal de negocio no disponible en app nativa | `business/layout.tsx` redirige a `/` si `PlatformBridge.isNative()`: un afiliado solo-móvil no puede operar |
| **F3** | Navegación POS-céntrica | “Escáner (Caja)”, “Ofertas · Stock”; `/m` no incluye módulos de puntos/canjes |
| **F4** | Capacidad Bunz para emitir | `scan/mint` pasa por `checkOperation`/obligaciones; falta onboarding de respaldo y reglas claras |
| **F5** | Reportes LITE | `/m/reports` usa ventas POS; faltan puntos emitidos, canjes, clientes nuevos, recurrencia |
| **F6** | Canjes sin historial claro | La validación existe (modo `redeem`), falta bandeja/historial en el panel LITE |
| **F7** | Sin autoservicio ni sellos | Solo el negocio escanea al cliente; no hay QR del negocio ni tarjeta de visitas |
| **F8** | Ofertas complejas para LITE | El formulario pide stock, límite y vigencia; falta plantilla simple de “punto por compra” |

### Oportunidades (a evaluar)

1. Onboarding LITE en 3 pasos (negocio, horario, capacidad de puntos) con
   aprobación y capacidad Bunz inicial.
2. Panel “Puntos” en `/m`: acreditar, validar canje, historial y métricas.
3. Tarjetas de sellos (ej. 10 visitas → premio) además del cashback.
4. QR del negocio para que el cliente acumule sin que el staff escanee, con
   antiduplicado por tiempo/proximidad.
5. Campañas automáticas a inactivos/cumpleaños usando la audiencia de clientes.
6. Integración con el sistema propio del afiliado (ticket/OCR o API) para
   acreditar puntos sin escanear al cliente.
7. Métricas de retorno: visitas, clientes nuevos, canjes, costo en Bunz y ROI.
