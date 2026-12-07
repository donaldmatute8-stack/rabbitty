# Auditoría del canal interno y escrituras (2026-12-07)

Alcance: lo añadido en la Fase 1 — `/api/internal/reads`,
`/api/internal/commands`, servicios de lectura/escritura y la sombra del
checkout. Revisión de código y pruebas; no incluye pentest de red.

## Controles verificados

- **Autenticación servidor-a-servidor**: `x-pay-secret` comparado con
  `timingSafeEqual`; sin secreto no se lee ningún dato. Probado: 401 sin
  secreto y con secreto erróneo.
- **Identidad**: `x-rabbitty-user` se lee **solo** después del secreto, con
  forma validada. Un cliente que envía la cabecera por su cuenta no obtiene
  nada: probado con balance 0 y 401.
- **Lista cerrada de comandos**: `request-cash`, `create-chat-order`,
  `preview-checkout`, `create-checkout-order`. Cualquier otro → 400.
- **Autorización por recurso**: pedir la cuenta exige mesa propia u orden
  propia; comprobante exige ser el cliente (403); historial y pedidos activos
  se filtran por el `userId` verificado.
- **Escrituras**: `withOrderMutation` donde aplica; orden + ítems del checkout
  en una transacción; idempotencia por clave única (probada con reintentos).
- **Logs sin PII**: solo estados y cifras (`[CHECKOUT_COMMAND_MISMATCH]`,
  `[CHAT ORDER]`, `[INTERNAL_*]`).
- **Sin caché** en respuestas internas y personales (`private, no-store`).

## Hallazgo corregido

- **Líneas de pedido sin validar en el comando de checkout.** Aceptaba precios
  `NaN`/negativos y cantidades fraccionarias o ≤ 0. El total positivo no lo
  cubría si se mezclaban líneas. Se añadió `validateOrderItems` (precio finito
  y ≥ 0, cantidad entera 1..999, máximo 100 líneas) con pruebas unitarias.

## Riesgos aceptados / pendientes

- **Token temporal en `.env`** para las pruebas: archivo ignorado por git, se
  elimina al terminar. No se versiona ni se imprime.
- **Sin rate limit propio en los comandos**: el borde público (sesión y rate
  limit) vive en la app; los comandos van detrás del secreto y son
  idempotentes. Si el secreto se filtrara, el límite sería la autorización por
  recurso, no la cuota.
- **2FA Admin/Afiliado**: implementado pero apagado (`ADMIN_2FA_ENFORCE`), falta
  prueba con cuenta de afiliado.
- **TLS de la app**: verificación opt-in; falta el host real de producción.
- **`preview-checkout`**: solo calcula y no escribe; acepta `itemsTotal`
  arbitrario por diseño (herramienta de comparación interna).
