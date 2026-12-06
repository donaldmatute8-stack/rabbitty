# Rabbit Chair — Planes de tenant (propuesta, NO activa)

> Estado: **solo definición y UI documentada**. Ningún negocio cambia de límites
> ni de features hasta que se habiliten los planes. Fecha: 2026-11-25.

## Lo que existe hoy

- Todos los negocios usan la **política actual**: **1 aviso masivo al día** y
  **100 destinatarios** (`restaurants.rabbitChairMassDailyLimit`,
  `rabbitChairMassRecipientCap`).
- God puede ajustar esa política por negocio en **God → Rabbit Chair → Avisos
  masivos**. Queda auditado (`RABBIT_CHAIR_BROADCAST_POLICY`).
- Los endpoints `rabbitChair.broadcastPolicy` y
  `rabbitChair.setBroadcastPolicy` están disponibles para el día que se
  automaticen los planes.
- En la misma pantalla se muestran los planes con badge **“Coming soon”** y el
  botón **“Aplicar plan · próximamente”** deshabilitado.

## Catálogo propuesto

| Plan | Masivos / día | Destinatarios | Activaciones | Sucursales | Features |
|---|---|---|---|---|---|
| **Starter** | 1 | 100 | 10 / mes | 1 | Presencia, fila, cobro POS, reporte básico |
| **Growth** | 2 | 500 | 30 / mes | 3 | + Radio/proximidad, staff extra, reporte CSV |
| **Pro** | 3 | 2,000 | 100 / mes | Ilimitadas | + Miembros, margen neto, export contable |
| **Enterprise** | 10 | 5,000 | A medida | Multi-negocio | + SLA, política a medida, API/integraciones |

Notas:

- Los límites de **masivos** y **destinatarios** ya viven en columnas y se
  pueden aplicar sin migración nueva.
- Las **activaciones/mes** hoy se controlan con créditos (`rabbitChairGrants`),
  no con el plan. Si el plan las incluye, hay que decidir si reemplaza o
  complementa los créditos por hito (ver “Decisiones abiertas”).
- Los **planes de tenant** son distintos de las **membresías de clientes**
  (`membership_plans`). No mezclar.

## Cómo activarlos (cuando se decida)

1. **Catálogo único en código**
   - Crear `packages/api/src/services/rabbitChairPlans.ts` con el catálogo
     (límites + features) y una función `planForPackage(package)`.
   - El `package` ya existe en `ownedBusinesses.package`
     (`Starter | Growth | Pro | Enterprise`).

2. **Mutación God `setTenantPlan`**
   - Input: `businessId`, `package`.
   - Aplica en una transacción:
     - `ownedBusinesses.package`
     - `restaurants.rabbitChairMassDailyLimit` / `RecipientCap` desde el catálogo
     - flags de features (si se agregan columnas o un JSON de features)
   - Auditar `RABBIT_CHAIR_PLAN_CHANGED` con el plan anterior y el nuevo.

3. **Gate de features**
   - Resolver el plan en el servidor (nunca confiar en la UI) y validar:
     - radio/proximidad, audiencia de miembros, staff extra, CSV/export.
   - Devolver `PLAN_REQUIRED` con mensaje claro y CTA de upgrade.

4. **Grandfathering**
   - Los negocios actuales **no** cambian automáticamente: conservan 1/100 hasta
     que se les asigne un plan explícito.
   - Si un plan baja de límites, los envíos ya hechos no se recalculan; el nuevo
     límite aplica desde el siguiente broadcast.

5. **UI God**
   - Habilitar el selector de plan por negocio en la misma pantalla.
   - Mostrar plan actual, límites efectivos y “último masivo” (usando
     `rabbitChairActivations.broadcastAt`).

6. **Tests**
   - Catálogo → límites correctos.
   - Cambio de plan aplica política y audita.
   - Feature bloqueada por plan responde `PLAN_REQUIRED`.
   - Un negocio sin plan sigue en 1/100.

## Decisiones abiertas

1. **Precio** de cada plan y si se cobra por Stripe/Connect o por factura.
2. **Activaciones**: ¿el plan reemplaza los créditos por hito o se suman?
3. **Excedentes**: ¿bloquear o cobrar extra por destinatario/masivo?
4. **Plan por defecto** al crear un negocio nuevo: `Starter` o “sin plan” (1/100).
5. **Multi-negocio**: ¿Enterprise aplica por negocio o por dueño?

## Lo que NO se hace todavía

- No se asigna plan a nadie.
- No se cambian límites por plan.
- No se bloquean features por plan.
- No se toca `package` en producción.

Cuando se apruebe el catálogo y el precio, se implementa el paso 1–6 y se avisa
a los afiliados con el mismo canal (in-app + correo).
