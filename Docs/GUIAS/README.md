# Guías de Rabbitty — índice

> Última revisión: 2026-12-25. Fuentes canónicas y cómo se mantienen.

## Para usuarios y negocios (dentro de la app/admin)

| Tema | Dónde se ve | Fuente en repo |
|---|---|---|
| Guías interactivas del panel con buscador | Admin → Lealtad → **Guías & Academy** (`/academy`) — deep link `/academy?guide=<id>` | `apps/admin/src/app/(dashboard)/academy/page.tsx` |
| Manual operativo y de caja imprimible | Admin → **Manual Operativo & Caja** (`/operations-manual`) | `apps/admin/src/app/(dashboard)/operations-manual/page.tsx` |
| Documentación y FAQ para clientes | App → `/support/docs` y `/support/faq` | `telegram-miniapp/src/lib/support-content.ts` |
| Ayuda dentro del Admin (Bunzy + Soporte 1:1) | Botón **Bunzy** (barra superior) y `/?chat=support` | `packages/api/src/routers/bunzy.ts` + `packages/api/src/services/bunzySystemDirectory.ts` |
| Portal de Negocio móvil | `/business` (acceso “Panel avanzado (Admin)” en Más opciones) | `telegram-miniapp/src/app/business` |

## Guías internas de operación (soporte)

- [`ACCESO-ADMIN-Y-ALTA-DE-CUENTA.md`](./ACCESO-ADMIN-Y-ALTA-DE-CUENTA.md) — accesos sin contraseña, alta de administradores, retiro seguro.
- [`EMPLEADOS-Y-TERMINALES.md`](./EMPLEADOS-Y-TERMINALES.md) — roles, alta/baja de empleados, terminales, turnos y problemas comunes.

Otras guías equivalentes viven dentro de Academy (`empleados-roles`,
`accesos-admin`, `terminales-cajas`) y en la KB de la app; si cambia una regla,
actualiza las tres o enlaza a la canónica.

## Guías nuevas/actualizadas (2026-12-25)

- `mapa-admin` — Mapa del Admin y Portal de Negocio.
- `primeros-pasos` — De cero a la primera venta y primer corte de caja.
- `cobros-rabbitty-pay` — Stripe Connect, tarjeta, QR/Rabbitty Pay y depósitos.
- `facturacion-cfdi` — PAC propio y estado real de la facturación.
- `conciliaciones-bunz` — Libro Bunz y conciliación sin duplicar.
- `bunzy-copilot` — Qué preguntar a Bunzy y qué enlaces da.

## Reglas de mantenimiento

1. Agregar guía en Academy ⇒ agregar su metadata en `ADMIN_GUIDE_INDEX`
   (`packages/api/src/services/bunzySystemDirectory.ts`).
2. Rutas nuevas ⇒ verificar con `node scripts/admin-nav-check.mjs`.
3. Cambios en `support-content.ts` ⇒ re-seed de Bunzy KB post-deploy
   (`POST /api/bunzy/kb` con `{"action":"seed-support"}`).
4. Validar con `node scripts/guides-check.mjs`.

Detalle de la auditoría: `Docs/OPS/AUDITORIA-GUIAS-2026-12-25.md`.
