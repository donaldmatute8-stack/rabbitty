# Promos temporales de recompensa ≥100 % (Flash Promos) — idea para después

> **Estado: SPECIFICATION ONLY — no implementado.**
> Fecha: 2026-12-25. Documento de diseño económico/funcional para evaluar más
> adelante, cuando haya más usuarios y aliados. No toca el tope actual
> (`BUNZ_MAX_PCT`, default 40 %) ni el código hoy.

Contexto relacionado:
- `Docs/OPS/IDEAS-MONETIZACION-BUNZ-Y-RABBITTY-PAY.md` (fee Flash Offer,
  Rabbitty Pay, planes y principios de monetización).
- `docs/BUNZ-ALGORITMO-V2-2026-11-06.md` (canon de solvencia y comisiones).
- `telegram-miniapp/src/app/api/pos/reward/route.ts` (motor de emisión y tope
  global `BUNZ_MAX_PCT`).
- `telegram-miniapp/src/app/api/business/campaigns/route.ts` y
  `packages/api/src/routers/campaigns.ts` (validación de campañas contra tope).

## 1. Por qué existe esta idea

Hoy ninguna combinación (nivel + campaña + bono) puede superar el 40 % del
ticket (`BUNZ_MAX_PCT`). Ese tope protege la economía y evita emisiones
descontroladas, pero también limita campañas de crecimiento agresivas:
lanzamientos, temporadas altas, reactivación de zonas, alianzas con marcas,
competencia con promociones de otras apps, etc.

La idea es permitir **picos promocionales temporales de 100 % o más** (ej.
“100 % de vuelta en Bunz en tu primera compra”, “120 % de recompensa este fin
de semana en 3 sucursales”) **sin subir el tope global ni dañar la solvencia**.
La clave: la promoción no es una tasa permanente; es un **presupuesto de
subsidio finito, con fecha de caducidad, alcance y fuente de fondeo claros**.

## 2. Principios no negociables

1. **El tope global sigue siendo el default (40 %).** Una promo ≥100 % solo
   existe si hay un registro de promoción aprobado que:
   - tenga **presupuesto máximo en Bunz**,
   - tenga **vigencia obligatoria** (`startsAt` / `expiresAt`),
   - tenga **elegibilidad acotada** (cohorte, negocio, zona, primera compra,
     día/hora, ticket mínimo, etc.),
   - tenga **fuente de fondeo** y contabilidad separadas,
   - se pueda **apagar en un clic**.
2. **Nada de emisión sin respaldo.** 1 Bunz = $1 MXN (canon actual). Con 100 %
   el usuario recibe Bunz por un valor igual al ticket; con >100 % recibe más
   valor del que pagó. La diferencia **debe estar fondeada** por:
   - **Afiliado**: stock Bunz prepagado/paquetes o presupuesto de campaña,
   - **Rabbitty**: presupuesto de marketing/tesorería acotado (crecimiento),
   - **Marca/patrocinador**: campaña co-financiada,
   - **Mixto**: base afiliado + subsidio Rabbitty/marca (lo más realista).
   El subsidio se registra como gasto/uso de presupuesto, no como emisión
   mágica sin pasivo.
3. **El usuario entiende qué recibe.** La UI muestra la tasa efectiva, tope
   por compra, vigencia y condiciones; nunca letra chica invisible. Bunz siguen
   siendo lealtad, no dinero (copy legal del canon).
4. **Abuso y fraude:** una promo ≥100 % es blanco de farming (cuentas múltiples,
   compras circulares, autocompra, colusión afiliado-cliente). Requiere
   controles de identidad/cohorte, límites por usuario y dispositivo, velocidad
   máxima, ticket mínimo/máximo, y revisión antifraude.
5. **Trazabilidad contable total:** cada Bunz de promo debe poder reconciliarse
   por `promoId`, `orderId`, `userId` hash, `fundingSource` y asiento contable;
   nada de bonos “anónimos” difíciles de auditar.
