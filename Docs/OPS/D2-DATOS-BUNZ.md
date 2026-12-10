# D2 — Datos reales de Bunz (626 Café)

> Medición del 10 de diciembre de 2026, solo lectura, sobre producción.
> Insumo para D2 de `Docs/OPS/MATRIZ-MAESTRA-DECISIONES-LEGALES.md`. **No es una
> liquidación ni una obligación entre comercios.**

## 1. Cómo se obtuvo

```bash
node --import tsx Docs/OPS/herramientas/export-bunz.ts \
  --business fb7f4847-920f-4482-8ae3-c810a20e75ad \
  --from 2026-10-01 --to 2026-12-10 \
  --out /tmp/rabbitty-exportes/626-bunz.csv
```

El script no escribe en la base. Fuentes: `orders`, `bunz_ledger_entries`,
`merchant_capacity_events`, `transactions`.

## 2. Resultado del periodo

| Concepto | Valor |
|---|---|
| Pedidos pagados/completados en 626 (desde 2026-10-21) | 297 |
| Pedidos con Bunz | 9 |
| Bunz emitidos (todos los estados) | 221 |
| Bunz emitidos en una orden `VOID` | 8 |
| **Bunz emitidos netos** | **213** |
| Bunz redimidos (pagados con Bunz) | **0** |
| `transactions` (Bunz acuñados) | 3 registros, 153 Bunz |
| Asientos de ledger ligados a 626 | 2 (11 débito + 11 crédito) |
| Asientos de ledger en toda la base | 4 |
| Eventos de capacidad | 5 |
| Capacidad autorizada hoy | 4,000 (promo 1,500 + crédito 2,500) |
| `bunzBalance` del negocio | 4,153 |

## 3. Lo que sí se puede afirmar

1. **626 es emisor neto**: 213 Bunz emitidos y ninguna redención. No hay
   compensación a su favor en el periodo.
2. **La capacidad es dinámica**: se movió de 18,000 a 4,000 por ajuste del
   fundador con ventas observadas de 27,000, recompensa 15 % y cobertura de 1 mes
   (27,000 × 15 % × 1 ≈ 4,050). No es un monto fijo ni heredado.
3. **La conciliación corre**: 31 corridas de `bunz_reconciliation_runs`.
4. **Todo el ecosistema está en cero redenciones**: 0 pedidos pagados con Bunz y
   0 intentos de canje en toda la base.

## 4. Lo que no se puede afirmar (y por qué)

- **No hay obligación entre comercios**: sin redenciones no existe el otro lado
  del neteo.
- **No hay saldo antes/después por movimiento**: no se persiste. Cualquier
  "saldo" es una foto del bundle, no un libro.
- **No hay liquidación real**: 213 emitidos no equivalen a dinero ni a deuda.

## 5. Hallazgos de integridad (bloquean D2)

| # | Hallazgo | Evidencia |
|---|---|---|
| 1 | **El libro no cubre las emisiones**: 4 asientos en total; 1 de 9 emisiones de 626 | `bunz_ledger_entries` = 4 filas |
| 2 | **Emisiones sin `transaction`**: 221 emitidos vs 153 acuñados | 3 filas en `transactions` |
| 3 | **Emisión en orden anulada sin reverso**: 8 Bunz en estado `VOID` | orden `3b92142f…` |
| 4 | **Los eventos de capacidad no son sumables**: 18,000 + 4,000 + 11 + 6.6 = 26,017.6 no significa nada | son ajustes, no movimientos |
| 5 | **Orden con id de fixture en sucursal real**: `a0000000-0000-4000-8000-000000000001` | 8 Bunz |

Sin corregir 1–3, cualquier fórmula de neteo se apoya en datos incompletos.

## 6. Simulación (etiquetada, no es liquidación)

Para mostrar la mecánica de la opción A con una magnitud realista, se usan los
**213 Bunz netos reales** de 626 y una redención **hipotética** de 100 Bunz por
otro negocio. El segundo negocio no existe en los datos: es un ejemplo.

| Negocio | Emitido | Redimido | Posición neta |
|---|---:|---:|---:|
| 626 Café (real) | 213 | 0 | +213 (debe respaldar) |
| Negocio B (hipotético) | 0 | 100 | −100 (acreedor de unidades) |
| Red | 213 | 100 | 113 en manos de usuarios |

Mecánica: el neteo asigna 100 unidades del respaldo de 626 a B; la obligación de
626 baja a 113 en unidades. **No hay dinero, no hay precio por Bunz y no se
liquida nada.** Es solo la forma del cálculo.

## 7. Requisitos para cerrar D2

1. Registrar en `bunz_ledger_entries` **cada** emisión y redención con la cuenta
   del negocio (hoy la tabla no guarda `businessId`).
2. Reverso automático cuando una orden pasa a `VOID` o `CANCELLED` con Bunz.
3. Guardar saldo antes/después o una foto firmada por ciclo.
4. Excluir fixtures y sandbox del libro real.
5. Export por ciclo con el contrato de la sección D2 de la matriz.
6. Primera redención real: sin ella, la fórmula no se puede probar.

## 8. Reproducibilidad

El script vive en `Docs/OPS/herramientas/export-bunz.ts` y no modifica datos. Para
Ka13, usar su id y recordar que está en sandbox: sirve como simulacro, no como
caso real.

---

## 9. Reconciliación aplicada (10 de diciembre de 2026)

**Criterio del fundador:** los Bunz reales son **153**; el resto eran pruebas
anteriores. El backfill no adivina: solo asienta órdenes que tengan una
`transactions` que cuadre (mismo monto, mismo fiat y fecha dentro de 2 días).

| Órdenes con Bunz | Resultado |
|---|---|
| Cuadran con `transactions` | **3** → 11 + 8 + 134 = **153 Bunz** |
| Sin transacción que cuadre (pruebas/legado) | 6 → 68 Bunz, excluidos |
| Anulada | 1 (`VOID`, 8 Bunz), excluida |

**Aplicado:**

- 4 asientos nuevos (2 órdenes; la de 11 ya tenía asiento).
- 2 asientos históricos **atribuidos** al negocio (los de 11, que estaban con
  `businessId` nulo).
- Auditoría: 3 de 9 cuadran; las 6 restantes son legado y quedan documentadas.

**Ciclos guardados** (`bunz_cycle_snapshots`):

| Ciclo | Apertura | Emitido | Redimido | Cierre | Hash |
|---|---:|---:|---:|---:|---|
| 2026-11 | 0 | 19 | 0 | 19 | `4d35eac68a7951d2` |
| 2026-12 | 19 | 134 | 0 | **153** | `20bf563cf0dce07e` |

La suma cierra en **153**, que es la cifra correcta. No se inventó ningún
movimiento: los 68 de prueba quedaron fuera del libro a propósito.

**Lo que sigue sin existir:** una redención real (0 en toda la base), así que el
neteo de D2 sigue sin poder demostrarse con datos.
