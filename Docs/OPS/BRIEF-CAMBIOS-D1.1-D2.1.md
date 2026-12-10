# Brief de cambios — D1.1 (texto legal) y D2.1 (libro de Bunz)

> Para aprobar antes de tocar código. **Nada de esto está aplicado.** Fecha: 10 de
> diciembre de 2026.

## 0. En una frase

- **D1.1** cambia dos cláusulas para que cerrar la cuenta no borre los Bunz: 36
  meses de conservación con avisos y revisión documentada, sin cancelación
  automática.
- **D2.1** hace que el libro registre **cada** emisión y redención con su negocio,
  con reverso en órdenes anuladas y una foto por ciclo, para que el neteo entre
  afiliados tenga base real.

Son dos cambios distintos: uno de texto, uno de datos. No se mezclan.

---

# Parte A — D1.1: el texto legal

## A.1 Qué significa

Hoy el cierre de cuenta tiene dos reglas incompatibles: el Reglamento dice que los
Bunz no vencen, y los Términos del Rabbitter los cancelan a los 30 días de cerrar.
D1.1 deja **una sola regla**: cerrar suspende el acceso, no extingue el saldo; se
conserva 36 meses con avisos; al vencer, revisión documentada y el saldo sigue
bloqueado salvo resolución notificada.

## A.2 Texto actual (literal)

**`bunz` §4, párrafo 1:**

> Los Bunz acreditados en una cuenta registrada **no vencen y no se cancelan por
> inactividad**. Si una cuenta pasa mucho tiempo sin actividad, Rabbitty puede
> limitar temporalmente funciones (transferencias, canje) por seguridad, avisando
> en la app y por correo; el saldo se conserva y se reactiva al iniciar sesión.

**`rabbitter` §8, párrafos 1 y 2:**

> Puedes cerrar tu cuenta desde la app o por correo. **Cerrar la cuenta no
> confisca tus Bunz**: durante 30 días conservas el saldo para consultarlo,
> transferirlo o reclamarlo conforme al Reglamento; se te avisa al inicio y al
> final de ese plazo.
>
> Si al terminar el plazo no lo reclamaste ni transferiste, los Bunz se cancelan
> por ser un beneficio promocional sin uso, dejando constancia. En ningún caso se
> convierten en dinero ni en deuda a tu cargo.

## A.3 Texto propuesto (literal, no aplicado)

**`bunz` §4, párrafo nuevo después del actual:**

> **Cuenta cerrada.** El cierre voluntario no extingue el saldo. Los Bunz se
> conservan en estado de cuenta cerrada durante 36 meses, con avisos a los 6, 23 y
> 35 meses y opción de reactivación verificada, transferencia o reclamo. Al
> cumplirse el plazo, el caso pasa a revisión administrativa documentada y el saldo
> permanece bloqueado; no se cancela en automático. La inactividad no equivale a
> cierre.

**`rabbitter` §8, párrafos 1 y 2 reemplazados:**

> Puedes cerrar tu cuenta desde la app o por correo. **Cerrar la cuenta suspende el
> acceso y las operaciones, pero no extingue tus Bunz**: el saldo queda en estado
> de cuenta cerrada, consultable con verificación, y puedes transferirlo o
> reclamarlo durante 36 meses. Te avisamos a los 6, 23 y 35 meses.
>
> Al cumplirse los 36 meses sin reclamo, el saldo pasa a revisión administrativa
> documentada y se conserva bloqueado; no se cancela en automático. Solo una
> resolución notificada, con plazo para reclamar, puede disponer de él. En ningún
> caso se convierte en dinero ni en deuda a tu cargo.

**`privacidad` §6 (conservación), fila nueva:**

> Cuentas cerradas con saldo Bunz: 36 meses desde el cierre, con revisión
> administrativa documentada al vencer.

## A.4 Qué cambia exactamente

| Antes | Después |
|---|---|
| 30 días y cancelación automática | 36 meses, sin cancelación automática |
| Aviso al inicio y al final | Avisos a los 6, 23 y 35 meses |
| Cierre = pérdida del saldo | Cierre = suspensión; saldo conservado y reclamable |
| Dos reglas incompatibles | Una sola regla en `bunz` y `rabbitter` |
| Sin plazo declarado en privacidad | 36 meses con finalidad: defensa de reclamaciones |

## A.5 Qué NO cambia

- Los Bunz siguen sin ser dinero, sin conversión a efectivo y sin rendimiento.
- El aprovisionamiento sigue siendo proporcional (ventas × recompensa × cobertura).
- No cambia la capacidad, ni los topes, ni las comisiones.
- No cambia el flujo de canje ni el de compra.
- No se toca el Contrato de Participación ni los turnos POS.

## A.6 Consecuencias técnicas (esto es lo caro)

1. **Sube `LEGAL_VERSION`** y se recalcula `LEGAL_CONTENT_HASH`. La prueba de
   huella falla si no se hace junto.
2. **Toda la plataforma re-acepta.** El modelo usa una versión global: al subirla,
   `consents.ts` marca pendientes todos los documentos y obliga a aceptar de nuevo
   a negocios y usuarios. No hay versión por documento.
3. **Hay que publicar** la versión nueva en `/legal`, `/privacy` y el panel.
4. **Producto necesita** el estado de cuenta cerrada, la reactivación verificada y
   los avisos. Sin eso, el texto promete algo que el sistema no hace.
5. **La aceptación anterior no se borra**: se conserva con su versión y fecha.

**Decisión implícita:** como el corte es global, conviene **agrupar D1.1 con el
resto de cambios legales aprobados** en una sola subida de versión, no hacer una
por cláusula.