6. **No repetir el bug del tope:** el bono promo se calcula después de la base
   y de resolver topes/limits, y el presupuesto solo se consume por Bunz
   realmente emitidos (misma lección de A+B).

## 3. Taxonomía de promociones

| Tipo | Ejemplo | Fondeo típico | Tope sugerido |
|---|---|---|---|
| **Primera compra / bienvenida** | 100 % de vuelta en la primera compra, máx $150 | Rabbitty marketing | 1 por usuario/ciclo, presupuesto global |
| **Temporada / fecha especial** | 50 % extra en fin de semana (total 60 %) | Afiliado + Rabbitty | ventana corta, tope diario |
| **Lanzamiento de afiliado/ciudad** | 100 % en un negocio nuevo 48 h | Afiliado / marca | solo usuarios nuevos en esa zona, stock limitado |
| **Co-branded / marca** | 120 % de recompensa patrocinada por marca X | Marca | contrato y presupuesto del patrocinador, solo productos X |
| **Reactivación / winback** | 2× Bunz para clientes inactivos 25+ días | Rabbitty o afiliado | cohorte cerrada, 1 uso, ventana corta |
| **Cupón de evento / embajador** | Crédito extra de Bunz por asistir/registrarse | Rabbitty marketing | código único/cupo, no acumulable |
| **Boost de afiliado pagado** | Subir tasa a 80 % con fee de plataforma | Afiliado (compra stock) | solo donde el afiliado fondea el excedente |

## 4. Modelo propuesto (arquitectura funcional)

### 4.1 Resolución de tasa efectiva

```
tasa_base (ownedBusinesses.rewardPercentage)          -> paga afiliado
  + flash_offer (affiliateCampaigns, ≤ tope normal)    -> paga afiliado (campaña)
  + promo_override (solo si aplica y está activa)      -> paga promo budget
  = tasa_efectiva mostrada y emitida
```

Reglas:
- **Prioridad explícita y determinista**: base → Flash Offer → promo; no
  apilar promos sin regla (`stackPolicy: "replace" | "max" | "add"`).
- Si una promo ≥100 % está activa y el usuario califica, **su** tope efectivo
  es el de la promo (`capOverridePct`), acotado por:
  - `promoBudgetBunz` global restante,
  - `perUserCapBunz` (por ventana),
  - `perOrderCapBunz` / ticket mínimo y máximo,
  - presupuesto diario/zona/cohorte.
- Si la promo se agota o expira, la tasa vuelve automáticamente a base/Flash
  Offer y al tope global 40 % sin intervención manual.
- No se puede activar una promo si:
  - no tiene `startsAt < expiresAt`,
  - su `promoBudgetBunz` no está aprobado/reservado,
  - falla la validación de solvencia/configuración,
  - hay otra promo incompatible activa (salvo política de stack).

### 4.2 Entidad propuesta: `bunz_promo_campaigns` (o extensión controlada)

Campos mínimos a diseñar (nombres tentativos):

- Identidad/estado: `id`, `name`, `description`, `status` (`DRAFT`,
  `PENDING_APPROVAL`, `ACTIVE`, `PAUSED`, `EXHAUSTED`, `EXPIRED`, `CANCELLED`),
  `createdBy`, `approvedBy`.
- Vigencia: `startsAt`, `expiresAt`, `timezone`, `activeDays`, `startTime`,
  `endTime` (ventanas intradía opcionales).
- Alcance: `businessIds[]` / `branchIds[]` / `niche` / `city/geofence`,
  `eligibleUserRule` (nuevo, inactivo, segmento, código), `minTicket`,
  `maxTicket`, `firstPurchaseOnly`.
- Recompensa: `rewardPct` (puede ser >40 o >100), `bonusMultiplier`,
  `capOverridePct`, `perOrderCapBunz`, `perUserCapBunz`, `perUserWindow`.
