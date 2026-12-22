# Pendientes de testeo en vivo (una sola lista)

> Todo lo que depende de ti, de una cuenta o de un dispositivo.
> Última actualización: 2026-12-10 (tarde). Estado del código: `a9466fd2`.
> Detalle por bloque: `QA-LITE.md`. Deuda: `DEUDA-ACTIVA.md`.

## 1. Infraestructura y despliegue

| # | Pendiente | Estado | Qué hacer |
|---|---|---|---|
| I1 | Deploy del admin en Railway | **Resuelto** (`961656c9`); antes falló por `service_staff.updatedAt` y se corrigió con `0056` | Confirmar que el admin sigue en el commit nuevo |
| I2 | Migraciones `0052–0056` | Aplicadas por el predeploy | Verificar `agenda`/`services` en 200 |
| I3 | Acceso a Neon para medir CU | Pendiente | Ver `EFICIENCIA-Y-DEPLOY.md` §Neon |
| I4 | Reglas de deploy/prebuild | Documentadas, sin aplicar en Vercel/Railway | Configurar Ignored Build Step y watch paths |

## 2. Admin / God

| # | Prueba | Criterio |
|---|---|---|
| A1 | Alta LITE desde `/negocios` | Aparece `PENDING` con modelo LITE |
| A2 | Aprobación en Tenants | Crea sucursal y topes; queda `APPROVED` |
| A3 | Activar `services` en el nicho de barbería/salón | La ficha muestra “Reservar cita” y el portal Servicios/Agenda |
| A4 | Rechazo de un alta | No crea sucursal ni topes |
| A5 | Conectar Stripe test a una sucursal | `chargesEnabled=true`; aparece “Cobrar” en el LITE |

## 3. Stripe (cuenta test)

| # | Prueba | Criterio |
|---|---|---|
| B1 | Cobro LITE de $10 | QR/link y pago con tarjeta test |
| B2 | Webhook | Orden `PAID`; aparece en el historial |
| B3 | Cashback | Bunz acreditados sobre la parte fiat |
| B4 | Seña de cita | La cita pasa a `paymentStatus=PAID` al pagar |
| B5 | Reembolso | `payments.refund` revierte cobro y asiento |
| B6 | Sin Connect | No se muestra “Cobrar”; Bunz sigue |

## 4. Afiliado LITE (en vivo)

| # | Prueba | Criterio |
|---|---|---|
| C1 | Dar puntos (escáner) | Acredita Bunz |
| C2 | Cobrar Bunz | Cobro aprobado por el cliente |
| C3 | Canje + PIN | Sin PIN correcto no valida |
| C4 | Pedidos | Aparece un pedido de la app y uno de agregador |
| C5 | Contabilidad + CSV | Totales y archivo correctos |
| C6 | Servicios y agenda | Crear servicio, cita, confirmar, cancelar |
| C7 | Reserva pública | Desde `/affiliate/[id]/book` con slots reales |
| C8 | Recordatorio | Push/email en la ventana de 24 h |

## 5. Rabbitter

| # | Prueba | Criterio |
|---|---|---|
| D1 | Pedido en 626 | Total correcto en POS; cobrar o cancelar |
| D2 | Canje de oferta | Código validado por el negocio |
| D3 | Reserva de cita | Confirmación y recordatorio |

## 6. Dispositivo / Telegram

| # | Prueba | Criterio |
|---|---|---|
| E1 | Portal LITE en app nativa | Afiliado entra; consumidor vuelve a la app |
| E2 | Bot `/start` | Sin botón “Abrir Rabbitty” |
| E3 | Soporte | Llega a soporte desde portal y bot |

## 7. Agregadores

| # | Prueba | Criterio |
|---|---|---|
| F1 | Uber Eats sandbox | Pedido visible en `/business/orders` con su canal |
| F2 | Rappi / Didi | **No integrados**: requieren webhook firmado |

## 8. Seguridad pendiente

| # | Prueba | Criterio |
|---|---|---|
| S1 | 2FA con afiliado | TOTP/passkey y luego `ADMIN_2FA_ENFORCE=1` |
| S2 | TLS con verificación | `DATABASE_SSL_VERIFY=1` con el host real de Vercel |
| S3 | Token temporal | Borrar `TEMPORARY_TOKEN` al cerrar pruebas |

## 9. Notas de las pruebas ya hechas

- Citas en Ka13: 94 slots, cita creada, agenda y cancelación (2026-12-10).
- Quedó un servicio “Prueba diagnóstico” **pausado** en Ka13 (sandbox).
- Smoke 17 checks OK; el 626 sigue con Bunz sí, tarjeta no.

## 10. Criterios de apertura (chequeo automático)

Implementado en `packages/api/src/services/betaReadiness.ts`; lo evalúa el cron
diario de mantenimiento y, la primera vez que se cumple, avisa **solo a Marco**
(email `marco.munoz9@gmail.com` + push a su usuario) y registra el aviso en
`auditEntries` para no repetirlo en 30 días.