## A.7 Riesgo y pendiente

- 36 meses de conservación necesita finalidad y base legal. El abogado y privacidad
  deben ratificarlo; hasta entonces D1.1 queda `APROBADA (fundador)` y no pasa a
  redacción.
- Si el abogado pide un cierre, la opción B (cancelar con aviso verificable y
  ventana de transferencia) es la salida, no una cancelación silenciosa.

## A.8 Esfuerzo

- Texto + huella + prueba: 1–2 horas.
- Flujo de cuenta cerrada, avisos y reactivación: producto aparte, no incluido.

---

# Parte B — D2.1: el libro de Bunz

## B.1 Qué significa

Hoy la emisión vive sobre todo en `orders.bunzReward`, no en el libro. El libro
tiene 4 asientos en toda la base y solo se escribe en dos rutas del POS. Por eso
221 Bunz emitidos no cuadran con 153 acuñados y 4 asientos.

D2.1 no cambia saldos ni capacidad: cambia **dónde y cómo se registra el
movimiento**, para que el neteo entre afiliados se pueda calcular y auditar.

## B.2 Qué se toca

| Pieza | Cambio |
|---|---|
| `bunz_ledger_entries` | Añadir `businessId`, `branchId` y `cycleId` (nullable al inicio) + índice por negocio y fecha |
| `bunzBooks` | Centralizar emisión, redención y reverso; hoy el reverso existe pero **no tiene llamadas en producción** |
| `pos.ts` | Ya asienta emisión (2 rutas) y redención (1); se mantiene, apuntando al helper |
| Checkout de app / `paymentCore` | Asentar emisión y redención donde hoy solo se escribe `orders.bunzReward/bunzPaid` |
| `scan/mint` (miniapp) | Asentar la emisión del escaneo |
| Anulación de orden | Reverso automático e idempotente al pasar a `VOID`/`CANCELLED` con Bunz |
| Nueva tabla `bunz_cycle_snapshots` | Foto por ciclo: apertura, emitido, redimido, cierre y hash |

## B.3 Cómo queda el flujo

1. Se cobra una orden con recompensa → en la **misma transacción** se escribe la
   orden y el asiento de emisión con `businessId`.
2. Se paga con Bunz → asiento de redención con `businessId`.
3. La orden se anula → asiento de reverso que referencia el original.
4. Al cerrar el ciclo → se congela la foto y se compara contra `orders`.
5. El export por negocio sale del libro, no de sumar `orders`.

## B.4 Migración

- **Aditiva**: columnas nuevas nullable y una tabla nueva. No se elimina ni se
  renombra nada.
- Backfill opcional de histórico con script en seco (`dry-run`), sin escribir hasta
  aprobar el resultado.
- Los datos viejos sin `businessId` se resuelven por la orden (`orders.branchId`).

## B.5 Idempotencia

- Clave por asiento: `groupId + account + direction + refType + refId`.
- El reverso referencia el asiento original y no se duplica.
- Reintentos del webhook o del cobro no crean asientos nuevos.

## B.6 Backfill histórico (626)

- 9 órdenes con Bunz, 221 emitidos, 1 anulada con 8.
- Resultado esperado: 8 asientos de emisión + 1 reverso; 0 de redención.
- Se corre en seco, se compara con `orders` y se aplica solo si cuadra al 100 %.

## B.7 Blast radius

| Área | Riesgo |
|---|---|
| Cobro y puntos | **Alto**: toca la ruta de pago |
| Saldos y capacidad | Ninguno: no se escriben |
| Comisiones | Ninguno: no se tocan |
| UI | Ninguno en esta fase |

Mitigación: escritura **dual** con bandera `BUNZ_LEDGER_DUAL_WRITE`. Si está
apagada, todo sigue como hoy. Si está encendida, el libro se escribe sin cambiar
saldos.

## B.8 Rollback

- Apagar la bandera detiene la escritura nueva; no hay lectura que dependa de ella.
- Las columnas nuevas quedan sin uso.
- La tabla de snapshots se puede dejar vacía sin afectar.

## B.9 Pruebas

1. Emisión: orden pagada → un asiento, con negocio.
2. Redención: pago con Bunz → un asiento, con negocio.
3. Reverso: orden `VOID` → un asiento inverso, sin duplicar al reintentar.
4. Ciclo: emitido del libro = suma de `orders.bunzReward`; redimido = `bunzPaid`.
5. Fixtures y sandbox excluidos.
6. Export repetible y ordenado.

## B.10 Qué NO cambia

- No cambia el saldo del negocio ni del usuario.
- No cambia la capacidad ni el aprovisionamiento.
- No cambia la comisión ni la facturación.
- No cambia la UI ni los flujos de caja.

## B.11 Esfuerzo

- Migración + helper + rutas + reverso: 1–2 días.
- Backfill y conciliación: medio día.
- Pruebas: incluidas.
- No incluye la fórmula de neteo (D2), que depende de esto y de una redención real.

---

# Parte C — Orden y aprobación

| Paso | Qué | Cuándo | Aprobación |
|---|---|---|---|
| 1 | D2.1 en escritura dual, con bandera apagada por defecto | Ahora | Tú (código) |
| 2 | Backfill en seco de 626 y cuadre contra `orders` | Después del paso 1 | Tú |
| 3 | Texto D1.1 en `bunz`/`rabbitter`/`privacidad`, sin publicar | Tras ratificación del abogado | Tú + abogado |
| 4 | Corte de versión con el resto de cambios aprobados | Al cerrar la Fase 1 | Tú |

**Lo que necesito de ti:** un "sí" por separado para el paso 1 (código) y para el
paso 3 (texto). Sin eso, no se toca nada.