- Presupuesto/fondeo: `fundingSource` (`RABBITTY_MARKETING`, `AFFILIATE_STOCK`,
  `BRAND_PARTNER`, `COFUNDED`), `fundingSplit` (bps),
  `promoBudgetBunz`, `promoSpentBunz`, `reservedBunz` (si aplica),
  `treasuryAccountId`/partner ID, contrato/po.
- Presentación: `displayTitle`, `displaySubtitle`, `badge`, `termsUrl`,
  `legalCopy`, `showStrikePrice` (sí/no), `eligibleAppSurface`.
- Control: `featureFlag`, `maxOrders`, `fraudRules`, `metadata`.

Alternativa más ligera para MVP: tabla `promo_rate_overrides` separada de
`affiliateCampaigns` para no reescribir el modelo actual; solo apunta a
`promoId` y se referencia desde el motor. Evaluar deuda y migraciones antes.

### 4.3 Contabilidad y libros

- Cuenta de libro/ledger (Bunz): separar **`base_reward`**, **`flash_bonus`**
  y **`promo_subsidy`** por `refType`/`metadata.promoId`.
- El asiento de emisión total debe cuadrar con:
  - stock/obligación del afiliado (parte afiliado),
  - presupuesto de la promoción (parte Rabbitty/marca; gasto de marketing /
    pasivo de tesorería),
  - crédito a `user_wallet`.
- Reporte de exposición:
  - `promoSpentBunz / promoBudgetBunz` por promo,
  - pasivos pendientes si una promo usa obligaciones/stock futuro,
  - costo de adquisición por usuario (`CAC` en Bunz/fiat),
  - GMV incremental atribuido vs grupo control.
- Reversos: cancelación/reembolso revierte base, flash y promo de forma
  idempotente con el mismo `orderId`; si el presupuesto promo ya se consumió,
  se repone o se registra el reverso según contrato de la promo.
- Si el afiliado no tiene stock suficiente para su parte base, la promo no
  debe crear stock negativo silencioso: bloquear/definir regla con finanzas.

### 4.4 Reglas de elegibilidad y anti-abuso

- Elegibilidad calculada en servidor (nunca confiar en cohorte del cliente).
- Una promo por usuario/ventana; ventana de enfriamiento; límite por
  dispositivo/IP/medio de pago (sin convertirlo en barrera de acceso).
- Compras con Bunz no generan Bunz canjeables (ya es regla del ecosistema);
  una promo no debe habilitar ciclos “Bunz → compra → más Bunz → …”.
- Revisar que el usuario no sea el mismo dueño/staff del negocio (autocompra).
- Tickets mínimos/máximos y detección de patrones anómalos; congelar promo y
  revisar manualmente si se dispara una alerta (umbral configurable).
- Excluir `sandbox`/demo salvo entorno de pruebas marcado explícitamente.

### 4.5 Experiencia de usuario y afiliado

- **Rabbiter:** badge grande en negocio/checkout: “100 % Bunny Back este fin de
  semana”, cuánto recibe estimado, tope y fecha/hora de fin; después de pagar,
  recibo con desglose (`base + promo`). Si la promo se agotó, mensaje claro
  (“Promo agotada, recibes tu recompensa normal”).
- **Afiliado:** tarjeta de promo con fuente de fondeo, presupuesto restante,
  exposición, tasa efectiva y condiciones; no puede activar una promo si no
  está aprobada/fondeada; alerta cuando queda 20 %/5 % de presupuesto o 24 h
  para expirar.
- **Rabbitty ops:** tablero de promos activas, exposición total, solvencia
  (`SR` del canon v2), alertas, botón de pausa por promo y global; auditoría
  de aprobaciones (Maker/Checker).

## 5. Ejemplos numéricos (ilustrativos)

