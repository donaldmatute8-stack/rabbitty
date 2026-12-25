# Flujos Maestro — app iOS Rabbitty

Corren en **staging local** (no producción):

1. Next en localhost con la rama Neon `staging` y Stripe test:
   `.env.staging.local` (ignorado por git) → `npx next build` y `npx next start -p 3100`.
2. Admin local contra la misma rama Neon (`apps/admin`, `:3200`) para las lecturas
   internas del feed Bunz y para `/api/internal/pay`:
   `PAY_INTERNAL_URL=http://localhost:3200/api/internal/pay`.
   **Aislamiento obligatorio del admin local:**
   - `RABBITTY_MINIAPP_URL=http://localhost:3100` (nunca `app.rabbitty.me`)
   - `RABBITTY_API_SECRET` compartido con el app staging
   - `OPS_SELF_SCHEDULE=off`, `RESEND_API_KEY` vacío, llaves Stripe test.
   En el app staging, tras cambiar variables `NEXT_PUBLIC_*` hay que **rebuild**:
   `NEXT_PUBLIC_API_URL` y `NEXT_PUBLIC_ADMIN_API_URL` →
   `http://localhost:3200/api/trpc`, `NEXT_PUBLIC_ADMIN_URL=http://localhost:3200`,
   `INTERNAL_RATING_URL=http://localhost:3200/api/internal/rating` y
   `NEXT_PUBLIC_CENTRIFUGO_URL` vacío.
3. App iOS del simulador apuntando a `http://localhost:3100`:
   `CAPACITOR_SERVER_URL=http://localhost:3100 npx cap sync ios` + `xcodebuild` (simulador).
4. Ejecutar:
   ```bash
   maestro -p ios --device <UDID> test maestro/flows/01_login_rabbitter.yaml
   maestro -p ios --device <UDID> test maestro/flows/02_home_smoke.yaml
   maestro -p ios --device <UDID> test maestro/flows/03_notifications.yaml
   maestro -p ios --device <UDID> test maestro/flows/04_business_menu.yaml
   maestro -p ios --device <UDID> test maestro/flows/05_profile.yaml
   maestro -p ios --device <UDID> test maestro/flows/06_scan.yaml
   maestro -p ios --device <UDID> test maestro/flows/07_order_checkout.yaml
   maestro -p ios --device <UDID> test maestro/flows/08_wallet.yaml
   maestro -p ios --device <UDID> test maestro/flows/09_wishlist.yaml
   maestro -p ios --device <UDID> test maestro/flows/10_settings.yaml
   maestro -p ios --device <UDID> test maestro/flows/11_map.yaml
   maestro -p ios --device <UDID> test maestro/flows/12_benefits.yaml
   maestro -p ios --device <UDID> test maestro/flows/13_pay_with_bunz.yaml
   maestro -p ios --device <UDID> test maestro/flows/14_profile_sections.yaml
   maestro -p ios --device <UDID> test maestro/flows/15_wishlist_add.yaml
   maestro -p ios --device <UDID> test maestro/flows/16_chat_bunzy.yaml
   ```
   Si el driver iOS no arranca a tiempo (`iOS driver not ready in time`), reintentar o
   exportar `MAESTRO_DRIVER_STARTUP_TIMEOUT=180`.

Cuentas demo (OTP fijo `123456`): `appreview@rabbitty.me` (Rabbitter) y `tester@rabbitty.me` (negocio).

## Flujos

