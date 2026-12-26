# WhatsApp: plantillas, ventana de 24 h, embudos y SEO/GEO/AEO

## 1. Ventana de 24 h de Meta

- Si el usuario **escribe primero**, se abre una ventana de servicio de 24 h: Bunzy puede responder texto libre (y se persiste en el hilo).
- **Fuera de esa ventana** solo se puede iniciar con una **plantilla aprobada**:
  - `AUTHENTICATION`: códigos de acceso/2FA.
  - `UTILITY`: seguimiento de una conversación/transacción existente (pedido, reserva, saldo Bunz, soporte, membresía).
  - `MARKETING`: promoción, reactivación, referidos, novedades; requiere **opt-in** previo y Meta puede aplicar tarifa distinta.
- Regla operativa: si el último mensaje del usuario tiene >24 h, el sistema debe usar `sendWhatsAppTemplate(...)` con la plantilla de la clave correspondiente; nunca mandar texto libre a ciegas.

## 2. Catálogo de plantillas (fuente: `telegram-miniapp/src/lib/whatsappTemplates.ts`)

| Key | Nombre | Categoría | Uso | Params body |
|---|---|---|---|---|
| `otp` | `rabbitty_otp` | AUTHENTICATION | Login/2FA con botón copy_code | `codigo` |
| `order_status` | `rabbitty_pedido_estado` | UTILITY | Estado de pedido POS/app/agregador | `nombre, folio, negocio, estado` |
| `reservation_confirmed` | `rabbitty_reserva_confirmada` | UTILITY | Reserva confirmada/recordatorio | `nombre, negocio, personas, fecha_hora` |
| `bunz_credited` | `rabbitty_bunz_acreditados` | UTILITY | Bunz acreditados/canje y saldo | `nombre, monto_bunz, negocio, saldo_bunz` |
| `business_status` | `rabbitty_negocio_estado` | UTILITY | Alta/verificación de negocio | `nombre, negocio, estado, url_siguiente` |
| `support_update` | `rabbitty_soporte_actualizado` | UTILITY | Actualización de caso de soporte | `nombre, resumen` |
| `membership_expiry` | `rabbitty_membresia_por_vencer` | UTILITY | Vencimiento de membresía | `nombre, membresia, negocio, fecha` |
| `offer_nearby` | `rabbitty_oferta_cerca` | MARKETING | Oferta de negocio cercano (opt-in) | `nombre, negocio, oferta, vigencia` |
| `winback` | `rabbitty_reactivacion` | MARKETING | Reactivación de Rabbitter inactivo (opt-in) | `nombre, saldo_bunz` |
| `referral_invite` | `rabbitty_invita_amigos` | MARKETING | Invitación a referidos (opt-in) | `nombre, enlace` |
| `product_news` | `rabbitty_novedades` | MARKETING | Novedades del producto (opt-in) | `nombre, resumen` |
| `lead_business` | `rabbitty_lead_negocios` | MARKETING | Seguimiento a lead de negocio (opt-in) | `nombre, negocio` |
| `lead_consumer` | `rabbitty_lead_consumidor` | MARKETING | Seguimiento a lead consumidor (opt-in) | `nombre` |

Crear/consultar cuando existan `WHATSAPP_ACCESS_TOKEN` y `WHATSAPP_BUSINESS_ACCOUNT_ID`:

```bash
npx tsx scripts/whatsapp-templates.ts list
npx tsx scripts/whatsapp-templates.ts create          # todas
npx tsx scripts/whatsapp-templates.ts create otp      # una
```

Envío en runtime: `sendWhatsAppTemplate({ to, name, bodyParams, ... })` en `telegram-miniapp/src/lib/whatsapp.ts`.
`otp` ya está cableado en `otp/send/route.ts` vía `sendWhatsAppOtp`.

## 3. Embudos y estrategias

1. **Lead de negocio desde landing / home**
   - CTA `wa.me` (cuando `NEXT_PUBLIC_WHATSAPP_NUMBER` esté configurado) con texto prellenado: “Quiero afiliar mi negocio”.
   - Bunzy lead califica: giro, ciudad, ventas mensuales aproximadas, modelo POS/LITE y WhatsApp/correo.
   - Entrega link `https://rabbitty.me/negocios?utm_source=whatsapp&utm_medium=lead&utm_campaign=alta`.
   - Seguimiento fuera de 24 h con `lead_business` (solo si aceptó contacto) y handoff al equipo/soporte.
2. **Lead consumidor desde landing / soporte / QR impreso**
   - Bunzy guest responde dudas con la verdad canónica y manda `https://rabbitty.me/download?ref=wa_<origen>`.
   - Al registrarse con el mismo número y verificar OTP por WhatsApp, el historial normal de usuario toma el relevo; bono de bienvenida aplica si está vigente.
3. **Rabbitter activo**
   - Al escribir a WhatsApp se abre la ventana de 24 h: consultas de saldo, negocios, cómo canjear, soporte.
   - Proactivo fuera de ventana: `bunz_credited`, `order_status`, `reservation_confirmed` (utility) y `offer_nearby`/`winback`/`referral_invite` (marketing con opt-in).
4. **Afiliado**
   - Notificaciones operativas: `business_status`, `order_status`, `support_update`, `membership_expiry`.
   - Telegram DM actual se conserva; WhatsApp es canal adicional cuando el dueño lo prefiera.