1. **100 % primera compra, tope $150, Rabbitty marketing**
   - Ticket $100, base afiliado 10 % = 10 Bunz; promo 100 % = 100 Bunz totales.
   - Fondeo: 10 Bunz del afiliado + 90 Bunz del presupuesto promocional Rabbitty.
   - Límites: 1 por usuario, 500 usuarios, presupuesto 50,000 Bunz.
   - El tope global 40 % no bloquea porque la promo tiene `capOverridePct=100`
     y presupuesto aprobado; al agotarse/expirar vuelve a 40 %.
2. **120 % co-branded de marca X, solo producto X**
   - Ticket $200: 200 Bunz base (100 %) + 40 Bunz extra (20 %) = 240 Bunz.
   - 100 % base lo financia el afiliado con su stock/paquete; 20 % extra lo
     paga la marca (presupuesto promocional con contrato).
   - Se registran 240 Bunz emitidos y se separa el gasto de marca para no
     confundir el ingreso del afiliado.
3. **Reactivación 2× para inactivos**
   - Cohortes de usuarios con >25 días sin compra, tope 80 % total, presupuesto
     10,000 Bunz, 30 días; usuarios nuevos de la cohorte ven la promo y se mide
     tasa de retorno a 30/60 días.

## 6. Fases sugeridas

1. **Diseño/validación (spec + finanzas + legal):** definir tabla, fuente de
   fondeo, contratos, copy, impuestos, reglas de solvencia. Sin código.
2. **Shadow:** motor calcula promos hipotéticas y presupuesto consumido en
   logs/ledger shadow sin emitir ni mostrar; medir cuánto costaría y qué GMV
   habría movido con datos reales.
3. **Piloto interno / staging:** promos de Rabbitty marketing con tope bajo y
   cohorte interna/testers; pruebas de idempotencia, reversos, expiración,
   abuso y alertas.
4. **Piloto con afiliados:** 3–5 afiliados co-financiados, comparación A/B vs
   control, conciliación semanal.
5. **General:** herramientas a afiliados/marcas, dashboards, aprobaciones y
   automatizaciones; solo si las métricas de solvencia y retención son sanas.

## 7. Métricas y guardrails de decisión

- GMV incremental atribuido (vs grupo control), nuevos usuarios activados,
  frecuencia de retorno 30/60 días.
- Costo promocional por usuario adquirido/retenido; margen de contribución.
- % de presupuesto usado, agotamiento, tasa de abuso detectada, tickets
  promedio con/sin promo.
- Solvencia global (`SR ≥ 1`, ver canon v2), exposición máxima simultánea,
  Bunz en circulación vs stock/tesorería.
- Criterios de pausa automática: exceso de presupuesto, pico anómalo de
  canje, SR bajo umbral, fraude confirmado, error en conciliación.

## 8. Preguntas abiertas para aterrizarlo

- ¿Quién aprueba promos ≥100 % (God Admin + finanzas? Maker/Checker?)? ¿Límite
  duro por promo y por mes?
- ¿La promo puede aplicar a cualquier negocio o solo a los que aceptan Bunz y
  tienen stock/contrato? ¿Qué pasa si el afiliado no tiene stock?
- ¿Cómo se trata el IVA/CFDI del subsidio de Rabbitty o marca al afiliado?
- ¿La tasa efectiva se muestra antes de pagar o al confirmar? ¿Cómo se evita
  confusión con “Bunz no son dinero”?
- ¿Se permite acumular con nivel de Rabbiter, membresía o Flash Offer? Política
  de stack y tope por orden.
- ¿Qué pasa con reembolsos/contracargos y promos ya consumidas?
- ¿Cómo se comunica el fin de promo y se protege la confianza del usuario?
- ¿La promo puede ser un cupón de un solo uso por código/QR o automática por
  cohorte? ¿Cómo se reparte el presupuesto entre zonas/horarios?

---

**Clasificación:** `SPECIFICATION ONLY`. No implementar ni activar promos
≥100 % en producción hasta validar este diseño, la contabilidad, la solvencia y
el marco legal.
