# Ideas de monetización — Flash Offers y Rabbitty Pay

> **Estado: SPECIFICATION ONLY — propuesta para después. Nada de esto está implementado.**
> Fecha: 2026-12-25. Las cifras son hipótesis para simular y validar con producto,
> finanzas y legal antes de tocar código o contratos.

Contexto relacionado:
- `docs/BUNZ-ALGORITMO-V2-2026-11-06.md` (canon económico actual de Bunz).
- `telegram-miniapp/src/app/api/pos/reward/route.ts` (motor de emisión de cashback).
- Tope global vigente: `BUNZ_MAX_PCT` (default 40 % del ticket), ya alineado con
  el consumo de presupuesto de campañas Flash Offer (cambio A+B).
- Promos temporales ≥100 % con presupuesto acotado:
  `Docs/OPS/IDEAS-PROMOS-TEMPORALES-100-PLUS.md`.

---

## 1. Flash Offer premium: que Rabbitty gane Bunz por impulsar demanda

### Problema / oportunidad

Hoy una `FLASH_OFFER` sube el % de cashback que paga el afiliado y el Rabbiter
recibe el bono completo. Rabbitty aporta el motor de campañas, segmentación,
notificaciones y atribución, pero no participa del presupuesto de la campaña.
Con volumen de Rabbititers, la visibilidad en el feed y el push tienen valor
comercial propio.

### Propuesta

Cobrar una **comisión de plataforma en Bunz** (o mixta fiat/Bunz) al afiliado
cuando activa una Flash Offer, **sin reducir el bono que recibe el Rabbiter**.
La comisión entra a las arcas de Rabbitty (tesorería) y se registra en el libro
con trazabilidad por campaña/orden.

### Modalidades a evaluar

| Modalidad | Mecánica | Ventaja | Riesgo |
|---|---|---|---|
| **Fee on top en Bunz** (recomendada) | Afiliado fondea `bono + fee`; el fee se acredita a tesorería Rabbitty y el bono íntegro al Rabbiter | No castiga al cliente; precio transparente; alinea con stock Bunz | Requiere que el afiliado tenga stock Bunz o genere obligación |
| **Fee on top en fiat** | Cargo separado en MXN (Stripe/transferencia) por activar o por campaña | No depende de stock Bunz; fácil de facturar | Fricción de pago; otro flujo de cobro |
| **Fee implícito en presupuesto** | El afiliado compra un paquete de campaña y Rabbitty retiene un % al emitir | Simple de operar | Si se descuenta del bono, baja el atractivo para el Rabbiter |

### Tarifa propuesta (hipótesis inicial)

Cobrar sobre el **bono efectivamente emitido** (después del tope global y del
tope por usuario, para no repetir el descuadre que corregimos con A+B):

| Tasa Flash Offer | Fee de plataforma sobre bono | Ejemplo $100 base 10 % |
|---|---|---|
| 11 %–20 % | 10 % del bono | boost 20 %: bono 10, fee 1 Bunz |
| 21 %–30 % | 15 % del bono | boost 25 %: bono 15, fee 2.25 Bunz |
| 31 %–40 % | 20 % del bono | boost 40 %: bono 30, fee 6 Bunz |

Alternativa más simple para el primer piloto: **15 % flat** sobre el bono
emitido, con mínimo de 1 Bunz, y fee 0 si el bono es 0 o la orden se revierte.

### Contabilidad propuesta

- Nuevo concepto de asiento en el libro Bunz: `platform_fee` (o `boost_fee`)
  con `refType: "campaign_fee"` y `refId = orderId/campaignId`.
- Cuentas sugeridas: débito a `emission_budget`/stock del afiliado (o alta de
  obligación si no tiene stock) y crédito a `platform_treasury`.
- Separar en `affiliateCampaigns` o tabla nueva:
  - `platformFeeBps` (fijado al activar, no cambia retroactivamente),
  - `platformFeeSpent` / `platformFeeCollected` (Bunz),
  - opcional `feeMode: "bunz" | "fiat"`.
- Invariante: `bono_emitido + fee_cobrado = débito_total_afiliado`, y el fee
  solo se causa sobre bono real (nunca sobre bonos recortados por tope,
  presupuesto agotado o usuario sin campaña aplicada).
- Reversos: si la orden se anula/reembolsa, revertir bono y fee con el mismo
  `group_id` idempotente.

### Guardrails

- Mantener el tope global de 40 % (o el que se decida) y el tope por usuario.
- No aplicar fee a negocios en `sandbox` ni a campañas de prueba internas.
- Mostrar al afiliado, antes de activar: tasa, bono estimado, fee estimado,
  presupuesto total requerido y tope por usuario.
- Feature flag dedicado (p. ej. `RABBITTY_BUNZ_FLASH_FEE`) con modo shadow
  primero: calcular y registrar el fee sin cobrarlo, comparar durante 2–4
  semanas, luego activar en piloto con 3–5 afiliados.
