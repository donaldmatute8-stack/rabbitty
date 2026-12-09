# Cierre LITE

> Estado: **IMPLEMENTED — sin desplegar**. Cierre preparado el 2026-12-09.
> Regla vigente: no se migra ni se despliega sin autorización explícita.

## 1. Alcance cerrado

| Área | Qué quedó |
|---|---|
| Alta | El formulario pregunta **“Solo puntos” / “Tengo caja o POS”**; el API guarda `participationModel`. `/api/apply` ya creaba negocio `PENDING`, usuario y topes: no se duplicó. |
| Capacidades | `ownedBusinesses.capabilities` (jsonb) + `resolveBusinessCapabilities`; `points`, `bunzPay` y `canjes` **nunca se apagan**; `rabbityPay` apagado por defecto en LITE. |
| Portal | Navegación por modelo; LITE: Puntos y canjes, Ofertas, Pedidos, Contabilidad, Canjes, Clientes, Configuración. POS intacto. |
| Escáner | LITE conserva **dar puntos, cobrar Bunz y canjear** (los tres flujos del ecosistema), con copy adaptado. |
| Cobro tarjeta | `POST /api/business/lite/charge` + `/business/charge`: monto libre, QR/link firmado, idempotente; exige `rabbityPay` + Connect y, si no, **no muestra la opción**. |
| Pedidos | `getBusinessOrdersPayload` + `/business/orders`: app y agregadores (Uber Eats, Rappi, Didi) con canal, estado, total e ítems. |
| Contabilidad | `/business/ledger`: ventas por método, propinas, ticket promedio, canjes; CSV en `/api/business/ledger/export`. |
| PIN de canjes | `business_pins` (salt + scrypt), configuración en Ajustes y captura en el escáner; se exige **solo si está configurado**. |
| Bot Telegram | Botones “Abrir Rabbitty” apagados por defecto (`TELEGRAM_APP_BUTTONS=1` para reactivar); menú restaurado a default. Nada eliminado. |
| Puntaje automático | El cashback no depende de ítems; al liquidar, si la orden no tenía `customerId`, se vincula al pagador. |

## 2. Migraciones (no aplicadas)

- `0052_business_capabilities.sql`: columna `capabilities` (aditiva).
- `0053_business_pins.sql`: tabla `business_pins` (aditiva).

El código es **tolerante** a que aún no existan (fallback a defaults/sesión), así
que una ventana de despliegue no rompe el POS ni el carrito.

Aplicar (cuando se autorice), en el admin/Railway:

```bash
node scripts/sql-migrate.mjs --target prod --db core --apply
```

El predeploy de Railway ya ejecuta `sql-migrate` antes de arrancar.

## 3. Orden de despliegue recomendado

1. **Admin** (Railway): aplica migraciones y expone `pay/capabilities` y los
   comandos. Verificar `/api/health` con el commit nuevo.
2. **App** (Vercel): portal LITE y bot. Verificar `/api/health`.
3. Smoke y checklist.

Si el push despliega ambos a la vez, el fallback cubre la ventana.

## 4. Checklist post-deploy

- [ ] `/api/health` admin y app con el commit nuevo.
- [ ] Rutas nuevas sin sesión → 401 (`/api/business/{orders,ledger,pin,lite/charge}`).
- [ ] Alta LITE: el formulario envía el modelo y God lo muestra `PENDING` LITE.
- [ ] Un LITE sin Connect **no ve** “Cobrar”; con Connect, sí.
- [ ] Escáner LITE: tres modos; “Canje” pide PIN si está configurado.
- [ ] Pedidos: aparece un pedido de la app; los de agregador muestran su canal.
- [ ] Contabilidad: totales del día y CSV descargable.
- [ ] Bot: `/start` sin botón “Abrir Rabbitty”.
- [ ] POS de 626: checkout, tarjeta y Bunz sin cambios.

## 5. No verificado

- **Cobro real con Stripe Connect**: falta negocio LITE con Connect test.
- **Pruebas en dispositivo** del portal nativo.
- **Agregadores productivos**: Rappi/Didi sin webhook firmado; Uber Eats es el único integrado.
- **PIN**: probado en formato; falta prueba de flujo completo con base migrada.

## 6. Rollback

- Migraciones: aditivas; no hace falta revertirlas.
- Código: revertir el commit de LITE devuelve el portal al estado anterior; el POS
  nunca dependió de estas rutas.
- Bot: `TELEGRAM_APP_BUTTONS=1` reactiva el botón sin desplegar.

## 7. Pendiente fuera de LITE

- Módulo general de citas/servicios (salones, barberías, spa): requiere tablas
  nuevas (`services`, `appointments`, `service_staff`), no extender `reservations`.
- Integraciones productivas de Rappi/Didi.
- Facturación: se queda como está en el admin.
- Sellos: descartados.

## 8. Despliegue ejecutado (2026-12-09)

- Commit desplegado: `f1aa2819`. Admin y app arrancaron con ese commit; el
  predeploy de Railway aplicó `0052` y `0053`.
- Smoke: **OK** (17 checks). `pay/capabilities` de 626 sigue con **Bunz sí,
  tarjeta no** (misma razón de Connect) — sin regresión en POS.
- Rutas nuevas sin sesión: **401** (`orders`, `accounting`, `pin`, `redemptions`).
- Con sesión: `orders`, `accounting`, `pin`, `redemptions` y el `ledger` viejo
  devuelven **200**.
- PIN inválido: **400** de formato, sin escribir.
- Bot: botones apagados por defecto en el código desplegado (no probado en
  Telegram).

Queda `NOT VERIFIED`: cobro real con Connect, alta LITE real, pedidos de
agregador y pruebas en dispositivo.