| Criterio | Objetivo | Hoy |
|---|---|---|
| Negocios LITE aprobados | 5 | **0** |
| Cobros con tarjeta en LITE (Connect) | 5 | **0** |
| Pedido de la app pagado en 626 | 1 | **0** |
| 2FA para afiliados | flag + TOTP | **apagado** |
| Sin alertas ops abiertas | 0 | **2** |

Alertas abiertas hoy (operativas, no de código):

- `sales_recent` **critical**: caja abierta y 0 cobros en 3 h.
- `stale_cash_shifts` **warn**: 1 turno abierto hace más de un día.

Hay que revisarlas con operación; mientras existan, el criterio de “sin
alertas” no se cumple. Consulta manual del estado:
`GET /api/internal/beta-readiness` (canal interno, solo tras desplegar).

## 11. Legal y agregadores

- Rutas y versiones legales: `Docs/OPS/LEGAL-Y-DOCS.md`.
- Estado y requisitos de Uber Eats/Rappi/Didi: `Docs/OPS/AGREGADORES.md`.

## 12. Cron de mantenimiento (verificación pendiente)

El cron quedó versionado en `telegram-miniapp/vercel.json` (09:00 UTC). El
deploy lo registra, pero **el primer disparo real no se ha observado**:
`NOT VERIFIED` hasta el 2026-12-11 09:00 UTC.

Cómo comprobarlo:

1. `webSessions` con más de 7 días debe caer a ~0 (hoy hay 1,109).
2. El dueño de 626 debe recibir push/campana "Termina de activar Uber Eats".
3. `notifications_outbox` debe tener una fila con `dedupeKey` que empieza con
   `marketplace_pending_`.

Disparo manual (requiere el `CRON_SECRET` de **Vercel**, no el local):

```bash
curl -X POST https://app.rabbitty.me/api/cron/maintenance \
  -H "Authorization: Bearer $CRON_SECRET"
```

Respuesta esperada: `{"success":true,"sessionsRemoved":N,"beta":{...},"marketplace":{"checked":1,"reminded":1}}`.

Nota: la CLI de Vercel en esta máquina no está autenticada (`vercel whoami` →
Not authorized), así que `NEXT_PUBLIC_UBER_CLIENT_ID` se verificó leyendo el
bundle desplegado, no con `vercel env ls`.


## 13. D2.1 y legal 2026-12-10.1 (nuevo)

| # | Prueba | Criterio |
|---|---|---|
| R1 | **Reverso de Bunz al anular** (sandbox o orden de prueba, no una venta real) | Al anular, aparecen 2 asientos `reversal` y el neto del ciclo no cambia |
| R2 | **Ciclo del mes en curso** | `snapshot-bunz-cycle.ts` cierra con emitido = 134 + lo nuevo y sin huecos |
| L1 | **Re-aceptación legal** | Al entrar pide aceptar `2026-12-10.1`; queda registro en `business_consents`; no se opera sin aceptar |
| L2 | **Páginas legales** | `/legal` y `/privacy` muestran `2026-12-10.1`; el cierre dice 36 meses y no “30 días” |
| L3 | **Aceptación del Rabbitter** | Un usuario nuevo acepta y se guarda versión, fecha y medio |
| A6 | **Alta con capacidad dinámica** | La capacidad refleja ventas × recompensa × meses; no un monto fijo |
| A7 | **Aprovisionamiento por nicho** | Dos nichos distintos muestran topes/módulos distintos, sin tocar el monto a mano |

> R1 no se ejecutó en producción: no se anuló ninguna venta real de 626. Hazlo en
> Ka13 (sandbox) o con una orden de prueba y revisa `bunz_ledger_entries`.

## 14. Verificación con datos reales (13 dic 2026)

Revisión directa en la base, no por impresión.

### Se puede cerrar

| Prueba | Evidencia |
|---|---|
| Mantenimiento diario | `webSessions` viejas = 0; marcador `MAINTENANCE_RUN` |
| Código de admin | `[AUTH OTP GENERATED]` + Resend aceptó; mensaje de Telegram entregado |
| Legal 2026-12-10.1 | Página en vivo con 36 meses |
| Libro de Bunz | 153 en ciclos, `ledger_gap_7d` = 0 |
| Smoke y health | app y admin `ok` |

### No se puede cerrar (y por qué)

| Prueba | Hallazgo |
|---|---|
| **Cierre de caja de 626** | Turno abierto desde el **4 dic 15:30 UTC** y sin cerrar. Turnos previos: 1 dic (0), 2→3 dic ($2), 3→4 dic (**$473 de diferencia**). Después del 4 dic **no se abrió ningún turno nuevo** |
| **Pedido real 12-13 dic** | No hay órdenes ni pagos el 12 ni el 13. El último cobro es **11 dic 22:33 UTC** |
| Cobro LITE con Connect | Sigue pendiente (0 cobros) |
| Alta LITE end-to-end | Sigue pendiente (0 LITE aprobados) |
| 2FA de afiliados | Apagado; 2 admins sin TOTP (Marco + una cuenta sin correo) |