- Idempotencia por `orderId` + `campaignId`; un reintento del POS no duplica
  bono ni fee.
- Documentar en términos del afiliado y en el recibo/CFDI si aplica.

### Fases

1. **Shadow:** calcular fee potencial en logs/ledger shadow; dashboard de
   ingreso potencial y elasticidad.
2. **Piloto opt-in:** fee flat 15 % en Bunz, 3–5 afiliados, comparar campañas
   con/sin fee y medir activación, GMV incremental y retención.
3. **General:** tiers por tasa, facturación y conciliación automática;
   evaluar fee en fiat para afiliados sin stock.
4. **Optimización:** fee dinámico por demanda (horarios valle), bundles de
   campañas y ranking premium.

### Métricas a medir

- Ingreso de plataforma por campaña / GMV incremental atribuido.
- Tasa de activación de Flash Offers (antes/después del fee).
- Ticket promedio y frecuencia durante la campaña.
- Retención del afiliado y quejas; % de campañas que agotan presupuesto.
- Solvencia: fee cobrado vs incremento de stock/obligación del afiliado.

### Preguntas abiertas

- ¿El fee se cobra en Bunz del stock del afiliado o se suma a su deuda
  (`bunz_obligations`)? ¿Cómo se repone stock si no tiene saldo?
- ¿Se mantiene la comisión vigente por recompensa (3 % del reward en el canon
  v2) además del fee de Flash Offer, o se integra en una sola tarifa?
- ¿Cómo se trata el IVA/CFDI del fee en Bunz y su conversión a fiat?
- ¿Existe riesgo de doble cobro con la comisión de consumo fiat (6 %) ya
  planteada en el canon de Bunz?

---

## 2. Rabbitty Pay y monetización con muchos Rabbititers y afiliados

### Contexto

Con una red grande de Rabbititers y afiliados, Rabbitty Pay deja de ser solo
un riel de cobro y se vuelve infraestructura. Las palancas de ingreso pueden
venir de: (a) comisión por procesar pagos, (b) servicios alrededor del pago,
(c) visibilidad y demanda, (d) datos agregados y herramientas de retención.
No se debe romper la promesa al Rabbiter (sin costo por pagar con tarjeta/Bunz)
ni la claridad para el afiliado.

### Estrategia A — Comisión de plataforma en Rabbitty Pay

- **Mecánica:** además del costo de Stripe, Rabbitty cobra un fee de plataforma
  en fiat sobre el GMV con tarjeta (aplicado al afiliado, visible en su
  liquidación; opcionalmente descontado vía `application_fee_amount` de Stripe
  Connect o en la liquidación periódica).
- **Hipótesis de tarifa:** 0.5 %–2.0 % del GMV procesado, escalonado por
  volumen o por plan; el piloto debería comparar 0.5 % vs 1.0 % vs 1.5 % en
  cohorts de afiliados. No fijar aún: depende del costo real de Stripe México
  (tarifa + IVA) y de la elasticidad observada.
- **Estructura de planes posible:**
  - **Starter:** fee alto (ej. 1.5 %) sin mensualidad.
  - **Growth:** fee medio (ej. 1.0 %) + mensualidad baja.
  - **Pro / Enterprise:** fee bajo (ej. 0.5 %) + mensualidad / compromiso de
    volumen.
  - **Alternativa:** fee único 1.0 % sin planes; medir antes de complejizar.
- **Reglas:** fee 0 en sandbox/pruebas; nunca cobrar sobre Bunz (solo sobre
  fiat con tarjeta); reembolsos devuelven el fee proporcional; conciliación
  mensual con Stripe y libro de comisiones; comunicar siempre antes de activar.
- **Implementación:** Stripe Connect `application_fee_amount` o transfer_data
  según el modo actual; si no se usa Connect fee directo, registrar
  `platformCommissionPct/Cents` por orden y facturar por corte. Requiere
  revisar el flujo real de `paymentCore.ts` y `pos.ts` antes de diseñar; no
  asumir que existe.

### Estrategia B — Ingresos por demanda y visibilidad (marketplace)

1. **Flash Offers con fee (ver sección 1).**
2. **Posiciones patrocinadas en feed/mapa:** afiliados o marcas pagan
   presupuesto de Bunz/fiat por aparecer primero en categorías, horarios o
   zonas; etiqueta visible “Patrocinado” para confianza.
3. **Campañas co-financiadas por marcas:** una marca de café/bebida financia
   cashback en varios afiliados; Rabbitty cobra fee por gestión/atribución.
4. **Rabbitty Select / membresía de afiliado premium:** herramientas de CRM,
   reportes avanzados, automatizaciones de WhatsApp/email, prioridad de
   soporte, tarifas promocionales; mensualidad fiat.
5. **Paquetes de Bunz con volumen y auto-recarga:** descuentos por compra
   anticipada, reposición automática cuando el stock baja; cuidado con
   solvencia y política contable.

