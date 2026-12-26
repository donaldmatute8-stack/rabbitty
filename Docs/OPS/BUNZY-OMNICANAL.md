# Bunzy omnipresente — una verdad, varios canales

**Fuente única de identidad/hechos/guardrails:** `packages/api/src/services/bunzyCanonical.ts`
(`BUNZY_CORE_IDENTITY`, `BUNZY_CANONICAL_FACTS`, `BUNZY_CHANNEL_RULES`, `buildBunzyChannelPrompt(channel)`).

## Matriz de canales

| Canal | Motor | Contexto que SÍ usa | Comportamiento propio | Lo que NUNCA hace |
|---|---|---|---|---|
| App Rabbitter / Telegram MiniApp | `telegram-miniapp/src/lib/bunzy.ts` → `generateBunzyReply({channel:'app'})` + `buildSystemPrompt` | Usuario, saldo Bunz, hops, nivel, negocios reales, ubicación, RAG, FAQs | Concierge de consumo; puede proponer acciones/tarjetas in-app (reservar, pedir, QR, transferir) | Inventar negocios/saldos; hablar de caja/fiscal a un consumidor; mezclar tenants |
| WhatsApp usuario vinculado | Mismo `generateBunzyReply({channel:'whatsapp'})` | Mismo contexto del usuario resuelto por `users.phoneNumber`; historial compartido con el hilo `bot` de la app | Texto plano, ~120 palabras, sin tarjetas; acciones sensibles remiten a la app | Ejecutar transferencias/pagos; mandar HTML/tablas |
| WhatsApp lead (sin cuenta) | `generateBunzyGuestReply({channel:'whatsapp'})` en `bunzy.ts` | Identidad canónica + RAG + FAQs; **sin** datos de cuenta; conversación `wa_lead:<telefono>` | Embajador/marketing: explica Bunz, resuelve dudas y lleva a `/download`, `/negocios` o `/support` | Crear cuentas; inventar saldos; pedir OTP/contraseñas/PIN |
| Admin afiliado | `packages/api/src/routers/bunzy.ts` + `BUNZY_SYSTEM_DIRECTORY` | Datos vivos de la sucursal: caja, ventas 24h, Stripe, bóveda Bunz, negocio; índice de módulos/guías | Co-Pilot B2B operativo y de marketing; rutas exactas del admin y hilo Soporte 1:1 | Responder como concierge de consumo; dar datos de otro negocio; prometer acciones sin confirmación |
| Landing / soporte público | `www.rabbitty.me/api/support/bunzy` → proxy a `app.rabbitty.me/api/bunzy/public` → `generateBunzyGuestReply({channel:'landing'})` | Identidad canónica + RAG + FAQs; sin datos de cuenta | Soporte público y conversión; enlaces oficiales de descarga, alta de negocio y soporte | Inventar precios/montos/cuentas; usar una base de conocimiento paralela |

## Reglas de convivencia

- El **historial de WhatsApp de un usuario vinculado** se guarda en el mismo hilo `conversations(participant1=userId, participant2='bot')` que usa la app: Bunzy recuerda el contexto al cambiar de canal.
- Los **leads de WhatsApp** se guardan en un hilo separado `wa_lead:<telefono>` (no son usuarios ni sesiones). Al registrarse, el flujo de OTP crea/vincula su cuenta y a partir de ahí usa el hilo normal del usuario.
- Todos los prompts reciben `BUNZY_CORE_IDENTITY + BUNZY_CANONICAL_FACTS + reglas del canal + guardrails globales`; los datos vivos se inyectan encima, nunca al revés.
- Los enlaces oficiales salen de `BUNZY_PUBLIC_LINKS`; no se inventan dominios.
- **Estado:** `IMPLEMENTED + WIRED` en código local (commit pendiente de push/deploy). El motor admin y app/landing ya consumen el núcleo canónico; landing cae a su KB local solo si `app.rabbitty.me/api/bunzy/public` no responde.