| Flujo | Qué verifica | Estado |
|---|---|---|
| `01_login_rabbitter` | Login completo con Rabbitter demo hasta `RABBITTY PASS` (clearState) | pasa |
| `02_home_smoke` | Home logueado: `bunz'in`, Mapa, buscador | pasa |
| `03_notifications` | Bandeja de notificaciones y regreso al home | pasa |
| `04_business_menu` | Detalle de negocio de prueba, estado, `% BUNZ` y menú | pasa |
| `05_profile` | Perfil: progreso, billetera y accesos de cuenta | pasa |
| `06_scan` | `Mi Código` (QR, `@applereview`), `Escanear` y fallback sin cámara en simulador | pasa |
| `07_order_checkout` | Menú → producto → carrito → pagar en caja → pedido recibido → seguimiento | pasa |
| `08_wallet` | Saldo Bunz, identificador, `Recibir`/`Enviar`, últimas transacciones | pasa |
| `09_wishlist` | Lista de deseos: estado vacío, `Compartir lista`, `Agregar mi primer deseo` | pasa |
| `10_settings` | Configuración: push/email, campana y categorías de notificaciones | pasa |
| `11_map` | Mapa / Freehands: carga, búsqueda, GPS/SPOTS y regreso al feed | pasa |
| `12_benefits` | Membresías (pase activo, `Abrir pase`) y cupones (reservas/certificados) | pasa |
| `13_pay_with_bunz` | Pedido pagado con Bunz: descuenta saldo y stock, deja pago `BUNZ` y orden `PAID` | pasa |
| `14_profile_sections` | Referidos, Historial, Logros y Seguridad del perfil | pasa |
| `15_wishlist_add` | Agregar un deseo a la lista y quitarlo (deja staging limpio) | pasa |
| `16_chat_bunzy` | Abrir chat de Bunzy desde home y volver al listado de chats | pasa |

Los subflujos en `subflows/` descartan diálogos nativos de iOS (ubicación/notificaciones,
cuyo prompt puede encolarse detrás de overlays web), el modal `Rabbitty Mood` y el aviso
de email. `01` usa `clearState: true`; los demás asumen sesión iniciada.

`07_order_checkout` crea una orden `PENDING_PAYMENT` y al final la **cancela** desde el
seguimiento (`CANCELLED / CANCELLED_BY_CUSTOMER`), para no dejar pedidos colgados en staging.
`13_pay_with_bunz` sí cobra con Bunz en staging (descuenta saldo del Rabbiter demo y stock del
negocio de prueba); deja orden `PAID` con `bunzPaid`, pago `BUNZ` y asiento `SPEND`.

Cobertura de pagos en staging local:
- Caja: `07` crea la orden y `pos.directCheckout` del admin la liquida (`CASH`).
- Bunz: `13` paga dentro de la app (sin cashback, por diseño).
- Tarjeta / Rabbitty Pay: `Café Prueba` tiene una cuenta Stripe Connect **test**
  (`chargesEnabled=true`) ligada en `merchant_payment_accounts`; capabilities expone
  tarjeta, `/api/pay/setup` crea el PaymentIntent en Stripe sandbox con
  `application_fee_amount` (1 %), y `/api/pay/verify` liquida la orden
  (`CREDIT_CARD COMPLETED` + cashback). En iOS el `PaymentElement` renderiza y acepta
  tarjeta/vencimiento/CVC; el gesto final “Swipe para pagar” no lo dispara Maestro.
- El portal de negocio vive en web/TMA (`/business/*`); en la app nativa el perfil lo oculta.
  Mapa, auditoría y propuesta de rediseño: `Docs/OPS/MAPA-PORTAL-NEGOCIO-Y-REDISENO.md`.

## Datos de staging local

- Negocios `Café Prueba` y `Restaurante Prueba` (APROBADOS, no sandbox, 10 % Bunz, catálogo
  clonado de 626, horario `00:00–23:59`), con filas en `bunz_economic_limits` del piloto.
- `Restaurante Prueba` tiene una `FLASH_OFFER` de prueba (25 %), cuenta MCCE activa y un
  staff de caja local para abrir turno en el admin (`tester@rabbitty.me`, PIN de staging).
- La validación POS administrativa se hizo con `cashShifts.open` + `pos.directCheckout`
  (`settleExistingItems: true`) y snapshot con
  `DOCS/OPS/herramientas/snapshot-bunz-cycle.ts` contra la URI de staging.
- Tope de recompensa: `BUNZ_MAX_PCT` (default 40) se lee igual en app y admin; las
  campañas por encima del tope se rechazan al crear (400) y al aprobar/reanudar
  (`BAD_REQUEST`). Si se cambia el tope, debe quedar en ambos procesos.
- Ideas futuras de monetización (Flash Offer fee y Rabbitty Pay):
  `Docs/OPS/IDEAS-MONETIZACION-BUNZ-Y-RABBITTY-PAY.md` (`SPECIFICATION ONLY`).