### Estrategia C — Servicios alrededor del pago

1. **Liquidación instantánea / mismo día:** fee fiat por disposición rápida
   (si Stripe/banco lo permiten); la liquidación estándar sigue gratuita.
2. **Financiamiento de campañas / adelanto de liquidez:** Rabbitty adelanta
   presupuesto de Flash Offer o compra de inventario con costo financiero;
   requiere análisis de riesgo y legal.
3. **Rabbitty Pay + Bunz híbrido:** pagar parte con tarjeta y parte con Bunz
   (ya existe soporte de split en checkout/POS); monetizar el split con fee
   de plataforma sobre la pata fiat, no sobre Bunz.
4. **Propinas y redondeos:** donación/redondeo a causas o fondo Rabbitty;
   transparencia total; no como ingreso principal.

### Estrategia D — Datos y herramientas (privacidad primero)

- Reportes agregados y anónimos para afiliados/marcas (tendencias por zona,
  horario, categoría) con k-anonimato; nunca vender datos personales.
- Benchmarking de afiliados y alertas de churn/crecimiento como parte de plan
  premium.
- API/BI para cadenas grandes con precio por volumen.

### Estrategia E — Lado Rabbiter (sin romper la promesa)

- El canon actual evita cobrar membresías al Rabbiter; si se evalúa ingreso
  del lado consumidor, priorizar productos opcionales que den valor claro
  (experiencias, preventas, membresías de afiliados) y no peajes por pagar o
  canjear Bunz.
- Programa de referidos con techo y anti-abuso antes de incentivos en efectivo.

### Cómo priorizar (impacto vs esfuerzo vs riesgo)

| Idea | Impacto potencial | Esfuerzo | Riesgo | Fase sugerida |
|---|---|---|---|---|
| Fee Flash Offer en Bunz | Alto con adopción de campañas | Medio | Medio (contable/legal) | Shadow → piloto |
| Comisión Rabbitty Pay | Alto con GMV | Medio-alto | Alto (Stripe/legal) | Instrumentar y simular |
| Planes premium de afiliado | Medio | Medio | Bajo-medio | Después de fee base |
| Posiciones patrocinadas | Medio | Bajo-medio | Medio (confianza) | Piloto acotado |
| Liquidación instantánea | Bajo-medio | Medio | Medio | Explorar |
| Datos/BI | Medio en cadenas | Medio | Bajo si es agregado | Explorar |

### Principios de implementación

- **Medir antes de cobrar:** calcular en shadow las tarifas potenciales con
  datos reales (GMV, campañas, tickets) y validar unit economics:
  `ingreso neto = fee flash + fee pay + suscripciones − costo Stripe − soporte − subsidio Bunz`.
- **Transparencia:** el afiliado debe ver tarifa, base, tope y ejemplo antes de
  activar; el Rabbiter nunca debe recibir menos de lo prometido por el
  descuento del fee.
- **Feature flags y rollout por cohorts:** activar por porcentaje de
  afiliados, con posibilidad de apagar en un click.
- **Conciliación y auditoría:** cada fee debe tener asiento en libro, recibo y
  reporte mensual; idempotencia por orden/campaña; reversos automáticos.
- **Legal/tributario:** términos de afiliado, facturación (CFDI), IVA, y
  revisión de Stripe Connect/mercado de pagos en México antes de producción.
- **Anti-doble cobro:** mapear explícitamente todas las comisiones existentes
  (recompensa 3 %, consumo fiat 6 %, redención 2 % del canon v2) y decidir si
  el fee de Rabbitty Pay sustituye, suma o se compensa con ellas.

### Fases sugeridas

1. **Instrumentación (semanas 1–2):** dashboards de GMV, take rate potencial,
   campañas activas, costo Stripe real por afiliado.
2. **Shadow (semanas 2–4):** calcular fee Flash y fee Pay sin cobrar; validar
   con datos y entrevistas a 5 afiliados.
3. **Piloto opt-in (4–8 semanas):** Flash fee 15 % flat en Bunz + Rabbitty Pay
   fee 1.0 % en un grupo de afiliados dispuestos; comparar contra control.
4. **Iteración:** ajustar tarifas/planes con evidencia; recién entonces
   generalizar, facturar y automatizar liquidaciones.

### Preguntas abiertas / decisiones de producto

- ¿El fee de Rabbitty Pay va incluido en el precio al afiliado o se muestra
  como línea separada en su liquidación?
- ¿Se lanza con planes o fee único? ¿Cómo se protege a los primeros afiliados?
- ¿Qué tan sensible es el volumen a 0.5 % vs 1.5 % de fee?
- ¿Cómo se reconcilia con la comisión en Bunz del canon v2 para no duplicar?
- ¿Qué dice el contrato marco/afiliado y la regulación local sobre custodiar
  o convertir Bunz y cobrar fees en MXN?
- ¿Qué métricas de éxito justifican pasar de shadow a cobro real?