### Frontera con el tenant (decisión del 13 dic)

El cierre de caja y las ventas de 626 **son contabilidad del negocio**. No los
operamos ni los corregimos desde Rabbitty. El monitor los registra como
**informativos** (`ok` con detalle) y ya no avisan al fundador.

Estado observado, solo como registro:

- Turno abierto desde el 4 dic; el negocio lo cerrará cuando corresponda.
- Último cobro registrado: 11 dic 22:33 UTC; 12 y 13 dic sin movimientos.
- Diferencia de $473 en el cierre 3→4 dic: la revisa el negocio.

La detección de una caída real de plataforma sigue por `app_health`, bases,
outbox y respaldos; no por el volumen de ventas del tenant.

## 15. Inglés / i18n (pendiente, sin trabajo iniciado)

Inventario completo y plan por fases en `Docs/OPS/I18N-PENDIENTE.md`.

Resumen: no hay i18n, ni rutas `/en`, ni `hreflang`, ni contenido localizado.
La landing y el legal son el primer alcance viable (3–4 semanas con abogado);
miniapp 4–6 semanas; admin deferible. Antes de tocar código hay que decidir
turista/expats vs mercado de EE. UU. y `/en` vs subdominio.

## 16. ngrok (actualizado 15 dic 2026)

- **No es parte de Rabbitty en producción.** Es un túnel de desarrollo local.
- El proceso activo apuntaba a `http://localhost:3000` y pertenecía a **forge-os**
  (cwd `~/orca/workspaces/ForgeFitnessExpoClean/driftfish/forge-os`). No había
  nada escuchando en 3000: el túnel estaba muerto (`https://bbfc-189-177-25-236.ngrok-free.app`).
- **Agente actualizado**: `3.18.4` (cask) → **`3.39.14`**, por la deprecación de
  versiones ≤ 3.33.0 en cuentas free (corte 12 ene 2027).
- **Túnel viejo detenido**. No hay procesos ngrok ni servicios launchd.
- Para usarlo de nuevo: levantar el dev server en el puerto y ejecutar
  `ngrok http 3000`. En free la URL cambia en cada arranque; si se necesita una
  URL estable, hay que reservar un dominio en ngrok.
- No hay referencias a ngrok en el código de Rabbitty, Vercel ni Railway.

## 17. Migración de Neon (preparada, pendiente de ejecutar)

Runbook completo: `Docs/OPS/MIGRACION-NEON.md`.

- **Respaldo verificado**: dump de 2.2 MB, 1,137 objetos, restaurado en Postgres 18
  local con **0 errores** (358 órdenes, 8 asientos, 2 ciclos, 9 usuarios).
- Archivo: `~/.local/share/rabbitty-backups/rabbitty-20261215T210336Z.dump`
  (sha256 `b3ae4255…`). S3 sigue con respaldos cada ~6 h.
- **Requisito**: el Neon nuevo debe tener `CREATE EXTENSION vector` antes del restore.
- **Proyecto nuevo listo**: `sparkling-shadow-12782691` en `Rabbitty's`
  (`org-muddy-heart-63488806`), restaurado y verificado.
- **Bloqueo**: el plan free no permite suspender; quedaría always-on. Decidir
  Launch o recrear desde consola.
- **Falta**: acceso a Vercel personal para cambiar las URLs de la app; ventana de
  corte; no quitar la integración hasta 7 días después.
- **Corte ejecutado el 15 dic 21:37 UTC**: app, admin y bot en el Neon nuevo.
- 29 proyectos Vercel eliminados; `pandoras-media-co-dashboard` se conservó por
  el dominio `media.pandoras.finance`.
- **22 dic 2026**: integración Vercel↔Neon desinstalada, 3 recursos eliminados y proyecto viejo `bold-bar-83064502` borrado junto con su org. KDS y landing migrados a la base nueva; `VERCEL_DATABASE_URL` eliminada. Informe semanal (seguridad/eficiencia/sistema) activo por Telegram.
- Rol `rabbitty_app` **activo** en app, admin y bot desde el 15 dic 22:43 UTC
  (`Docs/OPS/herramientas/rol-app-neon.py --apply`). `MIGRATE_*` sigue con el owner.
- `VERCEL_DATABASE_URL` ya no se lee en el código: sobra al retirar la integración.
- **Pendiente de deploy**: política de suspensión por horario (`ops-neon-suspend.ts`)
  y corrección de `NEON_PROJECT_ID` en Railway (apuntaba al proyecto viejo).
- Launch tiene piso de suspensión de 300 s: el ahorro nocturno de 60 s solo aplica
  si el proyecto sube a Pro; el código ya lo aprovecharía solo.