5. **Soporte**
   - Usuario escribe por WhatsApp → Bunzy resuelve con FAQ/RAG; si requiere humano, remite a `https://rabbitty.me/support` o al hilo Soporte del negocio en Admin.

Métricas a instrumentar: clics `wa.me`, leads capturados, leads→alta, primer tiempo de respuesta, opt-in por plantilla, uso de CTA y conversión a descarga/registro. No prometer tarifa cero: revisar precios vigentes de Meta por conversación/plantilla.

## 4. SEO · GEO · AEO · LLM (implementado en landing)

- `landing-page/src/app/robots.ts` → `/robots.txt` con allow general + crawlers LLM (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot) y bloqueo de rutas privadas.
- `landing-page/src/app/sitemap.ts` → `/sitemap.xml` con páginas estáticas + landings de afiliados `slug.rabbitty.me` (consulta DB, fallback seguro).
- `landing-page/src/app/llms.txt/route.ts` → `/llms.txt` con hechos canónicos, FAQs resumidas y enlaces oficiales para motores de respuesta.
- `landing-page/src/app/layout.tsx` → metadata completa (metadataBase, title template, keywords, canonical, OpenGraph, Twitter, robots) + JSON-LD `Organization`, `WebSite` y `MobileApplication`.
- `landing-page/src/app/support/page.tsx` → JSON-LD `FAQPage` + canal WhatsApp condicional.
- `landing-page/src/app/[slug]/page.tsx` → ya tenía `LocalBusiness`/`Restaurant`/`CafeOrCoffeeShop` JSON-LD, metadata y geo; se mantiene.
- Landings `/support` y `/download` tienen layouts con metadata propia y canonical.

Siguiente nivel recomendado (cuando se publique): Search Console/Bing/IndexNow; contenido answer-first por nicho/ciudad con datos reales; reseñas verificadas; `llms-full.txt` y guías comparativas; enlazado interno desde las landings de afiliados hacia Rabbitty; medir citas en ChatGPT/Perplexity/Gemini.

## Seguimiento automatizado y tracking (2026-12-26)

### Link corto con tracking
`https://www.rabbitty.me/wa?src=<origen>&utm_campaign=<campana>&ref=<affiliate_slug>`

- Registra el clic en `qr_telemetry_events` con `campaign_ref = wa:<src>:<campaign>:<medium>:<content>` (misma tabla que lee `/api/admin/ecosystem-metrics`).
- Redirige a `wa.me/<Bunzy>` con mensaje prellenado que incluye `[ref:wa_<src>]` o `[ref:affiliate_<slug>]`; el webhook guarda el mensaje en el hilo del lead y Bunzy lo usa para saber el origen.

### Flujos cableados
- **Landing → solicitud de negocio (`/api/apply`)**: correo de recibida con CTA “Hablar con Bunzy por WhatsApp” (`/wa?src=email_application_received`) + envío S2S de plantilla `business_status` (“recibida”) a la app.
- **Admin → cambio de estado (`/api/admin/business`)**: al pasar a `UNDER_REVIEW`, `APPROVED` o `REJECTED`, además del correo/push/Telegram existente, envía plantilla `business_status` (`en revisión` / `aprobada` / `rechazada`) con link al panel o soporte.
- **Nicho no cubierto (`/api/niches/request`)**: correo de bienvenida + plantilla `lead_business` por WhatsApp (si está aprobada).
- **Correos**: `wrapInRabbittyEmailLayout` (app) y el correo de `/api/apply` (landing) incluyen CTA/pie a Bunzy por WhatsApp con tracking.
- **Link interno S2S**: `POST https://app.rabbitty.me/api/whatsapp/template` autenticado con `x-whatsapp-secret` (`WHATSAPP_S2S_SECRET`, configurado en Vercel app + landing), valida contra catálogo y registra auditoría `WHATSAPP_TEMPLATE_SENT` en `auditEntries`.

### Lo que NO se cablea a propósito (por ahora)
- **Bunzy Connect / comunicados institucionales**: ya vive in-app (chat + push); duplicarlo por WhatsApp genera costo/ruido y riesgo de spam.
- **Notificaciones de chat**: ya son in-app + push + Telegram DM; WhatsApp queda para OTP, ciclo de negocio y Bunzy conversacional.
- **Welcome-claim / bono de bienvenida**: no tiene opt-in explícito de marketing; no se manda plantilla MARKETING sin consentimiento.
- **Pedidos/reservas/Bunz**: plantillas `order_status`, `reservation_confirmed`, `bunz_credited` listas en catálogo para siguiente fase (requieren preferencia de canal del usuario / plantilla aprobada).

### Link corto para bio / descripción de WhatsApp
`https://www.rabbitty.me/wa/<codigo>` (códigos internos de campaña)

- Registra `campaign_ref = wa:<codigo>:direct` en `qr_telemetry_events`.
- Redirige a Bunzy con mensaje `[ref:wa_<codigo>]`.
- Acepta además `?utm_campaign=...&utm_content=...&ref=<affiliate_slug>`.

### Link general de Bunzy para perfil de WhatsApp Business
`https://www.rabbitty.me/bunzy`

- Registra `campaign_ref = wa:bunzy_profile:bunzy:profile:bunzy:profile_link` en `qr_telemetry_events`.
- Redirige a `https://www.rabbitty.me/?utm_source=whatsapp&utm_medium=profile&utm_campaign=bunzy&utm_content=profile_link`.
- Variantes: `?dest=app`, `?dest=download`, `?dest=negocios`.
